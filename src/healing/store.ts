import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { Fingerprint, HealEvent } from './types';

const ROOT = resolve(__dirname, '..', '..');
export const BASELINE_FILE = resolve(ROOT, 'fingerprints', 'baseline.json');
export const healLogFile = () => resolve(ROOT, process.env.HEAL_LOG ?? 'results/heal-log.jsonl');

export function loadBaseline(): Record<string, Fingerprint> {
  return existsSync(BASELINE_FILE) ? JSON.parse(readFileSync(BASELINE_FILE, 'utf8')) : {};
}

/** Record mode (RECORD=1) is run with --workers=1, so read-modify-write is safe. */
export function saveFingerprint(key: string, fp: Fingerprint) {
  const all = loadBaseline();
  all[key] = fp;
  mkdirSync(dirname(BASELINE_FILE), { recursive: true });
  writeFileSync(BASELINE_FILE, JSON.stringify(all, null, 2));
}

/** Rule: every heal and every abstention is logged (audit trail, Section V-C). */
export function logEvent(e: HealEvent) {
  const f = healLogFile();
  mkdirSync(dirname(f), { recursive: true });
  appendFileSync(f, JSON.stringify(e) + '\n');
}
