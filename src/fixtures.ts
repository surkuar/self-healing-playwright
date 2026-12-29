import { test as base, expect, type Locator, type Page } from '@playwright/test';
import { appendFileSync, existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { Healer } from './healing/healer';
import { IN_PAGE_SCRIPT } from './healing/in-page';
import type { Treatment } from './healing/types';
import { ORACLE } from './oracle';

const ROOT = resolve(__dirname, '..');
const LOCATORS = resolve(ROOT, 'experiment/locators-v14.0.0.json');
const RECORD = process.env.RECORD === '1';
const REFERENCE = process.env.TREATMENT === 'REF';       // reference run: true locators, no healing
const resLog = () => resolve(ROOT, process.env.RES_LOG ?? 'results/resolutions.jsonl');
const locators: Record<string, string> = existsSync(LOCATORS) ? JSON.parse(readFileSync(LOCATORS, 'utf8')) : {};

export interface Options { release: string; port: number; defect: string }
/** Endpoint each test depends on; the "api" defect makes it fail with HTTP 500. */
export const API: Record<string, { method: string; url: RegExp }> = {};

export class App {
  user!: { email: string; password: string; token: string; bid: string };
  constructor(readonly page: Page, private readonly h: Healer, private readonly title: string,
              private readonly o: Options) {}

  /** Creates a fresh customer over the API, so tests never share state. */
  async newUser() {
    const email = `t${Date.now()}${Math.floor(Math.random() * 1e6)}@example.com`, password = 'Passw0rd!';
    const rq = this.page.request;
    const r = await rq.post('/api/Users', { data: { email, password, passwordRepeat: password, securityQuestion: { id: 2 }, securityAnswer: 'x' } });
    if (!r.ok()) throw new Error('SETUP: user ' + r.status());
    const a = (await (await rq.post('/rest/user/login', { data: { email, password } })).json()).authentication;
    this.user = { email, password, token: a.token, bid: String(a.bid) };
  }
  async api(method: 'post' | 'get', url: string, data?: any) {
    const r = await this.page.request[method](url, { data, headers: { Authorization: 'Bearer ' + this.user.token } });
    if (!r.ok()) throw new Error(`SETUP: ${url} ${r.status()}`);
    return (await r.json()).data;
  }
  async open(path: string, session: Record<string, string> = {}) {
    if (this.user) {
      await this.page.goto('/assets/public/favicon_js.ico');
      await this.page.evaluate(([t, s]) => {
        localStorage.setItem('token', t as string); document.cookie = 'token=' + t;
        for (const [k, v] of Object.entries(s as any)) sessionStorage.setItem(k, v as string);
      }, [this.user.token, { bid: this.user.bid, ...session }] as const);
    }
    await this.page.goto('/#/' + path);
    await this.page.waitForLoadState('networkidle');
  }

  /** Finds a logical element through the healer under test, and scores what came back. */
  async el(key: string): Promise<Locator> {
    const truth = this.page.locator(ORACLE[key].sel);
    const purpose = ORACLE[key].purpose;
    if (this.o.defect === `remove:${key}`) {
      await truth.first().waitFor({ state: 'attached', timeout: 4000 }).catch(() => {});
      await truth.evaluateAll((els) => els.forEach((e) => e.remove()));
    }
    if (RECORD) {
      await truth.waitFor({ state: 'visible', timeout: 5000 });
      locators[`${this.title}::${key}`] = await truth.evaluate((e) => (window as any).__heal.describe(e).css);
      mkdirSync(resolve(ROOT, 'experiment'), { recursive: true });
      writeFileSync(LOCATORS, JSON.stringify(locators, null, 2));
    }
    if (REFERENCE) { await truth.waitFor({ state: 'visible', timeout: 4000 }); return truth; }
    const css = locators[`${this.title}::${key}`];
    if (!css) throw new Error(`no recorded locator for ${key}`);
    const before = this.h.events;
    let loc: Locator | null = null, err: unknown;
    try { loc = await this.h.find({ key, css, purpose }); } catch (e) { err = e; }
    let correct: boolean | 'host' | null = null, visible = false, got = '';
    if (loc) {
      // Locators are lazy: give an assertion target time to render before comparing (scoring only).
      if (purpose === 'assert') await truth.first().waitFor({ state: 'attached', timeout: 2500 }).catch(() => {});
      const [a, b] = [await loc.elementHandles(), await truth.elementHandles()];
      correct = a.length === 1 && b.length === 1 && await this.page.evaluate(([x, y]) => x === y || (x!.contains(y) && (x as Element).tagName === 'MAT-SLIDER' ? 'host' as const : false), [a[0], b[0]]);
      visible = await loc.isVisible();
      got = a.length ? await a[0].evaluate((e) => (e as any).outerHTML.replace(/\s+/g, ' ').slice(0, 160)) : '';
    }
    appendFileSync(resLog(), JSON.stringify({
      treatment: process.env.TREATMENT, threshold: process.env.HEAL_THRESHOLD ?? null, release: this.o.release, defect: this.o.defect,
      test: this.title, key, purpose, css, how: !loc ? 'not-found' : this.h.events > before ? 'healed' : 'primary',
      truthPresent: (await truth.count()) === 1, correct, visible, got,
    }) + '\n');
    if (!loc) throw err;
    return loc;
  }
}

class CountingHealer extends Healer {
  events = 0;
  async find(spec: Parameters<Healer['find']>[0]) {
    const n = this.info.annotations.length;
    const l = await super.find(spec);
    if (this.info.annotations.length > n) this.events++;
    return l;
  }
  constructor(page: Page, private readonly info: any, treatment: Treatment, variant: string) {
    super(page, { treatment, variant, testInfo: info });
  }
}

export const test = base.extend<Options & { app: App }>({
  release: ['14.0.0', { option: true }], port: [4101, { option: true }], defect: ['none', { option: true }],
  baseURL: async ({ port }, use) => use(`http://127.0.0.1:${port}`),
  app: async ({ page, context, release, port, defect, baseURL }, use, info) => {
    await context.addCookies(['welcomebanner_status', 'cookieconsent_status'].map((name) => ({ name, value: 'dismiss', url: baseURL! })));
    await context.addCookies([{ name: 'language', value: 'en', url: baseURL! }]);
    await page.addInitScript(IN_PAGE_SCRIPT);
    // Older releases load scripts from a public CDN. A slow reply there holds up the page and looks like a broken test.
    const own = new URL(baseURL!).hostname;
    await context.route((url) => url.hostname !== own, (r) => r.abort());
    if (defect === 'api') {
      const a = API[info.title];
      await page.route(a.url, (r) => r.request().method() === a.method ? r.fulfill({ status: 500, body: 'injected failure' }) : r.fallback());
    }
    const t = (REFERENCE ? 'T0' : process.env.TREATMENT ?? 'T0') as Treatment;
    await use(new App(page, new CountingHealer(page, info, t, `${release}|${defect}`) as any, info.title, { release, port, defect }));
  },
});
declare module './healing/healer' { interface Healer { events: number } }
export { expect };
