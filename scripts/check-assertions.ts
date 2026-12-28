/**
 * Assertion lock: the rule that NO treatment may change what a test asserts.
 *
 *   npm run check:assertions   -> exit 1 if any expect(...) in tests/ differs from the lock
 *   npm run lock:assertions    -> re-record the lock (a human, reviewed change)
 *
 * Uses the TypeScript compiler API, so formatting changes do not trip it but any change to
 * an expectation's subject, matcher or expected value does. Run it in CI after every
 * healing step, including agentic healers that edit test files (e.g. Playwright's healer).
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import ts from 'typescript';

const ROOT = resolve(__dirname, '..');
const TEST_DIR = join(ROOT, 'tests');
const LOCK = join(ROOT, 'assertions.lock.json');

function specFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? specFiles(join(dir, d.name)) : /\.(spec|test)\.ts$/.test(d.name) ? [join(dir, d.name)] : []);
}

function rootIdentifier(node: ts.Expression): string | undefined {
  let n: ts.Node = node;
  while (true) {
    if (ts.isCallExpression(n)) n = n.expression;
    else if (ts.isPropertyAccessExpression(n)) n = n.expression;
    else if (ts.isAwaitExpression(n) || ts.isParenthesizedExpression(n)) n = n.expression;
    else break;
  }
  return ts.isIdentifier(n) ? n.text : undefined;
}

function assertionsIn(file: string): string[] {
  const src = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const out: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isExpressionStatement(node)) {
      let e = node.expression;
      if (ts.isAwaitExpression(e)) e = e.expression;
      if (ts.isCallExpression(e) && rootIdentifier(e) === 'expect') {
        const test = enclosingTest(node);
        out.push(`${test} :: ${e.getText(src).replace(/\s+/g, ' ')}`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(src);
  return out;
}

function enclosingTest(node: ts.Node): string {
  let n: ts.Node | undefined = node;
  while (n) {
    if (ts.isCallExpression(n) && rootIdentifier(n) === 'test' && n.arguments[0] && ts.isStringLiteral(n.arguments[0])) {
      return n.arguments[0].text;
    }
    n = n.parent;
  }
  return '(top level)';
}

const current: Record<string, { sha256: string; assertions: string[] }> = {};
for (const f of specFiles(TEST_DIR)) {
  const a = assertionsIn(f);
  current[relative(ROOT, f).split(sep).join('/')] = { sha256: createHash('sha256').update(a.join('\n')).digest('hex'), assertions: a };
}

if (process.argv.includes('--update')) {
  writeFileSync(LOCK, JSON.stringify(current, null, 2) + '\n');
  console.log(`assertion lock written: ${Object.values(current).reduce((n, v) => n + v.assertions.length, 0)} assertions`);
  process.exit(0);
}

if (!existsSync(LOCK)) {
  console.error('No assertions.lock.json. Run "npm run lock:assertions" and commit it.');
  process.exit(1);
}
const locked = JSON.parse(readFileSync(LOCK, 'utf8')) as typeof current;
let violations = 0;
for (const file of new Set([...Object.keys(locked), ...Object.keys(current)])) {
  const was = locked[file]?.assertions ?? [];
  const now = current[file]?.assertions ?? [];
  for (const a of was) if (!now.includes(a)) { console.error(`REMOVED/CHANGED in ${file}: ${a}`); violations++; }
  for (const a of now) if (!was.includes(a)) { console.error(`ADDED/CHANGED   in ${file}: ${a}`); violations++; }
}
if (violations) {
  console.error(`\nAssertion lock violated (${violations}). Healing must never change assertions.`);
  process.exit(1);
}
console.log(`assertion lock OK: ${Object.values(current).reduce((n, v) => n + v.assertions.length, 0)} assertions unchanged`);
