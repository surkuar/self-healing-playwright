import { readFileSync } from 'node:fs';
import { defineConfig } from '@playwright/test';
import type { Options } from './src/fixtures';
export const RELEASES = ['14.0.0', '15.3.0', '16.0.1', '17.3.0', '18.0.0', '19.2.1', '20.5.0'];
const pick = (process.env.RELEASES ?? RELEASES.join(',')).split(',');
/** DEFECTS: "none" (default), or a JSON file listing {release, test, defect} cases. */
const cases: Array<{ release: string; test: string; defect: string }> =
  process.env.CASES ? JSON.parse(readFileSync(process.env.CASES, 'utf8')) : [];
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const by = new Map<string, string[]>();
for (const c of cases) if (pick.includes(c.release)) by.set(`${c.release}|${c.defect}`, [...(by.get(`${c.release}|${c.defect}`) ?? []), c.test]);
const use = (release: string, defect: string) => ({ release, defect, port: 4101 + RELEASES.indexOf(release) });
export default defineConfig<Options>({
  testDir: './tests', fullyParallel: true, workers: process.env.RECORD === '1' ? 1 : Number(process.env.WORKERS ?? 4), retries: 0, timeout: process.env.ANTHROPIC_API_KEY ? 240_000 : 45_000,
  expect: { timeout: 3_000 },
  reporter: [['./reporters/heal-reporter.ts']],
  use: { actionTimeout: 4_000, navigationTimeout: 8_000, viewport: { width: 1280, height: 900 }, trace: 'off' },
  projects: process.env.CASES
    ? [...by].map(([name, tests]) => ({ name, grep: new RegExp(tests.map((t) => esc(t) + '$').join('|')), use: use(...(name.split('|') as [string, string])) }))
    : pick.map((r) => ({ name: `${r}|none`, use: use(r, 'none') })),
});
