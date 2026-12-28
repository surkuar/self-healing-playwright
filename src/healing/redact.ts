import type { Fingerprint } from './types';

/**
 * Rule (Section V-D): nothing sensitive leaves the pipeline in a prompt.
 * Fingerprints never carry input values; this additionally masks e-mail addresses,
 * long digit runs (card / account / phone numbers) and token-like strings in text.
 */
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
const DIGITS = /\b\d{6,}\b/g;
const TOKEN = /\b[A-Za-z0-9_-]{24,}\b/g;

export const redactText = (s: string) =>
  s.replace(EMAIL, '[email]').replace(DIGITS, '[number]').replace(TOKEN, '[token]');

export function redact(fp: Fingerprint): Fingerprint {
  return {
    ...fp,
    text: redactText(fp.text),
    accName: redactText(fp.accName),
    neighbor: redactText(fp.neighbor),
    placeholder: redactText(fp.placeholder),
  };
}
