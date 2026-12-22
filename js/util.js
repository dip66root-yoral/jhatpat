/* Small helpers shared by every tool. */
const J = (() => {
  const $ = id => document.getElementById(id);
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const base = f => f.name.replace(/\.[^.]+$/, '');
  const kb = n => n < 1e6 ? `${Math.max(1, Math.round(n / 1000))} KB` : `${(n / 1e6).toFixed(1)} MB`;
  const pdfBlob = b => new Blob([b], { type: 'application/pdf' });
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* Libraries load only when a tool needs them, so the page opens fast on a phone. */
  const LIBS = {
    pdf: ['js/vendor/pdf-lib.min.js', 'js/vendor/pdf.min.js', 'js/pdf-tools.js'],
    zip: ['js/vendor/jszip.min.js'],
    pptx: ['js/vendor/jszip.min.js', 'js/vendor/pptxgen.min.js'],
    qr: ['js/vendor/qrcode.js'],
    qpdf: ['js/vendor/qpdf.js'],
    ocr: ['js/vendor/tesseract.min.js'],
    'ocr-eng': ['js/vendor/ocr-eng.js'],
    'ocr-hin': ['js/vendor/ocr-hin.js'],
    'ocr-ben': ['js/vendor/ocr-ben.js'],
    cutout: ['js/vendor/ort.js', 'js/vendor/u2netp.js']
  };
  const loaded = {};
  const script = src => new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = ok;
    s.onerror = () => { s.remove(); no(new Error('This tool could not load. Check your internet connection and try again.')); };
    document.head.append(s);
  });
  const need = name => loaded[name] ||= (async () => { for (const s of LIBS[name]) await (loaded[s] ||= script(s)); })()
    .catch(e => { delete loaded[name]; LIBS[name].forEach(s => delete loaded[s]); throw e; });

  async function zipOr(files, name) {
    if (files.length === 1) return { name: files[0].name, blob: files[0].blob };
    await need('zip');
    const zip = new JSZip(), used = new Set();
    files.forEach(f => {
      let n = f.name, k = 2;
      while (used.has(n)) n = f.name.replace(/(\.[^.]+)$/, ` (${k++})$1`);
      used.add(n);
      zip.file(n, f.blob);
    });
    return { name: `${name}.zip`, blob: await zip.generateAsync({ type: 'blob' }), note: `${files.length} files inside.` };
  }

  /* h('p', { className: 'x' }, 'text') builds an element. Text is always text, never markup. */
  function h(tag, props = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'data') Object.assign(el.dataset, v);
      else if (k.startsWith('aria') || k === 'for' || k === 'list' || k === 'inputmode') el.setAttribute(k.replace(/^aria(.)/, (_, c) => `aria-${c.toLowerCase()}`), v);
      else el[k] = v;
    }
    el.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false));
    return el;
  }

  // On claude.ai the page must ask Claude to save. Anywhere else a normal download works.
  const host = self.claude?.use ? self.claude.use('downloads').catch(() => null) : null;
  // Gives back '' when saved, or a sentence that says what went wrong.
  async function save(name, blob) {
    if (!host) {
      const a = h('a', { href: URL.createObjectURL(blob), download: name });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      return '';
    }
    try {
      const d = await host;
      if (!d) return 'Saving is not available in this view. Open the site itself to save files.';
      await d.save({ filename: name, data: blob });
      return '';
    } catch (err) {
      const why = {
        declined: 'Not saved.', rate_limited: 'Please wait a moment, then press Save again.',
        too_large: 'This file is too big to save here. Open the site itself to save it.',
        host_unavailable: 'This app cannot save files. Open the page in a browser instead.'
      };
      return why[err.code] || 'The file could not be saved in this view. Open the page in a browser and try again.';
    }
  }

  // Drafts stay in this browser only.
  const keep = {
    get(k) { try { return JSON.parse(localStorage.getItem(`jhatpat-${k}`)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(`jhatpat-${k}`, JSON.stringify(v)); } catch {} },
    drop(k) { try { localStorage.removeItem(`jhatpat-${k}`); } catch {} }
  };

  /* ---------- canvas ---------- */
  const newCanvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
  const toBlob = (c, type = 'image/jpeg', q = .92) => new Promise((ok, no) => c.toBlob(b => {
    if (!b) return no(new Error('This picture is too large for your device. Try a smaller size.'));
    if (b.type !== type) return no(new Error(`This browser cannot save ${type.split('/')[1].toUpperCase()} files. Choose JPG or PNG.`));
    ok(b);
  }, type, q));
  // Phones refuse very large canvases, so stay under 16 megapixels.
  const cap = (w, h) => { const f = Math.min(1, Math.sqrt(16e6 / (w * h))); return [Math.round(w * f), Math.round(h * f)]; };

  return { $, plural, base, kb, pdfBlob, clamp, need, zipOr, h, save, keep, newCanvas, toBlob, cap, tools: {} };
})();
