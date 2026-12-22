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
  // A place to drop or choose files. Tools that use it can also be handed a file by another tool.
  function drop(text, accept, many, take, go = many ? 'Choose files' : 'Choose a file') {
    const file = h('input', { type: 'file', accept, multiple: !!many, className: 'hide', onchange: () => { const f = [...file.files]; file.value = ''; if (f.length) take(f); } });
    const phone = matchMedia('(pointer: coarse)').matches;
    const box = h('label', { className: 'drop' }, h('strong', {}, phone ? text.replace(/^Drop (.*) here$/, 'Add $1') : text), h('span', { className: 'go' }, go), file);
    box.ondragover = e => { e.preventDefault(); box.classList.add('over'); };
    box.ondragleave = () => box.classList.remove('over');
    box.ondrop = e => { e.preventDefault(); box.classList.remove('over'); const f = [...e.dataTransfer.files]; if (f.length) take(many ? f : f.slice(0, 1)); };
    J.give = take;
    return box;
  }
  const alertBox = () => { const p = h('p', { className: 'result bad', hidden: true }); p.setAttribute('role', 'alert'); p.say = t => { p.textContent = t || ''; p.hidden = !t; }; return p; };
  const range = (value, min, max, oninput, step = 1) => h('input', { type: 'range', min, max, step, value, oninput: e => oninput(+e.target.value) });
  // Where a pointer is on a canvas, in the canvas's own pixels.
  const spot = (e, c) => { const r = c.getBoundingClientRect(); return { x: (e.clientX - r.left) * c.width / r.width, y: (e.clientY - r.top) * c.height / r.height }; };
  return { drop, alertBox, range, spot, field, input, num, area, select, button, cols, stack, row, check, flash, copy, copyButton, saver };
})();
