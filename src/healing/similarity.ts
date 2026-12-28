import type { Fingerprint } from './types';

/**
 * Similo-style multi-attribute similarity (Nass et al., TOSEM 2023, ref [13]).
 * Each attribute present on the TARGET contributes its weight; the candidate earns
 * a 0..1 similarity for it. Score = weighted mean.
 */
const W = {
  tag: 1.5, id: 1.5, name: 1.5, type: 1.0, testid: 1.5, role: 1.0, accName: 1.5,
  text: 1.5, placeholder: 1.0, classes: 0.5, neighbor: 1.0, position: 0.5, size: 0.5,
};

const tokens = (s: string) => new Set(s.toLowerCase().split(/[^a-z0-9$%.]+/).filter(Boolean));

export function jaccard(a: Set<string> | string[], b: Set<string> | string[]): number {
  const A = a instanceof Set ? a : new Set(a);
  const B = b instanceof Set ? b : new Set(b);
  if (A.size === 0 && B.size === 0) return 1;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}

export const textSim = (a: string, b: string) => jaccard(tokens(a), tokens(b));

export function similarity(t: Fingerprint, c: Fingerprint): number {
  let num = 0;
  let den = 0;
  const add = (w: number, s: number) => { num += w * s; den += w; };
  const exact = (k: keyof Fingerprint, w: number) => {
    const tv = t[k] as string;
    if (tv) add(w, tv === (c[k] as string) ? 1 : 0);
  };
  exact('tag', W.tag);
  exact('id', W.id);
  exact('name', W.name);
  exact('type', W.type);
  exact('testid', W.testid);
  exact('role', W.role);
  if (t.accName) add(W.accName, textSim(t.accName, c.accName));
  if (t.text) add(W.text, textSim(t.text, c.text));
  if (t.placeholder) add(W.placeholder, textSim(t.placeholder, c.placeholder));
  if (t.classes.length) add(W.classes, jaccard(t.classes, c.classes));
  if (t.neighbor) add(W.neighbor, textSim(t.neighbor, c.neighbor));
  const dist = Math.hypot(t.x - c.x, t.y - c.y);
  add(W.position, Math.max(0, 1 - dist / 300));
  const ratio = (a: number, b: number) => (a && b ? Math.min(a, b) / Math.max(a, b) : 0);
  add(W.size, ratio(t.w, c.w) * ratio(t.h, c.h));
  return den ? num / den : 0;
}

export function rank(target: Fingerprint, cands: Fingerprint[]) {
  return cands
    .map((c, index) => ({ index, c, score: similarity(target, c) }))
    .sort((a, b) => b.score - a.score);
}
