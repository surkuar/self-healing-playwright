/**
 * Browser-side helpers, injected with page.addInitScript().
 * Exposes window.__heal.describe(el) and window.__heal.candidates().
 * Rule: fingerprints never include form values (privacy, Section V-D).
 */
export const IN_PAGE_SCRIPT = String.raw`
(() => {
  if (window.__heal) return;
  const NG = /^(_ng(content|host)-|ng-(untouched|touched|pristine|dirty|valid|invalid|pending)$|cdk-(focused|mouse-focused|keyboard-focused)$)/;
  const FIELD = ['input', 'textarea', 'select'];
  const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const textOf = (el) => norm(el.innerText !== undefined ? el.innerText : el.textContent).slice(0, 80);
  function implicitRole(el) {
    const explicit = el.getAttribute('role');
    if (explicit) return explicit;
    const t = el.tagName.toLowerCase();
    if (t === 'button') return 'button';
    if (t === 'a' && el.hasAttribute('href')) return 'link';
    if (t === 'input') {
      const ty = (el.getAttribute('type') || 'text').toLowerCase();
      if (['button', 'submit', 'reset'].includes(ty)) return 'button';
      if (ty === 'checkbox') return 'checkbox';
      if (ty === 'radio') return 'radio';
      return 'textbox';
    }
    if (t === 'textarea') return 'textbox';
    if (t === 'select') return 'combobox';
    if (/^h[1-6]$/.test(t)) return 'heading';
    return '';
  }
  function accName(el) {
    const al = el.getAttribute('aria-label');
    if (al) return norm(al);
    if (FIELD.includes(el.tagName.toLowerCase())) {
      const lab = el.closest('label') || (el.id && document.querySelector('label[for="' + CSS.escape(el.id) + '"]'));
      if (lab) {
        const c = lab.cloneNode(true);
        c.querySelectorAll('input,textarea,select,[aria-hidden="true"]').forEach((n) => n.remove());
        return norm(c.textContent);
      }
      return '';
    }
    return implicitRole(el) ? textOf(el) : '';
  }
  function cssPath(el) {
    const parts = [];
    while (el && el.nodeType === 1 && el !== document.documentElement) {
      if (el.id && document.querySelectorAll('#' + CSS.escape(el.id)).length === 1) {
        parts.unshift('#' + CSS.escape(el.id));
        break;
      }
      let sel = el.tagName.toLowerCase();
      const p = el.parentElement;
      if (p) {
        const same = Array.from(p.children).filter((c) => c.tagName === el.tagName);
        if (same.length > 1) sel += ':nth-of-type(' + (same.indexOf(el) + 1) + ')';
      }
      parts.unshift(sel);
      el = p;
    }
    return parts.join(' > ');
  }
  function neighbor(el) {
    const p = el.closest('section, .line, .summary-row, .badges, .actions, .toolbar') || el.parentElement;
    if (!p) return '';
    const own = textOf(el);
    return norm(textOf(p).replace(own, '')).slice(0, 80);
  }
  function describe(el) {
    const r = el.getBoundingClientRect();
    const tag = el.tagName.toLowerCase();
    return {
      tag, id: el.id || '', name: el.getAttribute('name') || '', type: el.getAttribute('type') || '',
      classes: Array.from(el.classList).filter((c) => !NG.test(c)),
      testid: el.getAttribute('data-testid') || '', role: implicitRole(el), accName: accName(el),
      text: FIELD.includes(tag) ? '' : textOf(el), placeholder: el.getAttribute('placeholder') || '',
      neighbor: neighbor(el),
      x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      css: cssPath(el),
    };
  }
  function visible(el) {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
  }
  const SKIP = ['script', 'style', 'app-root', 'main', 'section', 'html', 'body', 'label'];
  function candidates() {
    return Array.from(document.querySelectorAll('body *'))
      .filter((el) => !SKIP.includes(el.tagName.toLowerCase()))
      .filter(visible)
      .filter((el) => implicitRole(el) || el.children.length === 0)
      .map(describe);
  }
  window.__heal = { describe, candidates };
})();
`;
