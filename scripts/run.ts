/**
 * Runs the Juice Shop experiment on Windows, macOS or Linux.
 *
 *   npm run check                       # are all seven releases up?
 *   npm run apps:wait                   # wait up to 5 minutes for them to start
 *   npm run reference                   # 13 tests x 7 releases with known-good locators; all must pass
 *   npm run drift                       # recorded v14 locators against every release, T0-T4, 3 repeats
 *   npm run defects                     # 148 injected defects on v14.0.0 and v20.5.0, T0-T4 + threshold sweep
 *   npm run score                       # rebuilds the CSV files and summary.md from the raw files
 *
 * Options (environment): TREATMENTS=T2,T4  REPEATS=1  THRESHOLDS=0.5,0.9 (empty = no sweep)  WORKERS=4
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(__dirname, '..');
const RELEASES = ['14.0.0', '15.3.0', '16.0.1', '17.3.0', '18.0.0', '19.2.1', '20.5.0'];
const list = (v: string | undefined, d: string) => (v ?? d).split(',').map((s) => s.trim()).filter(Boolean);
const treatments = list(process.env.TREATMENTS, 'REF,T0,T1,T2,T3,T4');

function playwright(dir: string, name: string, env: Record<string, string>) {
  mkdirSync(join(ROOT, dir), { recursive: true });
  for (const f of [`res-${name}.jsonl`, `heal-${name}.jsonl`]) rmSync(join(ROOT, dir, f), { force: true });
  console.log(`\n=== ${dir}/${name}`);
  return spawnSync(process.execPath, [join(ROOT, 'node_modules', '@playwright', 'test', 'cli.js'), 'test'], {
    cwd: ROOT, stdio: 'inherit',
    env: { WORKERS: '4', ...process.env, RES_LOG: `${dir}/res-${name}.jsonl`, HEAL_LOG: `${dir}/heal-${name}.jsonl`, RESULTS_FILE: `${dir}/${name}.json`, ...env },
  }).status;
}

async function check(quiet = false) {
  let ok = true;
  for (const [i, v] of RELEASES.entries()) {
    const url = `http://127.0.0.1:${4101 + i}/rest/admin/application-version`;
    const got = await fetch(url).then((r) => r.json()).then((j: any) => j.version).catch(() => 'not reachable');
    if (got !== v) ok = false;
    if (!quiet || got === v) console.log(`${got === v ? 'ok  ' : 'FAIL'} v${v} on port ${4101 + i} (${got})`);
  }
  return ok;
}

(async () => {
  const mode = process.argv[2];
  if (mode === 'wait') {
    for (let i = 0; i < 60; i++) {
      if (await check(true)) return;
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
  if (!(await check())) { console.error('Start the apps first: npm run apps:up'); process.exit(1); }
  if (mode === 'reference' && playwright('results/reference', 'REF', { TREATMENT: 'REF' }) !== 0) {
    console.error('Reference run failed: at least one test does not pass with known-good locators.');
    process.exit(1);
  }
  if (mode === 'drift') {
    for (let n = 1; n <= Number(process.env.REPEATS ?? 3); n++) for (const t of treatments) playwright(`results/drift/run${n}`, t, { TREATMENT: t });
  }
  if (mode === 'defects') {
    const CASES = join(ROOT, 'experiment', 'defect-cases.json');
    for (const t of treatments) playwright('results/defects', t, { TREATMENT: t, CASES, HEAL_THRESHOLD: '0.75' });
    for (const th of list(process.env.THRESHOLDS, '0.3,0.5,0.6,0.9')) playwright('results/defects', `T4@${th}`, { TREATMENT: 'T4', CASES, HEAL_THRESHOLD: th });
  }
})();
