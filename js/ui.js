/* Small building blocks for tools that draw their own controls: panels.js and slides.js. */
J.ui = (() => {
  const { h, save } = J;
  let ids = 0;
  const field = (label, el, hint) => { el.id ||= `p-${++ids}`; return h('label', { className: 'field', for: el.id }, h('span', {}, label), el, hint && h('small', {}, hint)); };
  const input = (props = {}) => h('input', { type: 'text', autocomplete: 'off', ...props });
  const num = (value, props = {}) => input({ type: 'number', step: 'any', inputmode: 'decimal', value, ...props });
  const area = (props = {}) => h('textarea', { rows: 8, spellcheck: false, ...props });
  const select = (opts, value) => { const s = h('select', {}, opts.map(([v, l]) => h('option', { value: v }, l))); s.value = value ?? opts[0][0]; return s; };
  const button = (text, onclick, className = 'quiet') => h('button', { type: 'button', className, onclick }, text);
  const cols = (...kids) => h('div', { className: 'cols' }, kids);
  const stack = (...kids) => h('div', { className: 'stack' }, kids);
  const row = (...kids) => h('div', { className: 'row' }, kids);
  const check = (text, checked) => { const box = h('input', { type: 'checkbox', checked }); return { box, el: h('label', { className: 'tick' }, box, h('span', {}, text)) }; };
  function flash(b, text) { const old = b.dataset.old ||= b.textContent; b.textContent = text; clearTimeout(b.wait); b.wait = setTimeout(() => { b.textContent = old; }, 1600); }
  async function copy(b, text, html) {
    try {
      if (html && self.ClipboardItem) await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }), 'text/html': new Blob([html], { type: 'text/html' }) })]);
      else await navigator.clipboard.writeText(text);
      flash(b, 'Copied');
    } catch {
      const t = h('textarea', { value: text });
      document.body.append(t); t.select();
      const ok = document.execCommand('copy');
      t.remove();
      flash(b, ok ? 'Copied' : 'Could not copy');
    }
  }
  const copyButton = (get, text = 'Copy', html) => button(text, e => copy(e.currentTarget, get(), html?.()));
  const saver = (text, make, className) => button(text, async e => {
    const b = e.currentTarget;
    b.disabled = true;
    try { const [name, blob] = await make(); const problem = await save(name, blob); flash(b, problem || 'Saved'); }
    catch (err) { console.error(err); flash(b, err.message); }
    b.disabled = false;
  }, className || 'go');
  return { field, input, num, area, select, button, cols, stack, row, check, flash, copy, copyButton, saver };
})();
