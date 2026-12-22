/* Photo tools. "files" tools take many photos at once. "edit" tools show one photo on a board:
   frame() is the size of the finished picture, draw() paints it, over() adds guides, drag() moves things. */
{
  const { base, kb, plural, clamp, zipOr, newCanvas, toBlob, cap, tools } = J;
  const IMG = 'image/jpeg,image/png,image/webp';
  const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  const common = { cat: 'photo', takes: 'image', accept: IMG };

  const open = file => createImageBitmap(file, { imageOrientation: 'from-image' });
  function paint(bmp, w, h, white) {
    const c = newCanvas(w, h), g = c.getContext('2d');
    if (white) { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); }
    g.imageSmoothingQuality = 'high';
    g.drawImage(bmp, 0, 0, c.width, c.height);
    return c;
  }
  // Keep PNG as PNG so see-through areas survive. Everything else becomes JPG.
  const kindFor = file => file.type === 'image/png' ? 'image/png' : 'image/jpeg';
  async function finish(c, file, tag, limit) {
    const type = limit ? 'image/jpeg' : kindFor(file);
    const blob = limit ? (await underLimit(c, limit, false)).blob : await toBlob(c, type);
    return { name: `${base(file)}-${tag}.${EXT[type]}`, blob, note: `${c.width} × ${c.height} pixels.` };
  }

  // Finds the best quality that fits under a size. May also shrink the picture when allowed.
  async function underLimit(c, bytes, shrink) {
    let cur = c, best = null;
    for (let round = 0; round < 12; round++) {
      let lo = .05, hi = .95, hit = null;
      for (let i = 0; i < 7; i++) {
        const q = (lo + hi) / 2, b = await toBlob(cur, 'image/jpeg', q);
        if (!best || b.size < best.blob.size) best = { blob: b, c: cur };
        if (b.size <= bytes) { hit = { blob: b, c: cur, q }; lo = q; } else hi = q;
      }
      if (hit && (hit.q > .4 || !shrink || cur.width < 200)) return { ...hit, ok: true };
      if (!shrink || cur.width < 60) return hit ? { ...hit, ok: true } : { ...best, ok: false };
      cur = paint(cur, cur.width * .82, cur.height * .82);
    }
    return { ...best, ok: best.blob.size <= bytes };
  }
  // Writes the print resolution into a JPG, so it prints at the right size.
  async function withDpi(blob, dpi) {
    const b = new Uint8Array(await blob.arrayBuffer());
    if (b[2] === 0xFF && b[3] === 0xE0) { b[13] = 1; b[14] = b[16] = dpi >> 8; b[15] = b[17] = dpi & 255; }
    return new Blob([b], { type: 'image/jpeg' });
  }
  async function each(s, tick, fn) {
    const out = [];
    for (let i = 0; i < s.items.length; i++) {
      tick(i / s.items.length);
      const bmp = await open(s.items[i].file);
      try { out.push(await fn(bmp, s.items[i].file)); } finally { bmp.close(); }
    }
    return out;
  }

  tools['photo-compress'] = {
    ...common, mode: 'files', many: true, icon: 'M12 3v6M9 6l3 3 3-3M12 21v-6M9 18l3-3 3 3M4 12h16', words: 'exact kb size reduce smaller shrink signature form under limit image jpg target',
    tab: 'Compress', name: 'Compress photo to KB', blurb: 'Get a photo or signature under the KB limit a form asks for.', go: 'Compress',
    steps: ['Add one or more photos.', 'Type the limit in KB, or pick a level.', 'Press Compress, check the new size and save.'],
    tip: 'For exam and job forms, choose "Under a size limit" and type the number the form gives, such as 50. If the form also asks for a width and height, use Resize photo, which can do both at once.',
    fields: [
      { id: 'level', type: 'radio', label: 'How small?', def: 'target', opts: [['target', 'Under a size limit', 'For online forms'], ['light', 'A little smaller', 'Looks the same'], ['strong', 'Much smaller', 'Good for WhatsApp and email']] },
      { id: 'kb', type: 'number', label: 'Limit in KB', def: 50, min: 3, max: 20000, when: o => o.level === 'target' }
    ],
    async run(s, o, tick) {
      let missed = 0, last = '';
      const files = await each(s, tick, async (bmp, file) => {
        const [w, h] = cap(bmp.width, bmp.height);
        let blob;
        if (o.level === 'target') {
          const goal = o.kb * 1000; // forms may count 1 KB as 1000 or 1024 bytes; 1000 passes both
          if (file.type === 'image/jpeg' && file.size <= goal) { last = `Already ${kb(file.size)}, under the limit.`; return { name: file.name, blob: file }; }
          const r = await underLimit(paint(bmp, w, h, true), goal, true);
          if (!r.ok) missed++;
          blob = r.blob;
          last = `${kb(file.size)} is now ${kb(blob.size)}, ${r.c.width} × ${r.c.height} pixels.`;
        } else {
          const f = Math.min(1, (o.level === 'light' ? 3000 : 1400) / Math.max(w, h));
          blob = await toBlob(paint(bmp, w * f, h * f, true), 'image/jpeg', o.level === 'light' ? .8 : .6);
          if (blob.size >= file.size) { last = `This photo is already small at ${kb(file.size)}.`; return { name: file.name, blob: file }; }
          last = `${kb(file.size)} is now ${kb(blob.size)}.`;
        }
        return { name: `${base(file)}-small.jpg`, blob };
      });
      const r = await zipOr(files, 'photos-small');
      return { ...r, plain: true, note: (files.length === 1 ? last : `${plural(files.length, 'photo')}, ${kb(files.reduce((n, f) => n + f.blob.size, 0))} in total.`) + (missed ? ` ${plural(missed, 'photo')} could not get under the limit.` : '') };
    }
  };

  const UNIT = { px: 1, cm: 300 / 2.54, mm: 300 / 25.4, in: 300 };
  tools['photo-resize'] = {
    ...common, mode: 'files', many: true, icon: 'M4 9V4h5M20 15v5h-5M4 4l7 7M20 20l-7-7', words: 'dimension width height pixel cm mm inch size scale signature form dpi',
    tab: 'Resize', name: 'Resize photo', blurb: 'Set the width and height in pixels, cm, mm or inches.', go: 'Resize',
    steps: ['Add one or more photos.', 'Type the width and height. Leave one empty to keep the shape.', 'Press Resize and save.'],
    tip: 'Sizes in cm, mm and inches use 300 dots per inch, the usual print quality. "Fill and trim" gives the exact size without stretching faces.',
    fields: [
      { id: 'unit', type: 'select', label: 'Measure in', def: 'px', opts: [['px', 'Pixels'], ['cm', 'Centimetres'], ['mm', 'Millimetres'], ['in', 'Inches'], ['pc', 'Percent']] },
      { id: 'w', type: 'number', label: 'Width', def: '', min: .1, max: 12000, step: 'any', opt: true, when: o => o.unit !== 'pc' },
      { id: 'h', type: 'number', label: 'Height', def: '', min: .1, max: 12000, step: 'any', opt: true, when: o => o.unit !== 'pc' },
      { id: 'pc', type: 'number', label: 'Percent of the original', def: 50, min: 1, max: 400, when: o => o.unit === 'pc' },
      { id: 'fit', type: 'select', label: 'If the shape differs', def: 'cover', opts: [['cover', 'Fill and trim the edges'], ['contain', 'Fit inside, white edges'], ['stretch', 'Stretch']], when: o => o.unit !== 'pc' && o.w && o.h },
      { id: 'kb', type: 'number', label: 'Keep under KB (optional)', def: '', min: 3, max: 20000, opt: true }
    ],
    async run(s, o, tick) {
      if (o.unit !== 'pc' && !+o.w && !+o.h) throw new Error('Type a width, a height or both.');
      let last = '', missed = 0;
      const files = await each(s, tick, async (bmp, file) => {
        const u = UNIT[o.unit];
        let W = o.unit === 'pc' ? bmp.width * o.pc / 100 : o.w * u, H = o.unit === 'pc' ? bmp.height * o.pc / 100 : o.h * u;
        W ||= H * bmp.width / bmp.height;
        H ||= W * bmp.height / bmp.width;
        W = Math.round(W); H = Math.round(H);
        if (W * H > 40e6) throw new Error('That size is too large. Try fewer than 6000 pixels on each side.');
        const type = +o.kb ? 'image/jpeg' : kindFor(file), c = newCanvas(W, H), g = c.getContext('2d');
        if (type === 'image/jpeg' || o.fit === 'contain') { g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); }
        g.imageSmoothingQuality = 'high';
        const k = Math[o.fit === 'contain' ? 'min' : 'max'](W / bmp.width, H / bmp.height), w = o.fit === 'stretch' ? W : bmp.width * k, h = o.fit === 'stretch' ? H : bmp.height * k;
        g.drawImage(bmp, (W - w) / 2, (H - h) / 2, w, h);
        let blob;
        if (+o.kb) { const r = await underLimit(c, o.kb * 1000, false); if (!r.ok) missed++; blob = r.blob; } else blob = await toBlob(c, type);
        if (type === 'image/jpeg' && u !== 1 && u) blob = await withDpi(blob, 300);
        last = `${c.width} × ${c.height} pixels, ${kb(blob.size)}.`;
        return { name: `${base(file)}-${c.width}x${c.height}.${EXT[type]}`, blob };
      });
      return { ...await zipOr(files, 'photos-resized'), plain: true, note: (files.length === 1 ? last : `${plural(files.length, 'photo')} resized.`) + (missed ? ' That is still over your KB limit at this size.' : '') };
    }
  };

  const RATIO = { free: 0, '1:1': 1, '4:3': 4 / 3, '3:4': 3 / 4, '16:9': 16 / 9, '9:16': 9 / 16, '35:45': 35 / 45 };
  tools['photo-crop'] = {
    ...common, mode: 'edit', icon: 'M7 3v14h14M3 7h14v14', words: 'cut trim square dp instagram story',
    tab: 'Crop', name: 'Crop photo', blurb: 'Cut out the part you want, freely or to a set shape.', go: 'Crop photo',
    steps: ['Add one photo.', 'Drag a corner to resize the box, or drag inside it to move it.', 'Press Crop photo and save.'],
    tip: 'Use Square for a profile picture, 9:16 for a story or status, and 16:9 for a video thumbnail.',
    fields: [{ id: 'ratio', type: 'select', label: 'Shape', def: 'free', opts: [['free', 'Any shape'], ['1:1', 'Square'], ['4:3', '4:3, wide'], ['3:4', '3:4, tall'], ['16:9', '16:9, thumbnail'], ['9:16', '9:16, story'], ['35:45', '35 × 45 mm photo']] }],
    open(s, tick, o) { this.changed(s, o); },
    changed(s, o) {
      const r = RATIO[o.ratio], W = s.bmp.width, H = s.bmp.height;
      let w = W * .8, h = H * .8;
      if (r) { h = Math.min(h, w / r); w = h * r; }
      s.box = { x: (W - w) / 2, y: (H - h) / 2, w, h };
    },
    frame: s => [s.bmp.width, s.bmp.height],
    draw: (g, s) => g.drawImage(s.bmp, 0, 0),
    info: s => `${Math.round(s.box.w)} × ${Math.round(s.box.h)} pixels`,
    over(g, s, o, k) {
      const { x, y, w, h } = s.box, W = s.bmp.width, H = s.bmp.height, r = 11 / k;
      g.fillStyle = '#000a';
      g.beginPath(); g.rect(0, 0, W, H); g.rect(x, y, w, h); g.fill('evenodd');
      g.lineWidth = 2 / k; g.strokeStyle = '#8fdcc0'; g.strokeRect(x, y, w, h);
      g.lineWidth = 1 / k; g.strokeStyle = '#fff6';
      g.beginPath();
      for (const t of [1 / 3, 2 / 3]) { g.moveTo(x + w * t, y); g.lineTo(x + w * t, y + h); g.moveTo(x, y + h * t); g.lineTo(x + w, y + h * t); }
      g.stroke();
      g.fillStyle = '#8fdcc0';
      for (const [cx, cy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) { g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); }
    },
    drag(s, o, p, from, k) {
      const b = s.box, W = s.bmp.width, H = s.bmp.height;
      if (!from) {
        const near = 40 / k, cs = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([i, j]) => ({ i, j, d: Math.hypot(b.x + i * b.w - p.x, b.y + j * b.h - p.y) })).sort((a, c) => a.d - c.d)[0];
        s.grab = cs.d < near ? { ax: b.x + (1 - cs.i) * b.w, ay: b.y + (1 - cs.j) * b.h, sx: cs.i ? 1 : -1, sy: cs.j ? 1 : -1 } : { move: { ...b } };
        return;
      }
      const c = s.grab;
      if (c.move) {
        b.x = clamp(c.move.x + p.x - from.x, 0, W - b.w);
        b.y = clamp(c.move.y + p.y - from.y, 0, H - b.h);
        return;
      }
      const maxW = c.sx > 0 ? W - c.ax : c.ax, maxH = c.sy > 0 ? H - c.ay : c.ay, r = RATIO[o.ratio];
      let w = clamp((p.x - c.ax) * c.sx, 16, maxW), h = clamp((p.y - c.ay) * c.sy, 16, maxH);
      if (r) { w = Math.min(Math.max(w, h * r), maxW, maxH * r); h = w / r; }
      Object.assign(b, { w, h, x: c.sx > 0 ? c.ax : c.ax - w, y: c.sy > 0 ? c.ay : c.ay - h });
    },
    nudge(s, o, dx, dy) { const b = s.box, W = s.bmp.width, H = s.bmp.height; b.x = clamp(b.x + dx * W / 100, 0, W - b.w); b.y = clamp(b.y + dy * H / 100, 0, H - b.h); },
    async run(s) {
      const b = s.box, [w, h] = cap(b.w, b.h), c = newCanvas(w, h), g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(s.bmp, Math.round(b.x), Math.round(b.y), Math.round(b.w), Math.round(b.h), 0, 0, w, h);
      return finish(c, s.file, 'cropped');
    }
  };

  tools['photo-convert'] = {
    ...common, mode: 'files', many: true, icon: 'M4 8h13M14 5l3 3-3 3M20 16H7M10 13l-3 3 3 3', words: 'jpg jpeg png webp format change',
    tab: 'Convert', name: 'Convert photo', blurb: 'Change between JPG, PNG and WebP.', go: 'Convert',
    steps: ['Add one or more photos.', 'Choose the new format.', 'Press Convert and save. Several photos come as one ZIP.'],
    tip: 'JPG suits photos and forms. PNG suits logos and pictures with a see-through background. WebP is the smallest for websites.',
    fields: [
      { id: 'type', type: 'radio', label: 'Change to', def: 'image/jpeg', opts: [['image/jpeg', 'JPG', 'Works everywhere'], ['image/png', 'PNG', 'Keeps see-through areas'], ['image/webp', 'WebP', 'Small files for websites']] },
      { id: 'q', type: 'range', label: 'Quality', def: 90, min: 30, max: 100, when: o => o.type !== 'image/png' }
    ],
    async run(s, o, tick) {
      const files = await each(s, tick, async (bmp, file) => ({ name: `${base(file)}.${EXT[o.type]}`, blob: await toBlob(paint(bmp, ...cap(bmp.width, bmp.height), o.type === 'image/jpeg'), o.type, o.q / 100) }));
      return zipOr(files, 'photos-converted');
    }
  };

  const LOOKS = { none: {}, vivid: { s: 40, c: 12 }, warm: { t: 30, b: 4 }, cool: { t: -30 }, bw: { s: -100, c: 10 }, old: { s: -45, t: 38, c: -12, b: 6 }, punch: { c: 38, s: -15 }, scan: { s: -100, c: 70, b: 28 } };
  function tone(g, w, h, o) {
    const p = LOOKS[o.look], b = +o.b + (p.b || 0), c = clamp(+o.c + (p.c || 0), -95, 95), sat = 1 + clamp(+o.s + (p.s || 0), -100, 100) / 100, t = (+o.t + (p.t || 0)) * .6;
    if (!b && !c && sat === 1 && !t) return;
    const k = c > 0 ? 1 + c / 40 : 1 + c / 110, map = new Float32Array(256).map((_, v) => (v - 128) * k + 128 + b * 1.1);
    const px = g.getImageData(0, 0, w, h), d = px.data;
    for (let i = 0; i < d.length; i += 4) {
      const R = map[d[i]] + t, G = map[d[i + 1]] + t * .15, B = map[d[i + 2]] - t, l = .299 * R + .587 * G + .114 * B;
      d[i] = l + (R - l) * sat; d[i + 1] = l + (G - l) * sat; d[i + 2] = l + (B - l) * sat;
    }
    g.putImageData(px, 0, 0);
  }
  const slide = (id, label) => ({ id, type: 'range', label, def: 0, min: -100, max: 100 });
  tools['photo-filters'] = {
    ...common, mode: 'edit', icon: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4', words: 'edit adjust brightness contrast black white rotate flip mirror colour filter effect',
    tab: 'Filters', name: 'Filters and light', blurb: 'Brighten, add contrast, rotate, or use a ready-made look.', go: 'Make photo',
    steps: ['Add one photo.', 'Pick a look, then move the sliders until it feels right.', 'Press Make photo and save.'],
    tip: '"Clean document" turns a photo of a page into crisp black and white, which is easier to read and print.',
    fields: [
      { id: 'look', type: 'select', label: 'Look', def: 'none', opts: [['none', 'Original'], ['vivid', 'Vivid'], ['warm', 'Warm'], ['cool', 'Cool'], ['bw', 'Black and white'], ['old', 'Old film'], ['punch', 'High contrast'], ['scan', 'Clean document']] },
      slide('b', 'Brightness'), slide('c', 'Contrast'), slide('s', 'Colour strength'), slide('t', 'Warmth'),
      { id: 'rot', type: 'select', label: 'Turn', def: '0', opts: [['0', 'No turn'], ['90', 'Right'], ['180', 'Upside down'], ['270', 'Left']] },
      { id: 'flip', type: 'check', label: 'Mirror left to right', def: false }
    ],
    frame: (s, o) => { const [w, h] = cap(s.bmp.width, s.bmp.height); return o.rot % 180 ? [h, w] : [w, h]; },
    draw(g, s, o) {
      const [w, h] = cap(s.bmp.width, s.bmp.height), [W, H] = this.frame(s, o);
      g.translate(W / 2, H / 2);
      g.rotate(o.rot * Math.PI / 180);
      if (o.flip) o.rot % 180 ? g.scale(1, -1) : g.scale(-1, 1);
      g.drawImage(s.bmp, -w / 2, -h / 2, w, h);
    },
    after: (g, w, h, s, o) => tone(g, w, h, o),
    async run(s, o, tick, full) { return finish(full(), s.file, 'edited'); }
  };

  const FACE = { sans: 'Figtree, system-ui, sans-serif', serif: 'Georgia, serif', heavy: 'Impact, "Arial Narrow Bold", sans-serif' };
  tools['photo-text'] = {
    ...common, mode: 'edit', again: true, icon: 'M5 7V4h14v3M12 4v16M9 20h6', words: 'caption name write quote meme label date',
    tab: 'Add text', name: 'Add text to photo', blurb: 'Write a name, date or caption anywhere on a photo.', go: 'Add text',
    steps: ['Add one photo.', 'Type your text, then drag it into place on the photo.', 'Press Add text and save. To add more text, choose Add text again.'],
    tip: 'Some exam forms ask for your name and the photo date at the bottom. Choose "On a white strip" for that.',
    fields: [
      { id: 'text', type: 'textarea', label: 'Text', def: 'Your text' },
      { id: 'size', type: 'range', label: 'Size', def: 30, min: 5, max: 100 },
      { id: 'color', type: 'color', label: 'Colour', def: '#ffffff' },
      { id: 'style', type: 'select', label: 'Style', def: 'outline', opts: [['outline', 'With a dark outline'], ['plain', 'Plain'], ['box', 'On a dark box'], ['strip', 'On a white strip']] },
      { id: 'font', type: 'select', label: 'Letters', def: 'sans', opts: [['sans', 'Clean'], ['serif', 'Classic'], ['heavy', 'Heavy']] }
    ],
    open(s) { s.at = { x: .5, y: .85 }; },
    frame: s => cap(s.bmp.width, s.bmp.height),
    draw(g, s, o) {
      const [W, H] = this.frame(s), px = Math.min(W, H) * (.02 + o.size / 420), lines = o.text.split('\n'), lh = px * 1.25;
      g.drawImage(s.bmp, 0, 0, W, H);
      if (!o.text.trim()) return;
      g.font = `700 ${px}px ${FACE[o.font]}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const w = Math.max(...lines.map(l => g.measureText(l).width)), x = s.at.x * W, y = s.at.y * H, top = y - lh * lines.length / 2;
      if (o.style === 'box') { g.fillStyle = '#000b'; g.fillRect(x - w / 2 - px * .5, top - px * .25, w + px, lh * lines.length + px * .5); }
      if (o.style === 'strip') { g.fillStyle = '#fff'; g.fillRect(0, top - px * .25, W, lh * lines.length + px * .5); }
      lines.forEach((l, i) => {
        const ly = top + lh * (i + .5);
        if (o.style === 'outline') { g.lineWidth = px * .16; g.lineJoin = 'round'; g.strokeStyle = '#000c'; g.strokeText(l, x, ly); }
        g.fillStyle = o.style === 'strip' ? '#111' : o.color;
        g.fillText(l, x, ly);
      });
    },
    drag(s, o, p, from) {
      if (!from) { s.grab = { ...s.at }; return; }
      const [W, H] = this.frame(s);
      s.at = { x: clamp(s.grab.x + (p.x - from.x) / W, 0, 1), y: clamp(s.grab.y + (p.y - from.y) / H, 0, 1) };
    },
    nudge(s, o, dx, dy) { s.at = { x: clamp(s.at.x + dx / 100, 0, 1), y: clamp(s.at.y + dy / 100, 0, 1) }; },
    async run(s, o, tick, full) {
      if (!o.text.trim()) throw new Error('Type the text first.');
      return finish(full(), s.file, 'text');
    }
  };

  const MM = 300 / 25.4;
  const SHEET = { '4x6': [152.4, 101.6], a4: [210, 297] };
  const passSize = o => o.size === 'own' ? [+o.w || 35, +o.h || 45] : o.size.split('x').map(Number);
  tools['passport-photo'] = {
    ...common, mode: 'edit', icon: 'M5 3h14v18H5zM12 7a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5M8 17a4 4 0 0 1 8 0'.replaceAll('.500', '.5'), words: 'visa id card form photo sheet print stamp size aadhaar pan',
    tab: 'Passport photo', name: 'Passport photo maker', blurb: 'Make an ID photo to size, alone or as a sheet to print.', go: 'Make photo',
    steps: ['Add a photo facing the camera, in even light.', 'Choose the size, then zoom and drag until your face fits the guide.', 'Pick one photo for online forms, or a sheet for a print shop.'],
    tip: 'Rules differ by form and country, so check the size, background and face height yours asks for. For a plain background, run the photo through Remove background first.',
    fields: [
      { id: 'size', type: 'select', label: 'Photo size', def: '35x45', opts: [['35x45', '35 × 45 mm'], ['51x51', '51 × 51 mm (2 × 2 inches)'], ['25x35', '25 × 35 mm'], ['20x25', '20 × 25 mm, stamp size'], ['own', 'My own size']] },
      { id: 'w', type: 'number', label: 'Width in mm', def: 35, min: 10, max: 100, when: o => o.size === 'own' },
      { id: 'h', type: 'number', label: 'Height in mm', def: 45, min: 10, max: 150, when: o => o.size === 'own' },
      { id: 'zoom', type: 'range', label: 'Zoom', def: 0, min: 0, max: 100 },
      { id: 'sheet', type: 'select', label: 'Make', def: 'one', opts: [['one', 'One photo'], ['4x6', 'A 4 × 6 inch sheet'], ['a4', 'An A4 sheet']] },
      { id: 'kb', type: 'number', label: 'Keep under KB (optional)', def: '', min: 5, max: 5000, opt: true, when: o => o.sheet === 'one' }
    ],
    open(s) { s.at = { x: .5, y: .42 }; },
    frame: (s, o) => passSize(o).map(v => Math.round(v * MM)),
    place(s, o) {
      const [W, H] = this.frame(s, o), k = Math.max(W / s.bmp.width, H / s.bmp.height) * (1 + o.zoom / 33), w = s.bmp.width * k, h = s.bmp.height * k;
      return { x: clamp(W / 2 - s.at.x * w, W - w, 0), y: clamp(H * .45 - s.at.y * h, H - h, 0), w, h };
    },
    draw(g, s, o) {
      const p = this.place(s, o), [W, H] = this.frame(s, o);
      g.fillStyle = '#fff';
      g.fillRect(0, 0, W, H);
      g.imageSmoothingQuality = 'high';
      g.drawImage(s.bmp, p.x, p.y, p.w, p.h);
    },
    over(g, s, o, k) {
      const [W, H] = this.frame(s, o);
      g.setLineDash([8 / k, 6 / k]);
      g.lineWidth = 2 / k;
      for (const c of ['#0008', '#8fdcc0']) { g.strokeStyle = c; g.beginPath(); g.ellipse(W / 2, H * .45, Math.min(W * .3, H * .27), H * .35, 0, 0, 7); g.stroke(); g.lineDashOffset = 7 / k; }
    },
    info: (s, o) => `${passSize(o).join(' × ')} mm at print quality. Fit your face inside the guide.`,
    drag(s, o, p, from) {
      const q = this.place(s, o), [W, H] = this.frame(s, o);
      if (!from) { s.grab = { x: (W / 2 - q.x) / q.w, y: (H * .45 - q.y) / q.h }; return; }
      s.at = { x: s.grab.x - (p.x - from.x) / q.w, y: s.grab.y - (p.y - from.y) / q.h };
      const r = this.place(s, o);
      s.at = { x: (W / 2 - r.x) / r.w, y: (H * .45 - r.y) / r.h };
    },
    nudge(s, o, dx, dy) { s.at = { x: s.at.x - dx / 100, y: s.at.y - dy / 100 }; },
    async run(s, o, tick, full) {
      const one = full(), [w, h] = [one.width, one.height];
      if (o.sheet === 'one') {
        const r = +o.kb ? await underLimit(one, o.kb * 1000, false) : { blob: await toBlob(one, 'image/jpeg', .95), ok: true };
        return { name: `${base(s.file)}-passport.jpg`, blob: await withDpi(r.blob, 300), note: `${passSize(o).join(' × ')} mm, ${w} × ${h} pixels.${r.ok ? '' : ' It could not get under your KB limit.'}` };
      }
      let [W, H] = SHEET[o.sheet].map(v => Math.round(v * MM));
      const gap = 24, edge = 36, fit = (a, b) => [Math.floor((a - 2 * edge + gap) / (w + gap)), Math.floor((b - 2 * edge + gap) / (h + gap))];
      if (fit(H, W).reduce((a, b) => a * b) > fit(W, H).reduce((a, b) => a * b)) [W, H] = [H, W];
      const [nx, ny] = fit(W, H);
      if (nx < 1 || ny < 1) throw new Error('That photo size does not fit on this sheet.');
      const c = newCanvas(W, H), g = c.getContext('2d'), x0 = (W - nx * w - (nx - 1) * gap) / 2, y0 = (H - ny * h - (ny - 1) * gap) / 2;
      g.fillStyle = '#fff';
      g.fillRect(0, 0, W, H);
      g.strokeStyle = '#999';
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = Math.round(x0 + i * (w + gap)), y = Math.round(y0 + j * (h + gap)); g.drawImage(one, x, y); g.strokeRect(x - .5, y - .5, w + 1, h + 1); }
      return { name: `${base(s.file)}-passport-sheet.jpg`, blob: await withDpi(await toBlob(c, 'image/jpeg', .95), 300), note: `${plural(nx * ny, 'photo')} on one sheet. Print at 100% size, not "fit to page".` };
    }
  };

  /* ---------- remove background ---------- */
  let session = null;
  async function cutout(bmp, tick, say) {
    if (!session) {
      say('Getting the background remover ready. This is a 17 MB download, only needed once.');
      tick(.1);
      await J.need('cutout');
      tick(.3);
      const model = Uint8Array.from(atob(J.model), c => c.charCodeAt(0));
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.wasmPaths = new URL('js/vendor/', document.baseURI).href;
      session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
      J.model = '';
    }
    say('Finding the subject…');
    tick(.6);
    await new Promise(r => setTimeout(r, 40));
    const n = 320, px = paint(bmp, n, n, true).getContext('2d').getImageData(0, 0, n, n).data, x = new Float32Array(3 * n * n);
    let top = 1;
    for (let i = 0; i < px.length; i++) if (i % 4 < 3 && px[i] > top) top = px[i];
    const mean = [.485, .456, .406], sd = [.229, .224, .225];
    for (let i = 0; i < n * n; i++) for (let c = 0; c < 3; c++) x[c * n * n + i] = (px[i * 4 + c] / top - mean[c]) / sd[c];
    const out = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, n, n]) });
    const d = out[session.outputNames[0]].data;
    let lo = Infinity, hi = -Infinity;
    for (const v of d) { if (v < lo) lo = v; if (v > hi) hi = v; }
    const mask = newCanvas(n, n), g = mask.getContext('2d'), im = g.createImageData(n, n);
    for (let i = 0; i < n * n; i++) im.data[i * 4 + 3] = clamp(((d[i] - lo) / (hi - lo || 1) - .12) / .7, 0, 1) * 255;
    g.putImageData(im, 0, 0);
    return mask;
  }
  tools['remove-background'] = {
    ...common, mode: 'edit', icon: 'M12 4a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7M5 20a7 7 0 0 1 14 0M3 3h2M3 8h1M19 3h2M20 8h1M3 13h1M20 13h1'.replaceAll('.500', '.5'), words: 'bg transparent white cut out erase plain product signature',
    tab: 'Remove background', name: 'Remove background', blurb: 'Cut out a person or object, and put it on a plain colour.', go: 'Remove background',
    steps: ['Add a photo with one clear subject.', 'Choose what goes behind it.', 'Press Remove background, check the edges and save.'],
    tip: 'It works best when the subject stands out from what is behind it. Fine hair and busy backgrounds may leave rough edges. The photo stays on your device.',
    fields: [
      { id: 'back', type: 'radio', label: 'New background', def: 'none', opts: [['none', 'See-through', 'Saved as PNG'], ['#ffffff', 'White', 'For ID photos'], ['#cfe3f7', 'Light blue', 'For ID photos'], ['own', 'My own colour']] },
      { id: 'color', type: 'color', label: 'Colour', def: '#8fdcc0', when: o => o.back === 'own' }
    ],
    frame: s => cap(s.bmp.width, s.bmp.height),
    draw(g, s) { g.drawImage(s.bmp, 0, 0, ...this.frame(s)); },
    async run(s, o, tick, full, say) {
      s.mask ||= await cutout(s.bmp, tick, say);
      const [w, h] = this.frame(s), c = newCanvas(w, h), g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(s.mask, 0, 0, w, h);
      g.globalCompositeOperation = 'source-in';
      g.drawImage(s.bmp, 0, 0, w, h);
      if (o.back === 'none') return { name: `${base(s.file)}-cutout.png`, blob: await toBlob(c, 'image/png'), note: 'Check the edges before you use it.' };
      g.globalCompositeOperation = 'destination-over';
      g.fillStyle = o.back === 'own' ? o.color : o.back;
      g.fillRect(0, 0, w, h);
      return { name: `${base(s.file)}-background.jpg`, blob: await toBlob(c, 'image/jpeg', .94), note: 'Check the edges before you use it.' };
    }
  };

  // A drawn person outdoors, so every photo tool has something to try.
  J.photo = { common, open, paint, each, underLimit, withDpi };
  J.samplePhoto = async () => {
    const c = newCanvas(1200, 1500), g = c.getContext('2d'), oval = (x, y, a, b, f) => { g.fillStyle = f; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.fill(); };
    const sky = g.createLinearGradient(0, 0, 0, 1500);
    sky.addColorStop(0, '#7fb7dd'); sky.addColorStop(1, '#f3dcb8');
    g.fillStyle = sky; g.fillRect(0, 0, 1200, 1500);
    oval(220, 1420, 620, 330, '#7fa877'); oval(1050, 1480, 640, 380, '#5f8f68');
    oval(600, 1500, 400, 420, '#274b63');
    g.fillStyle = '#b9794f'; g.fillRect(515, 930, 170, 220);
    oval(600, 640, 268, 300, '#2a1d18'); oval(600, 730, 225, 285, '#cf8f63');
    oval(600, 490, 235, 120, '#2a1d18');
    for (const x of [515, 685]) { oval(x, 710, 34, 20, '#fff'); oval(x, 710, 16, 17, '#2a1d18'); g.fillStyle = '#2a1d18'; g.fillRect(x - 42, 655, 84, 13); }
    g.strokeStyle = '#9d5f3d'; g.lineWidth = 9; g.lineCap = 'round';
    g.beginPath(); g.moveTo(600, 730); g.lineTo(585, 810); g.lineTo(612, 812); g.stroke();
    g.strokeStyle = '#8c3f3a'; g.lineWidth = 13; g.beginPath(); g.arc(600, 830, 78, .5, 2.64); g.stroke();
    return new File([await toBlob(c)], 'Sample photo.jpg', { type: 'image/jpeg' });
  };
}
