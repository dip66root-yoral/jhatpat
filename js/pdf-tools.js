/* PDF work only: no page code here. Every function takes bytes and gives bytes back. */
const PdfTools = (() => {
  const { PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFArray, PDFDict, PDFRef, StandardFonts, rgb, degrees, decodePDFRawStream } = PDFLib;
  const N = s => PDFName.of(s);

  pdfjsLib.GlobalWorkerOptions.workerSrc =
    'js/vendor/pdf.worker.min.js';

  // Open for viewing. isEvalSupported:false closes a known hole in older pdf.js versions.
  const view = bytes => pdfjsLib.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
  // Open for editing.
  const open = bytes => PDFDocument.load(bytes, { updateMetadata: false });

  const newCanvas = (w, h) => {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  };
  const toBytes = (canvas, type, q) => new Promise((ok, no) =>
    canvas.toBlob(async b => b ? ok(new Uint8Array(await b.arrayBuffer())) : no(new Error('This page is too large to convert at that size.')), type, q));

  async function renderPage(doc, n, scale, rot = 0) {
    const page = await doc.getPage(n);
    let vp = page.getViewport({ scale, rotation: (page.rotate + rot) % 360 });
    // Phones refuse very large canvases, so cap at 16 megapixels.
    const px = vp.width * vp.height;
    if (px > 16e6) vp = page.getViewport({ scale: scale * Math.sqrt(16e6 / px), rotation: (page.rotate + rot) % 360 });
    const c = newCanvas(vp.width, vp.height), ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    page.cleanup();
    return c;
  }

  // "1-3, 5, 8-" -> [1,2,3,5,8,...]
  function parseRange(text, max) {
    const out = [];
    for (const part of text.split(',').map(s => s.trim()).filter(Boolean)) {
      const m = part.match(/^(\d+)?\s*(-)?\s*(\d+)?$/);
      if (!m || (!m[1] && !m[3])) throw new Error(`"${part}" is not a page or a range. Try 1-3, 5.`);
      const a = m[1] ? +m[1] : 1, b = m[2] ? (m[3] ? +m[3] : max) : a;
      if (a < 1 || b > max || a > b) throw new Error(`"${part}" is outside this file, which has ${max} pages.`);
      for (let i = a; i <= b; i++) if (!out.includes(i)) out.push(i);
    }
    return out;
  }
  function toRange(pages) {
    const s = [...pages].sort((a, b) => a - b), out = [];
    for (let i = 0; i < s.length; i++) {
      let j = i;
      while (s[j + 1] === s[j] + 1) j++;
      out.push(i === j ? `${s[i]}` : `${s[i]}-${s[j]}`);
      i = j;
    }
    return out.join(', ');
  }

  async function merge(list, tick) {
    const out = await PDFDocument.create();
    for (let i = 0; i < list.length; i++) {
      tick(i / list.length);
      const src = await open(list[i]);
      (await out.copyPages(src, src.getPageIndices())).forEach(p => out.addPage(p));
    }
    return out.save();
  }

  // groups: [[1,2],[3]] gives one PDF per group
  async function extract(bytes, groups, tick) {
    const src = await open(bytes), files = [];
    for (let i = 0; i < groups.length; i++) {
      tick(i / groups.length);
      const out = await PDFDocument.create();
      (await out.copyPages(src, groups[i].map(n => n - 1))).forEach(p => out.addPage(p));
      files.push(await out.save());
    }
    return files;
  }

  // pages: [{n, rot}] in their new order
  async function arrange(bytes, pages) {
    const src = await open(bytes), out = await PDFDocument.create();
    const copies = await out.copyPages(src, pages.map(p => p.n - 1));
    copies.forEach((p, i) => {
      if (pages[i].rot) p.setRotation(degrees((p.getRotation().angle + pages[i].rot + 360) % 360));
      out.addPage(p);
    });
    return out.save();
  }

  /* ---------- compress ---------- */

  // Number of colour channels in a JPEG, read from its frame header.
  function jpegChannels(b) {
    let i = 2;
    while (i < b.length - 9) {
      if (b[i] !== 0xFF) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xC0 && m <= 0xCF && ![0xC4, 0xC8, 0xCC].includes(m)) return b[i + 9];
      if (m === 0xFF) { i++; continue; }
      i += 2 + (b[i + 2] << 8 | b[i + 3]);
    }
    return 0;
  }

  // Shrinks the photos inside the PDF and leaves the text alone.
  async function shrinkImages(bytes, maxSide, q, tick) {
    const doc = await open(bytes), ctx = doc.context;
    const all = ctx.enumerateIndirectObjects().filter(([, o]) =>
      o instanceof PDFRawStream && o.dict.get(N('Subtype')) === N('Image'));
    for (let k = 0; k < all.length; k++) {
      tick(k / all.length);
      const [ref, st] = all[k], d = st.dict;
      try {
        if (d.get(N('Decode')) || d.get(N('ImageMask')) || d.lookup(N('Mask')) instanceof PDFArray) continue;
        let filter = d.lookup(N('Filter'));
        if (filter instanceof PDFArray) { if (filter.size() !== 1) continue; filter = filter.lookup(0); }
        const w = d.lookup(N('Width'), PDFNumber).asNumber(), h = d.lookup(N('Height'), PDFNumber).asNumber();
        let cs = d.lookup(N('ColorSpace')), ch = 0;
        if (cs === N('DeviceRGB')) ch = 3;
        else if (cs === N('DeviceGray')) ch = 1;
        else if (cs instanceof PDFArray && cs.lookup(0) === N('ICCBased')) ch = cs.lookup(1).dict.lookup(N('N')).asNumber();
        if (ch !== 1 && ch !== 3) continue;             // skip CMYK and palettes: they would change colour

        let bmp;
        if (filter === N('DCTDecode')) {
          if (jpegChannels(st.contents) !== ch) continue;
          bmp = await createImageBitmap(new Blob([st.contents], { type: 'image/jpeg' }), { imageOrientation: 'none' });
        } else if (filter === N('FlateDecode') && w * h > 10000) {
          const bpc = d.lookup(N('BitsPerComponent'));
          if (!bpc || bpc.asNumber() !== 8 || d.get(N('DecodeParms'))) continue;
          const raw = decodePDFRawStream(st).decode();
          if (raw.length < w * h * ch) continue;
          const px = new ImageData(w, h);
          for (let i = 0, p = 0; i < w * h; i++, p += ch) {
            px.data[i * 4] = raw[p];
            px.data[i * 4 + 1] = raw[p + (ch === 3 ? 1 : 0)];
            px.data[i * 4 + 2] = raw[p + (ch === 3 ? 2 : 0)];
            px.data[i * 4 + 3] = 255;
          }
          bmp = await createImageBitmap(px);
        } else continue;

        const f = Math.min(1, maxSide / Math.max(w, h));
        const c = newCanvas(w * f, h * f), g = c.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(bmp, 0, 0, c.width, c.height);
        bmp.close();
        const jpg = await toBytes(c, 'image/jpeg', q);
        if (jpg.length >= st.contents.length) continue;
        d.set(N('Width'), PDFNumber.of(c.width));
        d.set(N('Height'), PDFNumber.of(c.height));
        d.set(N('ColorSpace'), N('DeviceRGB'));
        d.set(N('BitsPerComponent'), PDFNumber.of(8));
        d.set(N('Filter'), N('DCTDecode'));
        d.delete(N('DecodeParms'));
        ctx.assign(ref, PDFRawStream.of(d, jpg));
      } catch (e) { console.warn('Image left as it was', e); }
    }
    return doc.save({ useObjectStreams: true });
  }

  // Turns every page into a picture. Smallest result, but the text can no longer be selected.
  async function flatten(bytes, dpi, q, tick) {
    const doc = await view(bytes), out = await PDFDocument.create();
    try {
      for (let n = 1; n <= doc.numPages; n++) {
        tick((n - 1) / doc.numPages);
        const vp = (await doc.getPage(n)).getViewport({ scale: 1 });
        const img = await out.embedJpg(await toBytes(await renderPage(doc, n, dpi / 72), 'image/jpeg', q));
        out.addPage([vp.width, vp.height]).drawImage(img, { x: 0, y: 0, width: vp.width, height: vp.height });
      }
    } finally { doc.destroy(); }
    return out.save();
  }

  async function compress(bytes, { level, kb }, tick) {
    let best = { bytes, flat: false };
    const keep = (b, flat) => { if (b.length < best.bytes.length) best = { bytes: b, flat }; };
    if (level === 'light') keep(await shrinkImages(bytes, 2000, .75, tick), false);
    if (level === 'medium') keep(await shrinkImages(bytes, 1300, .55, tick), false);
    if (level === 'strong') {
      keep(await shrinkImages(bytes, 1000, .45, t => tick(t / 2)), false);
      keep(await flatten(bytes, 100, .5, t => tick(.5 + t / 2)), true);
    }
    if (level === 'target') {
      const goal = kb * 1000; // forms may count 1 KB as 1000 or 1024 bytes; 1000 passes both
      const steps = [[0, 2000, .75], [0, 1300, .55], [0, 900, .4], [1, 150, .6], [1, 110, .5], [1, 85, .4], [1, 65, .3], [1, 50, .2]];
      for (let i = 0; i < steps.length && best.bytes.length > goal; i++) {
        const [flat, size, q] = steps[i], t = x => tick((i + x) / steps.length);
        keep(await (flat ? flatten : shrinkImages)(bytes, size, q, t), !!flat);
      }
      best.missed = best.bytes.length > goal;
    }
    return best;
  }

  /* ---------- pictures ---------- */

  async function fromImages(files, { size, margin }, tick) {
    const out = await PDFDocument.create();
    for (let i = 0; i < files.length; i++) {
      tick(i / files.length);
      const bmp = await createImageBitmap(files[i], { imageOrientation: 'from-image' });
      const f = Math.min(1, 3000 / Math.max(bmp.width, bmp.height));
      const c = newCanvas(bmp.width * f, bmp.height * f), g = c.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, c.width, c.height);
      g.imageSmoothingQuality = 'high';
      g.drawImage(bmp, 0, 0, c.width, c.height);
      bmp.close();
      const img = await out.embedJpg(await toBytes(c, 'image/jpeg', .9)), m = +margin;
      let W, H, k;
      if (size === 'fit') {
        k = 595 / Math.max(c.width, c.height);
        W = c.width * k + 2 * m; H = c.height * k + 2 * m;
      } else {
        [W, H] = size === 'letter' ? [612, 792] : [595.28, 841.89];
        if (c.width > c.height) [W, H] = [H, W];
        k = Math.min((W - 2 * m) / c.width, (H - 2 * m) / c.height);
      }
      const w = c.width * k, h = c.height * k;
      out.addPage([W, H]).drawImage(img, { x: (W - w) / 2, y: (H - h) / 2, width: w, height: h });
    }
    return out.save();
  }

  async function toImages(bytes, { type, dpi }, tick) {
    const doc = await view(bytes), out = [];
    try {
      for (let n = 1; n <= doc.numPages; n++) {
        tick((n - 1) / doc.numPages);
        out.push(await toBytes(await renderPage(doc, n, dpi / 72), type === 'png' ? 'image/png' : 'image/jpeg', .9));
      }
    } finally { doc.destroy(); }
    return out;
  }

  /* ---------- stamps ---------- */

  // Page size as the reader sees it, and a way back to the page's own coordinates.
  function seen(page) {
    const b = page.getCropBox(), r = ((page.getRotation().angle % 360) + 360) % 360, side = r % 180 !== 0;
    return {
      r, W: side ? b.height : b.width, H: side ? b.width : b.height,
      at(x, y) {
        const [px, py] = r === 90 ? [b.width - y, x] : r === 180 ? [b.width - x, b.height - y] : r === 270 ? [y, b.height - x] : [x, y];
        return { x: b.x + px, y: b.y + py };
      }
    };
  }

  async function number(bytes, { place, start, style }) {
    const doc = await open(bytes), font = await doc.embedFont(StandardFonts.Helvetica);
    const pages = doc.getPages(), last = +start + pages.length - 1;
    pages.forEach((p, i) => {
      const n = +start + i, s = seen(p), size = 11;
      const text = style === 'of' ? `${n} of ${last}` : style === 'page' ? `Page ${n}` : `${n}`;
      const w = font.widthOfTextAtSize(text, size);
      const x = place.endsWith('left') ? 34 : place.endsWith('right') ? s.W - 34 - w : (s.W - w) / 2;
      const y = place.startsWith('top') ? s.H - 32 : 24;
      p.drawText(text, { ...s.at(x, y), size, font, color: rgb(.15, .15, .15), rotate: degrees(s.r) });
    });
    return doc.save();
  }

  // The text is drawn as a picture so Hindi, Bengali or any other script works.
  async function watermark(bytes, { text, color, opacity, angle }) {
    const px = 160, face = `700 ${px}px "Baloo 2","Baloo Da 2",sans-serif`;
    let c = newCanvas(1, 1), g = c.getContext('2d');
    g.font = face;
    c = newCanvas(Math.min(6000, g.measureText(text).width + 40), px * 1.7);
    g = c.getContext('2d');
    g.font = face;
    g.fillStyle = color;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, c.width / 2, c.height / 2, c.width - 20);
    const doc = await open(bytes), img = await doc.embedPng(await toBytes(c, 'image/png'));
    for (const p of doc.getPages()) {
      const s = seen(p), ratio = c.height / c.width;
      const w = Math.min((+angle ? Math.hypot(s.W, s.H) * .72 : s.W * .8), s.H * .22 / ratio), h = w * ratio;
      const mid = s.at(s.W / 2, s.H / 2), a = (s.r + +angle) * Math.PI / 180;
      p.drawImage(img, {
        x: mid.x - (Math.cos(a) * w / 2 - Math.sin(a) * h / 2),
        y: mid.y - (Math.sin(a) * w / 2 + Math.cos(a) * h / 2),
        width: w, height: h, rotate: degrees(s.r + +angle), opacity: opacity / 100
      });
    }
    return doc.save();
  }

  /* ---------- remove a watermark ---------- */

  // Splits a page's drawing instructions into { o: operator, a: operands, s, e: where it sits }.
  function readOps(t) {
    const ops = [], white = ' \t\r\n\f\0', stop = white + '()<>[]{}/%';
    let i = 0, a = [], s = -1;
    const string = () => {
      let depth = 0;
      for (; i < t.length; i++) {
        if (t[i] === '\\') i++;
        else if (t[i] === '(') depth++;
        else if (t[i] === ')' && !--depth) { i++; return; }
      }
    };
    while (i < t.length) {
      const c = t[i], at = i;
      if (white.includes(c)) { i++; continue; }
      if (c === '%') { while (i < t.length && t[i] !== '\n' && t[i] !== '\r') i++; continue; }
      if (s < 0) s = i;
      if (c === '(') string();
      else if (c === '<' && t[i + 1] !== '<') { i = t.indexOf('>', i) + 1; if (!i) i = t.length; }
      else if ('<>'.includes(c)) i += 2;
      else if ('[]{})'.includes(c)) i++;
      else {
        i++;
        while (i < t.length && !stop.includes(t[i])) i++;
        const w = t.slice(at, i);
        if (c !== '/' && !/^[+-]?[\d.]/.test(w) && !['true', 'false', 'null'].includes(w)) {
          if (w === 'ID') { const m = /\sEI(?=\s|$)/g; m.lastIndex = i; const end = m.exec(t); i = end ? m.lastIndex : t.length; }
          if (w !== 'BI') { ops.push({ o: w, a, s, e: i }); a = []; s = -1; }
          continue;
        }
      }
      a.push(t.slice(at, i));
    }
    return ops;
  }

  const times = (m, n) => [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3], m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];
  const boxOf = (m, [x0, y0, x1, y1]) => {
    const p = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => [x * m[0] + y * m[2] + m[4], x * m[1] + y * m[3] + m[5]]);
    const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  };
  const slanted = m => { const d = Math.abs(Math.atan2(m[1], m[0]) * 180 / Math.PI) % 90; return d > 4 && d < 86; };
  const latin = b => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return s; };
  const SHOW = ['Tj', 'TJ', "'", '"'], PAINT = ['S', 's', 'f', 'F', 'f*', 'B', 'B*', 'b', 'b*'];

  // Goes through every page and lists each thing drawn there that could be a watermark.
  async function scanMarks(doc, tick) {
    const ctx = doc.context, pages = doc.getPages(), marks = new Map(), boxes = new Map(), prints = new Map();
    let skipped = 0;
    const dict = d => d instanceof PDFDict ? d : d?.dict;
    const nums = (d, k) => { const v = d.lookup(N(k)); return v instanceof PDFArray ? v.asArray().map(x => ctx.lookup(x).asNumber()) : null; };
    const named = (res, kind, name) => { const d = res?.lookup(N(kind)); return d instanceof PDFDict ? d.get(N(name.slice(1))) : undefined; };
    const print = raw => {
      const id = String(raw);
      if (raw instanceof PDFRef && prints.has(id)) return prints.get(id);
      const st = ctx.lookup(raw), b = st.contents || new Uint8Array(), step = Math.max(1, Math.floor(b.length / 4096));
      let h = 2166136261;
      for (let i = 0; i < b.length; i += step) h = Math.imul(h ^ b[i], 16777619);
      const v = `${b.length}.${h}.${st.dict.get(N('Width')) || ''}`;
      prints.set(id, v);
      return v;
    };
    const load = (id, streams, res, save) => {
      if (!boxes.has(id)) {
        const text = streams.map(s => latin(s instanceof PDFRawStream ? decodePDFRawStream(s).decode() : s.getContents())).join('\n');
        boxes.set(id, { text, ops: readOps(text), res, save });
      }
      return boxes.get(id);
    };
    const note = (key, page, u) => {
      if (!marks.has(key)) marks.set(key, { key, kind: u.kind, pages: new Set(), cuts: [], page, box: u.box, at: u.at, sure: false, clear: false, slant: false, big: false, via: u.via });
      const m = marks.get(key);
      m.pages.add(page);
      m.cuts.push(u);
      for (const k of ['sure', 'clear', 'slant', 'big']) m[k] ||= !!u[k];
    };

    function walk(box, page, area, ctm, alpha, via, depth) {
      let g = { ctm, alpha, font: '', size: 0, lead: 0 }, tm = [1, 0, 0, 1, 0, 0], line = tm, text = null, tag = null;
      const stack = [], nest = [], R = box.res;
      const large = b => b && (b[2] - b[0]) * (b[3] - b[1]) > area * .12;
      box.ops.forEach((op, i) => {
        const { o, a } = op, n = () => a.map(Number);
        const move = (x, y) => { line = times([1, 0, 0, 1, x, y], line); tm = line; };
        if (o === 'q') stack.push({ ...g });
        else if (o === 'Q') g = stack.pop() || g;
        else if (o === 'cm') g.ctm = times(n(), g.ctm);
        else if (o === 'gs') { const d = ctx.lookup(named(R, 'ExtGState', a[0])), v = d instanceof PDFDict && d.lookup(N('ca')); if (v instanceof PDFNumber) g.alpha = alpha * v.asNumber(); }
        else if (o === 'Tf') { const f = dict(ctx.lookup(named(R, 'Font', a[0]))); g.font = String(f?.get(N('BaseFont')) || '').replace(/^\/[A-Z]{6}\+/, '/'); g.size = +a[1]; }
        else if (o === 'TL') g.lead = +a[0];
        else if (o === 'BDC' || o === 'BMC') {
          let is = false;
          if (o === 'BDC') {
            const p = a[1]?.[0] === '/' ? dict(ctx.lookup(named(R, 'Properties', a[1]))) : null;
            is = /watermark/i.test(p ? ['Name', 'Subtype', 'Type'].map(k => { const v = p.lookup(N(k)); return v?.decodeText ? v.decodeText() : String(v); }).join() : a.slice(1).join(' '));
          }
          nest.push(is);
          if (is && !tag) tag = { kind: 'layer', box: null, cut: [], sure: true, via, where: box, depth: nest.length };
        } else if (o === 'EMC') {
          if (tag && tag.depth === nest.length) { note('layer', page, tag); tag = null; }
          nest.pop();
        } else if (o === 'BT') { tm = line = [1, 0, 0, 1, 0, 0]; text = { kind: 'text', cut: [], at: [], raw: '', via, where: box }; }
        else if (o === 'Tm') tm = line = n();
        else if (o === 'Td') move(+a[0], +a[1]);
        else if (o === 'TD') { g.lead = -a[1]; move(+a[0], +a[1]); }
        else if (o === 'T*') move(0, -g.lead);
        else if (SHOW.includes(o)) {
          if (o === "'" || o === '"') move(0, -g.lead);
          if (tag) tag.cut.push(i);
          else if (text) {
            const m = times(tm, g.ctm), high = g.size * Math.hypot(m[2], m[3]);
            text.cut.push(i);
            text.at.push([m[4], m[5]]);
            text.raw += `${g.font}${Math.round(high)}${a.join('')}`;
            text.clear ||= g.alpha < .95;
            text.slant ||= slanted(m);
            text.big ||= high > 34;
          }
        } else if (o === 'ET') { if (text?.cut.length) note(`text ${text.raw}`, page, text); text = null; }
        else if (o === 'Do') {
          const raw = named(R, 'XObject', a[0]), st = ctx.lookup(raw);
          if (!st?.dict) return;
          const form = st.dict.lookup(N('Subtype')) === N('Form');
          const m = form ? times(nums(st.dict, 'Matrix') || [1, 0, 0, 1, 0, 0], g.ctm) : g.ctm;
          const b = boxOf(m, form ? nums(st.dict, 'BBox') || [0, 0, 1, 1] : [0, 0, 1, 1]), key = `${form ? 'form' : 'image'} ${print(raw)}`;
          if (tag) { tag.cut.push(i); tag.box ||= b; return; }
          note(key, page, { kind: form ? 'form' : 'image', cut: [i], box: b, via, where: box, clear: g.alpha < .95, slant: slanted(m), big: large(b) });
          if (form && raw instanceof PDFRef && depth < 4) {
            try { walk(load(String(raw), [st], st.dict.lookup(N('Resources')) || R, out => putForm(ctx, raw, st, out)), page, area, m, g.alpha, key, depth + 1); }
            catch (e) { skipped++; console.warn(e); }
          }
        } else if (tag && (PAINT.includes(o) || o === 'sh' || o === 'ID')) tag.cut.push(i);
      });
      if (tag) note('layer', page, tag);
    }

    for (let i = 0; i < pages.length; i++) {
      if (i % 5 === 0) { tick(i / pages.length); await new Promise(r => setTimeout(r)); }
      const p = pages[i], { width, height } = p.getCropBox();
      try {
        const c = p.node.Contents(), parts = !c ? [] : c instanceof PDFArray ? c.asArray().map(x => ctx.lookup(x)) : [c];
        const box = load(`page ${i}`, parts, p.node.Resources(), out => p.node.set(N('Contents'), ctx.register(ctx.flateStream(out))));
        walk(box, i, width * height, [1, 0, 0, 1, 0, 0], 1, null, 0);
      } catch (e) { skipped++; console.warn(e); }
      const an = p.node.Annots();
      for (const raw of an ? an.asArray() : []) {
        const d = ctx.lookup(raw), type = d instanceof PDFDict && String(d.lookup(N('Subtype')));
        if (type === '/Watermark' || type === '/Stamp') note(`annot ${type}`, i, { kind: type === '/Stamp' ? 'stamp' : 'layer', box: nums(d, 'Rect'), annot: [p, raw], sure: type === '/Watermark' });
      }
    }
    return { marks, skipped, total: pages.length };
  }
  function putForm(ctx, ref, old, bytes) {
    const st = ctx.flateStream(bytes);
    for (const [k, v] of old.dict.entries()) if (!['/Length', '/Filter', '/DecodeParms'].includes(String(k))) st.dict.set(k, v);
    ctx.assign(ref, st);
  }

  // What to offer: [{ key, label, pages, likely, pic }]. Likely ones start ticked.
  async function findMarks(bytes, tick) {
    const doc = await open(bytes), { marks, total } = await scanMarks(doc, t => tick(t * .7));
    const many = Math.max(2, Math.ceil(total * .6)), list = [];
    for (const m of marks.values()) {
      const n = m.pages.size, often = n >= many;
      const likely = m.sure || ((m.slant || m.clear) && m.big && m.kind !== 'form') || (m.kind === 'form' && often && (m.slant || m.clear)) || (m.slant && often);
      if (likely || often || m.kind === 'stamp') list.push({ ...m, likely });
    }
    const keys = new Set(list.map(m => m.key));
    const shown = list.filter(m => !m.via || !keys.has(m.via)).sort((a, b) => b.likely - a.likely || b.big - a.big || b.pages.size - a.pages.size).slice(0, 8);
    const pdf = await view(bytes), pics = new Map(), out = [];
    try {
      for (const m of shown) {
        const page = await pdf.getPage(m.page + 1);
        let label = { layer: 'Watermark layer', stamp: 'Stamp', image: 'Picture', form: 'Drawing', text: 'Text' }[m.kind], box = m.box;
        if (m.kind === 'text') {
          const hit = (await page.getTextContent()).items.filter(x => x.str?.trim() && m.at.some(([px, py]) => Math.hypot(x.transform[4] - px, x.transform[5] - py) < 2));
          if (hit.length) {
            const str = hit.map(x => x.str.trim()).join(' ');
            label = `"${str.length > 40 ? `${str.slice(0, 38)}…` : str}"`;
            if (m.big && /\b(draft|confidential|sample|specimen|copy|watermark|void|duplicate)\b/i.test(str)) m.likely = true;
            const [a, b, c, d, x, y] = hit[0].transform, k = Math.hypot(a, b) || 1, w = hit[0].width;
            box = boxOf([a / k * w, b / k * w, c, d, x, y], [0, -.2, 1, 1]);
          }
        }
        if (!pics.has(m.page)) pics.set(m.page, await renderPage(pdf, m.page + 1, 1));
        out.push({ key: m.key, label, pages: m.pages.size, likely: m.likely, pic: crop(pics.get(m.page), page.getViewport({ scale: 1 }), box) });
      }
    } finally { pdf.destroy(); }
    return out;
  }
  function crop(from, vp, box) {
    const c = newCanvas(112, 112), g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 112, 112);
    let x = 0, y = 0, w = from.width, h = from.height;
    if (box) {
      const r = vp.convertToViewportRectangle(box);
      x = Math.max(0, Math.min(r[0], r[2]) - 4); y = Math.max(0, Math.min(r[1], r[3]) - 4);
      w = Math.min(from.width, Math.max(r[0], r[2]) + 4) - x; h = Math.min(from.height, Math.max(r[1], r[3]) + 4) - y;
      if (w < 1 || h < 1) return c;
    }
    const k = Math.min(112 / w, 112 / h);
    g.imageSmoothingQuality = 'high';
    g.drawImage(from, x, y, w, h, (112 - w * k) / 2, (112 - h * k) / 2, w * k, h * k);
    return c;
  }

  async function removeMarks(bytes, keys, tick) {
    const doc = await open(bytes), ctx = doc.context, { marks, skipped } = await scanMarks(doc, tick);
    const cuts = new Map(), touched = new Set();
    let first = Infinity;
    for (const k of keys) {
      const m = marks.get(k);
      if (!m) continue;
      m.pages.forEach(p => { touched.add(p); first = Math.min(first, p); });
      for (const u of m.cuts) {
        if (u.annot) { const an = u.annot[0].node.Annots(), i = an.asArray().indexOf(u.annot[1]); if (i >= 0) an.remove(i); continue; }
        if (!cuts.has(u.where)) cuts.set(u.where, new Set());
        u.cut.forEach(i => cuts.get(u.where).add(i));
      }
    }
    for (const [box, set] of cuts) {
      let out = '', at = 0;
      const gone = new Set();
      for (const i of [...set].sort((a, b) => a - b)) {
        const { o, a, s, e } = box.ops[i];
        if (o === 'Do') gone.add(a[0]);
        // Keep the side effects: a cut shape must still end its path, and ' and " still move down a line.
        out += box.text.slice(at, s) + (PAINT.includes(o) ? ' n ' : o === "'" || o === '"' ? ' T* ' : ' ');
        at = e;
      }
      out += box.text.slice(at);
      const b = new Uint8Array(out.length);
      for (let i = 0; i < out.length; i++) b[i] = out.charCodeAt(i);
      box.save(b);
      // Take the picture itself out of the file too, unless something still draws it.
      box.ops.forEach((op, i) => { if (op.o === 'Do' && !set.has(i)) gone.delete(op.a[0]); });
      const x = box.res?.lookup(N('XObject'));
      if (!skipped && x instanceof PDFDict) for (const name of gone) box.drop = [...(box.drop || []), [x, N(name.slice(1))]];
    }
    const refs = new Set();
    for (const box of cuts.keys()) for (const [x, name] of box.drop || []) { const r = x.get(name); if (r instanceof PDFRef) refs.add(r); x.delete(name); }
    const used = new Set();
    const seek = o => { if (o instanceof PDFRef) used.add(o); else if (o instanceof PDFArray) o.asArray().forEach(seek); else { const d = o instanceof PDFDict ? o : o?.dict; if (d) d.values().forEach(seek); } };
    if (refs.size) ctx.enumerateIndirectObjects().forEach(([, o]) => seek(o));
    refs.forEach(r => { if (!used.has(r)) ctx.delete(r); });
    return { bytes: await doc.save(), pages: touched.size, first: first === Infinity ? 0 : first };
  }

  // For scans, where the mark is part of the picture: push everything lighter than a point to white.
  async function fadeMarks(bytes, strength, tick) {
    const doc = await view(bytes), out = await PDFDocument.create(), top = 245 - strength * 1.4;
    const map = Uint8ClampedArray.from({ length: 256 }, (_, v) => v * 255 / top);
    try {
      for (let n = 1; n <= doc.numPages; n++) {
        tick((n - 1) / doc.numPages);
        const vp = (await doc.getPage(n)).getViewport({ scale: 1 }), c = await renderPage(doc, n, 170 / 72), g = c.getContext('2d');
        const px = g.getImageData(0, 0, c.width, c.height), d = px.data;
        for (let i = 0; i < d.length; i += 4) { d[i] = map[d[i]]; d[i + 1] = map[d[i + 1]]; d[i + 2] = map[d[i + 2]]; }
        g.putImageData(px, 0, 0);
        const img = await out.embedJpg(await toBytes(c, 'image/jpeg', .82));
        out.addPage([vp.width, vp.height]).drawImage(img, { x: 0, y: 0, width: vp.width, height: vp.height });
      }
    } finally { doc.destroy(); }
    return out.save();
  }

  async function sample(title, pages) {
    const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.HelveticaBold), body = await doc.embedFont(StandardFonts.Helvetica);
    for (let i = 1; i <= pages; i++) {
      const p = doc.addPage([595, 842]);
      p.drawRectangle({ x: 0, y: 742, width: 595, height: 100, color: i % 2 ? rgb(.12, .19, .75) : rgb(.95, .45, .58) });
      p.drawText(title, { x: 50, y: 780, size: 30, font, color: rgb(1, 1, 1) });
      p.drawText(`${i}`, { x: 50, y: 560, size: 150, font, color: rgb(.12, .19, .75) });
      for (let k = 0; k < 13; k++) p.drawText('Sample text, here only so you can try the tool out.', { x: 50, y: 480 - k * 26, size: 15, font: body, color: rgb(.3, .3, .35) });
    }
    return doc.save();
  }

  return { view, open, seen, renderPage, parseRange, toRange, merge, extract, arrange, compress, fromImages, toImages, number, watermark, findMarks, removeMarks, fadeMarks, sample };
})();
