import type { Locator, Page, TestInfo } from '@playwright/test';
import { proposeLocator } from './llm';
import { rank } from './similarity';
import { loadBaseline, logEvent, saveFingerprint } from './store';
import type { Fingerprint, HealEvent, LocatorSpec, Treatment } from './types';

export const RULES: Record<Treatment, string> = {
  T0: 'No healing. Any locator failure fails the test.',
  T1: 'Identity-preserving fallbacks only (test ID, then role + accessible name, then exact text). The match must be unique.',
  T2: 'Similo-style similarity. Always take the top-ranked element (optional floor: T2_MIN_SCORE, default 0).',
  T3: 'LLM proposal. The model may only pick an index from the redacted candidate list; its reply is schema-validated.',
  T4: 'Gated: T1 first; assertion targets may ONLY be healed by T1; otherwise T2, then T3, each needing confidence >= HEAL_THRESHOLD; else abstain.',
};
export const ALL_TREATMENTS_RULE = 'No treatment can change assertions: the healer only returns locators, and the assertion lock (npm run check:assertions) fails CI if any expect() changes.';

const num = (v: string | undefined, d: number) => (v !== undefined && v !== '' && !Number.isNaN(Number(v)) ? Number(v) : d);

export interface HealerOptions {
  treatment: Treatment;
  variant: string;
  testInfo: TestInfo;
}

export class HealingError extends Error {}

/**
 * Resolves page-object locators. On the happy path it returns the primary locator untouched and
 * makes no LLM call. Only a failure to FIND an element ("locator drift") reaches healing; a found
 * element that fails an assertion is never healed, because assertions never pass through here.
 */
export class Healer {
  private readonly primaryTimeout = num(process.env.PRIMARY_TIMEOUT_MS, 2500);
  private readonly threshold = num(process.env.HEAL_THRESHOLD, 0.75);
  private readonly t2Min = num(process.env.T2_MIN_SCORE, 0);
  private readonly record = process.env.RECORD === '1';

  constructor(private readonly page: Page, private readonly o: HealerOptions) {}

  private get testKey() { return this.o.testInfo.title; }

  async find(spec: LocatorSpec): Promise<Locator> {
    const primary = this.page.locator(spec.css);
    if (await this.resolvesUniquely(primary)) {
      if (this.record) saveFingerprint(this.fpKey(spec), await this.describe(primary));
      return primary;
    }

    // ---- Locator drift: element not found ---------------------------------------------------
    const target = loadBaseline()[this.fpKey(spec)];
    const base = { spec };
    if (this.o.treatment === 'T0') return this.fail(base, 'healing disabled (T0)');
    if (!target) return this.fail(base, `no baseline fingerprint for "${this.fpKey(spec)}" - run "npm run record"`);

    switch (this.o.treatment) {
      case 'T1': {
        const r = await this.tryIdentity(target);
        return r ? this.healed(base, r.loc, r.strategy, r.conf) : this.fail(base, 'no unique identity-preserving match');
      }
      case 'T2': {
        const r = await this.trySimilarity(target);
        return r && r.conf >= this.t2Min
          ? this.healed(base, r.loc, 'T2:similarity', r.conf)
          : this.fail(base, `best similarity ${r ? r.conf.toFixed(2) : 'n/a'} below T2_MIN_SCORE ${this.t2Min}`);
      }
      case 'T3': {
        const r = await this.tryLlm(target);
        return r.loc ? this.healed(base, r.loc, `T3:llm(${r.model})`, r.conf, r.reason) : this.fail(base, `LLM declined: ${r.reason}`);
      }
      case 'T4': {
        const id = await this.tryIdentity(target);
        if (id) return this.healed(base, id.loc, id.strategy, id.conf);
        if (spec.purpose === 'assert') {
          return this.abstain(base, 'assertion target: only identity-preserving (T1) heals are allowed');
        }
        const sim = await this.trySimilarity(target);
        if (sim && sim.conf >= this.threshold) return this.healed(base, sim.loc, 'T2:similarity', sim.conf);
        const llm = await this.tryLlm(target);
        if (llm.loc && llm.conf >= this.threshold) return this.healed(base, llm.loc, `T3:llm(${llm.model})`, llm.conf, llm.reason);
        return this.abstain(base,
          `below threshold ${this.threshold}: similarity ${sim ? sim.conf.toFixed(2) : 'n/a'}, LLM ${llm.conf.toFixed(2)}`);
      }
    }
  }

