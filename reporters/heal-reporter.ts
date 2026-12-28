import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { FullResult, Reporter, TestCase, TestResult } from '@playwright/test/reporter';

/**
 * Reports three statuses instead of two: passed, PASSED-WITH-HEAL, failed (Section IV-C).
 * A healed pass is visible to release managers and is never silently counted as green.
 */
interface Row { variant: string; test: string; status: 'passed' | 'passed-with-heal' | 'failed'; heals: string[]; error?: string }

export default class HealReporter implements Reporter {
  private rows: Row[] = [];

  onTestEnd(test: TestCase, result: TestResult) {
    const anns = [...test.annotations, ...((result as any).annotations ?? [])];
    const heals = anns.filter((a) => a.type === 'heal').map((a) => a.description ?? '');
    // eslint-disable-next-line no-control-regex -- strips terminal colors from the message
    const plain = (m: string) => m.split('\n')[0].replace(/\u001b\[[0-9;]*m/g, '').slice(0, 240);
    const passed = result.status === 'passed';
    this.rows.push({
      variant: test.parent.project()?.name ?? '',
      test: test.title,
      status: passed ? (heals.length ? 'passed-with-heal' : 'passed') : 'failed',
      heals: [...new Set(heals)],
      error: passed ? undefined : plain(result.error?.message ?? ''),
    });
  }

  onEnd(_: FullResult) {
    this.rows.sort((a, b) => (a.variant + a.test).localeCompare(b.variant + b.test));
    const file = resolve(process.cwd(), process.env.RESULTS_FILE ?? 'results/last-run.json');
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify({ treatment: process.env.TREATMENT ?? 'T0', rows: this.rows }, null, 2));
    const pad = (s: string, n: number) => s.padEnd(n);
    console.log(`\nTreatment ${process.env.TREATMENT ?? 'T0'}`);
    for (const r of this.rows) console.log(`  ${pad(r.variant, 4)} ${pad(r.test, 28)} ${r.status}${r.heals.length ? '  [' + r.heals.join('; ') + ']' : ''}`);
  }
}
