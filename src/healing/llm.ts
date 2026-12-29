import { appendFileSync } from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';
import type { Fingerprint } from './types';
import { redact } from './redact';
import { textSim } from './similarity';

export interface LlmProposal {
  index: number | null;   // index into the candidate list, or null = "no confident match"
  confidence: number;     // 0..1, self-reported by the model
  reason: string;
  model: string;
}

/**
 * T3 locator proposal.
 *  - With ANTHROPIC_API_KEY set: calls the Claude Messages API (model from HEAL_LLM_MODEL,
 *    effort from HEAL_LLM_EFFORT).
 *  - Without a key: a deterministic offline stand-in ("mock-llm") that matches on the
 *    human-meaningful fields an LLM would read (role, label, text, type, neighbours),
 *    ignoring IDs and pixel positions. Results produced with the mock are labelled as such.
 * Rules enforced here: prompt is redacted; the model may only return an index into the
 * candidate list (it cannot write code or touch assertions); output is schema-validated.
 */
export async function proposeLocator(target: Fingerprint, cands: Fingerprint[]): Promise<LlmProposal> {
  const t = redact(target);
  const cs = cands.map(redact);
  if (process.env.ANTHROPIC_API_KEY) return callClaude(t, cs);
  return mockLlm(t, cs);
}

function mockLlm(t: Fingerprint, cs: Fingerprint[]): LlmProposal {
  let best = { index: -1, score: 0 };
  cs.forEach((c, index) => {
    let num = 0, den = 0;
    const add = (w: number, s: number) => { num += w * s; den += w; };
    if (t.role) add(1.5, t.role === c.role ? 1 : 0);
    add(1.0, t.tag === c.tag ? 1 : 0);
    if (t.type) add(1.0, t.type === c.type ? 1 : 0);
    if (t.accName) add(2.0, textSim(t.accName, c.accName));
    if (t.text) add(2.0, textSim(t.text, c.text));
    if (t.placeholder) add(1.0, textSim(t.placeholder, c.placeholder));
    if (t.neighbor) add(1.0, textSim(t.neighbor, c.neighbor));
    if (t.classes.length) add(0.5, t.classes.some((x) => c.classes.includes(x)) ? 1 : 0);
    const s = den ? num / den : 0;
    if (s > best.score) best = { index, score: s };
  });
  if (best.index < 0 || best.score < 0.35) {
    return { index: null, confidence: best.score, reason: 'no semantically similar element', model: 'mock-llm' };
  }
  return { index: best.index, confidence: Number(best.score.toFixed(3)), reason: 'closest by role/label/text', model: 'mock-llm' };
}

let client: Anthropic | undefined;

async function callClaude(t: Fingerprint, cs: Fingerprint[]): Promise<LlmProposal> {
  const model = process.env.HEAL_LLM_MODEL ?? 'claude-sonnet-5-5';
  const effort = (process.env.HEAL_LLM_EFFORT ?? 'low') as 'low' | 'medium' | 'high';
  const slim = (f: Fingerprint) => ({ tag: f.tag, role: f.role, name: f.accName, text: f.text, type: f.type,
    placeholder: f.placeholder, classes: f.classes, near: f.neighbor });
  const prompt = [
    'A UI test could not find an element. Pick the element on the current page that is the SAME',
    'element (same purpose for the user), not merely a similar-looking one. If none is clearly the same,',
    'answer null. Reply with JSON only: {"index": <number|null>, "confidence": <0..1>, "reason": "<short>"}.',
    `TARGET (as recorded in the passing baseline): ${JSON.stringify(slim(t))}`,
    'CANDIDATES:',
    ...cs.map((c, i) => `${i}: ${JSON.stringify(slim(c))}`),
  ].join('\n');

  client ??= new Anthropic({ maxRetries: 5, timeout: 60_000 });
  let res: Anthropic.Message;
  try {
    res = await client.messages.create({
      model, max_tokens: 4000, output_config: { effort }, messages: [{ role: 'user', content: prompt }],
    });
  } catch (e) {
    // The scorer looks for LLM_ERROR: a failed call must never be counted as "defect caught".
    throw new Error(`LLM_ERROR: ${e instanceof Anthropic.APIError ? `HTTP ${e.status ?? 'n/a'} ` : ''}${String((e as Error).message).slice(0, 200)}`, { cause: e });
  }
  if (process.env.LLM_LOG) {
    appendFileSync(process.env.LLM_LOG, JSON.stringify({ ts: new Date().toISOString(), model: res.model, effort, stop: res.stop_reason,
      input: res.usage.input_tokens, output: res.usage.output_tokens }) + '\n');
  }
  if (res.stop_reason === 'refusal') return { index: null, confidence: 0, reason: 'model refused', model };
  if (res.stop_reason !== 'end_turn') throw new Error(`LLM_ERROR: reply stopped early (${res.stop_reason})`);
  const text = res.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  const json = text.match(/\{[\s\S]*\}/)?.[0];
  let parsed: any;
  try { parsed = JSON.parse(json ?? ''); } catch { return { index: null, confidence: 0, reason: 'unparseable reply', model }; }
  const idx = parsed.index;
  const valid = idx === null || (Number.isInteger(idx) && idx >= 0 && idx < cs.length);
  const conf = Number(parsed.confidence);
  if (!valid || !(conf >= 0 && conf <= 1)) return { index: null, confidence: 0, reason: 'reply failed schema validation', model };
  return { index: idx, confidence: conf, reason: String(parsed.reason ?? '').slice(0, 200), model };
}