  // ---- strategies ------------------------------------------------------------------------------

  /** T1: identity-preserving fallbacks, most stable first. Unique match required. */
  private async tryIdentity(fp: Fingerprint) {
    const tries: Array<[string, number, () => Locator]> = [];
    if (fp.testid) tries.push(['T1:testid', 1.0, () => this.page.getByTestId(fp.testid)]);
    if (fp.role && fp.accName) {
      tries.push(['T1:role+name', 0.9, () => this.page.getByRole(fp.role as any, { name: fp.accName, exact: true })]);
    }
    if (fp.text && !fp.role) tries.push(['T1:text', 0.8, () => this.page.getByText(fp.text, { exact: true })]);
    for (const [strategy, conf, make] of tries) {
      const loc = make();
      if ((await loc.count()) === 1) return { loc, strategy, conf };
    }
    return null;
  }

  /** T2: rank all visible candidates by Similo-style similarity. */
  private async trySimilarity(fp: Fingerprint) {
    const cands = await this.candidates();
    const best = rank(fp, cands)[0];
    if (!best) return null;
    return { loc: this.page.locator(best.c.css), conf: Number(best.score.toFixed(3)), css: best.c.css };
  }

  /** T3: ask the LLM (or the offline stand-in) to choose from the candidate list. */
  private async tryLlm(fp: Fingerprint) {
    const cands = await this.candidates();
    const p = await proposeLocator(fp, cands);
    const chosen = p.index === null ? undefined : cands[p.index];
    return { loc: chosen ? this.page.locator(chosen.css) : null, conf: p.confidence, reason: p.reason, model: p.model };
  }

  // ---- helpers ---------------------------------------------------------------------------------

  private fpKey(spec: LocatorSpec) { return `${this.testKey}::${spec.key}`; }

  private async resolvesUniquely(loc: Locator) {
    try {
      await loc.first().waitFor({ state: 'attached', timeout: this.primaryTimeout });
      return (await loc.count()) === 1;
    } catch {
      return false;
    }
  }

  private async describe(loc: Locator): Promise<Fingerprint> {
    return loc.evaluate((el) => (window as any).__heal.describe(el));
  }

  private async candidates(): Promise<Fingerprint[]> {
    return this.page.evaluate(() => (window as any).__heal.candidates());
  }

  private event(spec: LocatorSpec, partial: Partial<HealEvent>): HealEvent {
    return {
      ts: new Date().toISOString(), treatment: this.o.treatment, variant: this.o.variant, test: this.testKey,
      key: spec.key, purpose: spec.purpose, oldCss: spec.css, outcome: 'failed', ...partial,
    } as HealEvent;
  }

  private async healed(b: { spec: LocatorSpec }, loc: Locator, strategy: string, conf: number, detail?: string) {
    if ((await loc.count()) !== 1) return this.fail(b, `${strategy} candidate was not unique`);
    const newCss = (await this.describe(loc)).css;
    const e = this.event(b.spec, { outcome: 'healed', strategy, newCss, confidence: conf, detail });
    logEvent(e);
    this.o.testInfo.annotations.push({ type: 'heal', description: `${b.spec.key}: ${b.spec.css} -> ${newCss} via ${strategy} (${conf})` });
    return loc;
  }

  private abstain(b: { spec: LocatorSpec }, why: string): never {
    logEvent(this.event(b.spec, { outcome: 'abstained', detail: why }));
    this.o.testInfo.annotations.push({ type: 'heal-abstained', description: `${b.spec.key}: ${why}` });
    throw new HealingError(`[${this.o.treatment}] "${b.spec.key}" (${b.spec.css}) not found; healer abstained: ${why}`);
  }

  private fail(b: { spec: LocatorSpec }, why: string): never {
    logEvent(this.event(b.spec, { outcome: 'failed', detail: why }));
    throw new HealingError(`[${this.o.treatment}] "${b.spec.key}" (${b.spec.css}) not found: ${why}`);
  }
}
