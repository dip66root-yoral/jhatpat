/* Signature resizer, image to text, photo collage and blur part of a photo. */
{
  const { h, kb, base, newCanvas, toBlob, tools, need, plural, zipOr, clamp, ui } = J, { common, underLimit, withDpi } = J.photo;
  const { field, select, button, stack, row, check, saver, drop, alertBox, range, spot, area, copyButton } = ui;
  const PICS = 'image/jpeg,image/png,image/webp', CM = 300 / 2.54;

  /* ---------- signature resizer ---------- */

  // The part of a black and white picture that holds the ink, ignoring dust.
  function inkBox(c) {
    const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data, across = new Uint32Array(c.width), down = new Uint32Array(c.height);
    for (let y = 0, i = 0; y < c.height; y++) for (let x = 0; x < c.width; x++, i += 4) if (d[i] < 110) { across[x]++; down[y]++; }
    const ends = list => { const least = Math.max(1, Math.round(c.width / 700)); let a = 0, b = list.length - 1; while (a < b && list[a] < least) a++; while (b > a && list[b] < least) b--; return [a, b]; };
    const [x0, x1] = ends(across), [y0, y1] = ends(down);
    if (x1 - x0 < 8 || y1 - y0 < 4) return null;
    const m = Math.round((x1 - x0) * .03) + 2, X = Math.max(0, x0 - m), Y = Math.max(0, y0 - m);
    return [X, Y, Math.min(c.width, x1 + m) - X, Math.min(c.height, y1 + m) - Y];
  }
  // Some forms also refuse files that are too small. A hidden comment adds the missing bytes and leaves the picture alone.
  async function atLeast(blob, bytes) {
    const b = new Uint8Array(await blob.arrayBuffer()), extra = [];
    for (let left = bytes - b.length; left > 0;) { const n = clamp(left, 4, 65000), seg = new Uint8Array(n).fill(32); seg.set([0xFF, 0xFE, (n - 2) >> 8, (n - 2) & 255]); extra.push(seg); left -= n; }
    // Comments sit after the first header block, where every reader expects them.
    const at = b[3] === 0xE0 ? 4 + (b[4] << 8 | b[5]) : 2;
    return extra.length ? new Blob([b.slice(0, at), ...extra, b.slice(at)], { type: 'image/jpeg' }) : blob;
  }
  tools['signature-resize'] = {
    ...common, mode: 'files', many: true, icon: 'M4 5h16v14H4zM7 14c2-6 4-7 4-5s-2 5-1 5 2-3 3-3 0 2 1 2 1-1 3-1', words: 'sign exam job form ssc bank railway kb pixel cm upload small',
    tab: 'Signature', name: 'Signature resizer', blurb: 'Get a signature to the exact size and KB a form asks for.', go: 'Make signature',
    steps: ['Add a photo of your signature on plain white paper.', 'Choose the size and the KB limits printed on the form.', 'Press Make signature and save.'],
    tip: 'Every form has its own rule and they change each year, so copy the numbers from the notice you are filling. Sizes in cm use 300 dots per inch.',
    fields: [
      { id: 'size', type: 'select', label: 'Size', def: '140x60', opts: [['140x60', '140 × 60 pixels'], ['4x2', '4 × 2 cm'], ['6x2', '6 × 2 cm'], ['3.5x1.5', '3.5 × 1.5 cm'], ['px', 'My own, in pixels'], ['cm', 'My own, in cm']] },
      { id: 'w', type: 'number', label: 'Width', def: 300, min: .5, max: 4000, step: 'any', when: o => ['px', 'cm'].includes(o.size) },
      { id: 'h', type: 'number', label: 'Height', def: 100, min: .5, max: 4000, step: 'any', when: o => ['px', 'cm'].includes(o.size) },
      { id: 'most', type: 'number', label: 'At most, in KB', def: 20, min: 2, max: 5000 },
      { id: 'least', type: 'number', label: 'At least, in KB (optional)', def: 10, min: 1, max: 5000, opt: true },
      { id: 'tidy', type: 'check', label: 'Trim the empty paper and make it white', def: true }
    ],
    async run(s, o, tick) {
      if (+o.least && +o.least >= +o.most) throw new Error('"At least" must be smaller than "At most".');
      const own = ['px', 'cm'].includes(o.size), [w, hh] = own ? [+o.w, +o.h] : o.size.split('x').map(Number), cm = o.size === 'cm' || !own && w < 20;
      const W = Math.round(w * (cm ? CM : 1)), H = Math.round(hh * (cm ? CM : 1));
      if (W * H > 16e6 || W < 10 || H < 10) throw new Error('That size will not work. Check the width and height.');
      let last = '', missed = 0;
      const files = [];
      for (const [i, item] of s.items.entries()) {
        tick(i / s.items.length);
        let c = await J.scan.load(item.file, 1800), box = [0, 0, c.width, c.height];
        if (o.tidy) { const ink = J.scan.clean(c, 'ink'); box = inkBox(ink) || box; c = J.scan.clean(c, 'colour'); }
        const out = newCanvas(W, H), g = out.getContext('2d'), k = Math.min(W / box[2], H / box[3]) * (o.tidy ? .94 : 1);
        g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
        g.imageSmoothingQuality = 'high';
        g.drawImage(c, ...box, (W - box[2] * k) / 2, (H - box[3] * k) / 2, box[2] * k, box[3] * k);
        const r = await underLimit(out, o.most * 1000, false);
        if (!r.ok) missed++;
        let blob = await withDpi(r.blob, cm ? 300 : 96);
        // 1 KB can mean 1000 or 1024 bytes. Aim above the larger when there is room.
        if (+o.least) blob = await atLeast(blob, Math.min(o.least * 1024 + 300, o.most * 1000));
        last = `${W} × ${H} pixels, ${kb(blob.size)}.`;
        files.push({ name: `${base(item.file)}-signature.jpg`, blob });
      }
      return { ...await zipOr(files, 'signatures'), plain: true, note: (files.length === 1 ? last : `${plural(files.length, 'signature')} made.`) + (missed ? ' That is still over your KB limit. Use a smaller size or a higher limit.' : '') };
    }
  };

  /* ---------- image to text ---------- */

  const bytesOf = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
  tools['image-to-text'] = {
    cat: 'photo', mode: 'panel', takes: 'image pdf', many: true, icon: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 9h8M12 9v7', words: 'ocr read scan copy words extract hindi bengali bangla notes handwriting photo pdf',
    tab: 'To text', name: 'Image to text', blurb: 'Copy the words out of a photo, screenshot or scan.',
    steps: ['Choose the language in the picture.', 'Add photos, screenshots or a scanned PDF.', 'Check the text against the picture, then copy or save it.'],
    tip: 'Clear printed text works best. It reads English most accurately, Hindi and Bengali with more mistakes, and handwriting poorly. The first use loads up to 6 MB and then it is quicker.',
    panel(root) {
      const msg = alertBox(), state = h('p', { className: 'soft', hidden: true }), out = area({ rows: 14 }), done = stack(field('Text found', out, 'You can correct it here.'), row(copyButton(() => out.value, 'Copy text'), saver('Save as text file', async () => ['text.txt', new Blob([out.value], { type: 'text/plain;charset=utf-8' })]), button('Clear', () => { out.value = ''; done.hidden = true; })));
      const lang = select([['eng', 'English'], ['hin', 'Hindi and English'], ['ben', 'Bengali and English']], 'eng');
      let busy = false, halt;
      const stop = button('Stop', () => halt?.());
      stop.hidden = true;
      done.hidden = true;
      state.setAttribute('role', 'status');
      async function take(files) {
        if (busy) return;
        busy = true; stop.hidden = false; msg.say('');
        const stopped = new Promise((_, no) => { halt = () => no(new Error('Stopped')); });
        const watch = setInterval(() => root.isConnected || halt(), 1000);
        stopped.catch(() => {});
        state.hidden = false; state.textContent = 'Getting ready…';
        let worker;
        try {
          const use = lang.value === 'eng' ? ['eng'] : [lang.value, 'eng'], at = p => new URL(`js/vendor/${p}`, document.baseURI).href;
          await Promise.all(['ocr', ...use.map(l => `ocr-${l}`)].map(l => need(l)));
          let label = '';
          worker = await new Promise((ok, no) => { Tesseract.createWorker(use.map(code => ({ code, data: bytesOf(J.ocr[code]) })), 1, {
            workerPath: at('tesseract-worker.min.js'), corePath: at('tesseract-core-simd-lstm.wasm.js'), workerBlobURL: false, cacheMethod: 'none',
            logger: m => { if (m.status === 'recognizing text') state.textContent = `${label} ${Math.round(m.progress * 100)}%`; }, errorHandler: e => no(new Error(String(e)))
          }).then(ok, no); });
          const found = [];
          const read = async (c, name) => {
            if (!root.isConnected) return;
            label = `Reading ${name}`; state.textContent = `${label}…`;
            const { data } = await Promise.race([worker.recognize(c), stopped]);
            if (data.text.trim()) found.push(data.text.replace(/\n{3,}/g, '\n\n').trim());
          };
          for (const f of files) {
            if (/pdf$/i.test(f.type || f.name)) {
              await need('pdf');
              const doc = await PdfTools.view(new Uint8Array(await f.arrayBuffer()));
              try { for (let n = 1; n <= doc.numPages; n++) await read(await PdfTools.renderPage(doc, n, 2.4), `page ${n} of ${doc.numPages}`); } finally { doc.destroy(); }
            } else {
              let c = await J.scan.load(f, 3000);
              // Small screenshots read better when enlarged.
              const k = Math.max(c.width, c.height) < 1300 ? 2 : 1;
              if (k > 1) { const b = newCanvas(c.width * k, c.height * k), g = b.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, b.width, b.height); c = b; }
              await read(c, files.length > 1 ? f.name : 'the picture');
            }
          }
          if (!found.length) msg.say('No text was found. Try a sharper, straighter photo, and check the language.');
          else { out.value = [done.hidden ? '' : out.value.trim(), ...found].filter(Boolean).join('\n\n'); done.hidden = false; done.scrollIntoView({ block: 'nearest' }); }
        } catch (e) { if (e.message === 'Stopped') return; console.error(e); msg.say(/password/i.test(e.message) ? 'This PDF is locked. Take the password off first with PDF password.' : 'This file could not be read. Try a JPG, a PNG or a PDF.'); }
        finally { clearInterval(watch); worker?.terminate(); busy = false; state.hidden = stop.hidden = true; }
      }
      root.append(stack(field('Language in the picture', lang), drop('Drop pictures or a PDF here', `${PICS},application/pdf,.pdf`, true, take), state, stop, msg, done));
    }
  };

  /* ---------- collage ---------- */

  // Each layout gives boxes as parts of the whole: x, y, width, height.
  const LAYOUT = {
    grid: n => { const across = n <= 3 ? Math.min(2, n) : Math.ceil(Math.sqrt(n)), down = Math.ceil(n / across), out = []; for (let r = 0, i = 0; r < down; r++) { const k = Math.min(across, n - i); for (let q = 0; q < k; q++, i++) out.push([q / k, r / down, 1 / k, 1 / down]); } return out; },
    big: n => n === 1 ? [[0, 0, 1, 1]] : [[0, 0, 1, .62], ...Array.from({ length: n - 1 }, (_, i) => [i / (n - 1), .62, 1 / (n - 1), .38])],
    side: n => n === 1 ? [[0, 0, 1, 1]] : [[0, 0, .62, 1], ...Array.from({ length: n - 1 }, (_, i) => [.62, i / (n - 1), .38, 1 / (n - 1)])],
    rows: n => Array.from({ length: n }, (_, i) => [0, i / n, 1, 1 / n]),
    columns: n => Array.from({ length: n }, (_, i) => [i / n, 0, 1 / n, 1])
  };
  tools['photo-collage'] = {
    cat: 'photo', mode: 'panel', takes: 'image', many: true, icon: 'M4 4h9v9H4zM15.500 4H20v9h-4.500zM4 15.500h5V20H4zM11.500 15.500H20V20h-8.500z'.replaceAll('.500', '.5'), words: 'grid combine join pictures side by side instagram before after frame',
    tab: 'Collage', name: 'Photo collage', blurb: 'Put two to twelve photos together in one picture.',
    steps: ['Add your photos.', 'Pick a layout, a shape and the gap.', 'Drag a photo to move it inside its frame, then save.'],
    tip: 'Tap a photo to select it. You can then zoom it, change its place in the order or take it out.',
    panel(root) {
      const pics = [], msg = alertBox(), work = stack(), c = h('canvas', { className: 'plate' }), o = { layout: 'grid', shape: '1x1', gap: 2, round: 0, back: '#ffffff' };
      let on = -1, boxes = [];
      c.setAttribute('aria-label', 'Your collage. Drag a photo to move it inside its frame.');
      function paint(can = c, long = 1100, marks = true) {
        const [a, b] = o.shape.split('x').map(Number), W = Math.round(a >= b ? long : long * a / b), H = Math.round(a >= b ? long * b / a : long), g = can.getContext('2d'), gap = Math.min(W, H) * o.gap / 100;
        can.width = W; can.height = H;
        g.fillStyle = o.back; g.fillRect(0, 0, W, H);
        g.imageSmoothingQuality = 'high';
        const now = LAYOUT[o.layout](pics.length).map(([x, y, w, hh]) => [gap / 2 + x * (W - gap) + gap / 2, gap / 2 + y * (H - gap) + gap / 2, w * (W - gap) - gap, hh * (H - gap) - gap]);
        if (marks) boxes = now;
        pics.forEach((p, i) => {
          const [x, y, w, hh] = now[i], k = Math.max(w / p.b.width, hh / p.b.height) * p.zoom, iw = p.b.width * k, ih = p.b.height * k;
          g.save();
          g.beginPath(); g.roundRect(x, y, w, hh, Math.min(w, hh) * o.round / 100); g.clip();
          g.drawImage(p.b, x + (w - iw) * p.x, y + (hh - ih) * p.y, iw, ih);
          g.restore();
          if (marks && i === on) { g.strokeStyle = '#2563eb'; g.lineWidth = 6; g.beginPath(); g.roundRect(x + 3, y + 3, w - 6, hh - 6, Math.min(w, hh) * o.round / 100); g.stroke(); }
        });
      }
      let held = null;
      c.onpointerdown = e => {
        const s = spot(e, c), i = boxes.findIndex(([x, y, w, hh]) => s.x >= x && s.x <= x + w && s.y >= y && s.y <= y + hh), changed = i !== on;
        on = i;
        if (i >= 0) { held = { s, x: pics[i].x, y: pics[i].y }; c.setPointerCapture(e.pointerId); }
        if (changed) one();
        paint();
      };
      c.onpointermove = e => {
        if (!held) return;
        const s = spot(e, c), p = pics[on], [, , w, hh] = boxes[on], k = Math.max(w / p.b.width, hh / p.b.height) * p.zoom, dx = w - p.b.width * k, dy = hh - p.b.height * k;
        if (Math.abs(dx) > 1) p.x = clamp(held.x + (s.x - held.s.x) / dx, 0, 1);
        if (Math.abs(dy) > 1) p.y = clamp(held.y + (s.y - held.s.y) / dy, 0, 1);
        paint();
      };
      c.onpointerup = c.onpointercancel = () => { held = null; };
      const tools1 = h('div', { className: 'row' });
      const one = () => {
        const p = pics[on], move = d => () => { const q = on + d; [pics[on], pics[q]] = [pics[q], pics[on]]; on = q; one(); paint(); };
        tools1.replaceChildren(...!p ? [h('p', { className: 'soft' }, 'Tap a photo to zoom, reorder or remove it.')] : [field('Zoom', range(p.zoom * 100, 100, 400, v => { p.zoom = v / 100; paint(); })), on > 0 && button('Move back', move(-1)), on < pics.length - 1 && button('Move on', move(1)), button('Remove', () => { pics.splice(on, 1)[0].b.close(); on = -1; draw(); })].filter(Boolean));
      };
      async function take(files) {
        msg.say('');
        for (const f of files) {
          if (pics.length >= 12) { msg.say('A collage can hold 12 photos.'); break; }
          try { const b = await createImageBitmap(f, { imageOrientation: 'from-image' }), k = Math.min(1, 2200 / Math.max(b.width, b.height)); pics.push({ b: k < 1 ? await createImageBitmap(b, { resizeWidth: Math.round(b.width * k), resizeHeight: Math.round(b.height * k), resizeQuality: 'high' }) : b, x: .5, y: .5, zoom: 1 }); } catch { msg.say(`${f.name} could not be opened. Try a JPG or PNG.`); }
        }
        draw();
      }
      function draw() {
        if (!pics.length) return work.replaceChildren(drop('Drop your photos here', PICS, true, take, 'Choose photos'), msg);
        const pick = (key, opts) => { const s = select(opts, o[key]); s.onchange = () => { o[key] = s.value; paint(); }; return s; };
        const back = h('input', { type: 'color', value: o.back, oninput: e => { o.back = e.target.value; paint(); } }), more = drop('Add more photos', PICS, true, take, 'Choose photos');
        more.classList.add('thin');
        work.replaceChildren(h('div', { className: 'cols wide' }, stack(c, tools1), stack(
          field('Layout', pick('layout', [['grid', 'Even grid'], ['big', 'One big on top'], ['side', 'One big on the left'], ['rows', 'Rows'], ['columns', 'Side by side']])),
          field('Shape', pick('shape', [['1x1', 'Square'], ['4x5', 'Portrait post, 4:5'], ['9x16', 'Story, 9:16'], ['16x9', 'Wide, 16:9'], ['3x2', 'Photo print, 6 × 4'], ['210x297', 'A4 page']])),
          field('Gap', range(o.gap, 0, 10, v => { o.gap = v; paint(); }, .5)), field('Rounded corners', range(o.round, 0, 50, v => { o.round = v; paint(); })), field('Background', back),
          row(saver('Save collage', async () => { const big = newCanvas(1, 1); paint(big, 2400, false); return ['collage.jpg', await toBlob(big, 'image/jpeg', .92)]; })), more, msg)));
        one(); paint();
      }
      root.append(work);
      draw();
    }
  };

  /* ---------- blur part of a photo ---------- */

  tools['blur-photo'] = {
    cat: 'photo', mode: 'panel', takes: 'image', icon: 'M4 5h16v14H4zM8 9h3v3H8zM13 9h3v3h-3zM8 14h3v2H8zM13 14h3v2h-3z', words: 'hide face number plate aadhaar pan pixelate mosaic censor cover privacy redact',
    tab: 'Blur part', name: 'Blur part of a photo', blurb: 'Hide a face, an Aadhaar number or a number plate.',
    steps: ['Add a photo.', 'Draw a box over each part you want to hide.', 'Save the new photo.'],
    tip: 'For numbers and passwords choose "Solid cover", because blurred digits can sometimes be worked out. The saved photo is a new picture without the hidden part and without its location data.',
    panel(root) {
      const msg = alertBox(), work = stack(), c = h('canvas', { className: 'plate' }), o = { how: 'solid', shape: 'box', power: 5 };
      let pic, name, png, marks = [], now = null, soft, squares;
      c.setAttribute('aria-label', 'Your photo. Draw over the parts to hide.');
      const shrunk = (k, smooth) => { const s = newCanvas(Math.max(2, pic.width / k), Math.max(2, pic.height / k)), g = s.getContext('2d'), b = newCanvas(pic.width, pic.height), q = b.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(pic, 0, 0, s.width, s.height); q.imageSmoothingEnabled = smooth; q.imageSmoothingQuality = 'high'; q.drawImage(s, 0, 0, b.width, b.height); return b; };
      const strength = () => { const k = Math.max(pic.width, pic.height) / 100 * (.6 + o.power * .5); squares = shrunk(k, false); soft = shrunk(k * 1.3, true); paint(); };
      function paint() {
        const g = c.getContext('2d');
        g.drawImage(pic, 0, 0);
        for (const m of now ? [...marks, now] : marks) {
          const x = Math.min(m.x, m.X), y = Math.min(m.y, m.Y), w = Math.abs(m.X - m.x), hh = Math.abs(m.Y - m.y);
          g.save();
          g.beginPath();
          if (m.shape === 'oval') g.ellipse(x + w / 2, y + hh / 2, w / 2, hh / 2, 0, 0, 7); else g.rect(x, y, w, hh);
          if (m.how === 'solid') { g.fillStyle = '#111'; g.fill(); } else { g.clip(); g.drawImage(m.how === 'blur' ? soft : squares, 0, 0); }
          g.restore();
        }
      }
      c.onpointerdown = e => { const s = spot(e, c); now = { x: s.x, y: s.y, X: s.x, Y: s.y, how: o.how, shape: o.shape }; c.setPointerCapture(e.pointerId); };
      c.onpointermove = e => { if (!now) return; const s = spot(e, c); now.X = s.x; now.Y = s.y; paint(); };
      c.onpointerup = () => { if (now && Math.abs(now.X - now.x) > 4 && Math.abs(now.Y - now.y) > 4) marks.push(now); now = null; paint(); };
      c.onpointercancel = () => { now = null; paint(); };
      async function take([f]) {
        try { pic = await J.scan.load(f, 4000); } catch { return msg.say('This photo could not be opened. Try a JPG or PNG.'); }
        msg.say(''); name = base(f); png = f.type === 'image/png'; marks = [];
        c.width = pic.width; c.height = pic.height;
        const pick = (key, opts) => { const s = select(opts, o[key]); s.onchange = () => { o[key] = s.value; }; return s; };
        work.replaceChildren(h('div', { className: 'cols wide' }, stack(c), stack(
          field('Hide with', pick('how', [['solid', 'Solid cover, safest'], ['squares', 'Small squares'], ['blur', 'Blur']])), field('Draw', pick('shape', [['box', 'Boxes'], ['oval', 'Ovals, good for faces']])),
          field('Blur strength', range(o.power, 1, 10, v => { o.power = v; strength(); })),
          row(button('Undo', () => { marks.pop(); paint(); }), button('Clear all', () => { marks = []; paint(); })),
          row(saver('Save photo', async () => { if (!marks.length) throw new Error('Draw over a part first'); return [`${name}-hidden.${png ? 'png' : 'jpg'}`, await toBlob(c, png ? 'image/png' : 'image/jpeg', .92)]; }), button('Another photo', start)), msg)));
        strength();
      }
      function start() { work.replaceChildren(drop('Drop a photo here', PICS, false, take), msg); }
      root.append(work);
      start();
    }
  };
}
