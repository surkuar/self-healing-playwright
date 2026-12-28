/** Solves Juice Shop's feedback CAPTCHA, such as "3*8-2", without running page text as code. */
export function solveCaptcha(text: string): number {
  const s = text.replace(/\s+/g, '');
  if (!/^\d+([+*-]\d+)*$/.test(s)) throw new Error(`unexpected CAPTCHA: ${text}`);
  const sum = s.match(/[+-]?[^+-]+/g) ?? [];
  return sum.reduce((total, term) => {
    const sign = term.startsWith('-') ? -1 : 1;
    return total + sign * term.replace(/^[+-]/, '').split('*').reduce((n, f) => n * Number(f), 1);
  }, 0);
}
