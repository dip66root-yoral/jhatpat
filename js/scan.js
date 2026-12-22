/* Paper photos: finding the page, straightening it and cleaning the background. Also the "Scan to PDF" tool. */
{
  const { h, newCanvas, toBlob, tools, need, pdfBlob, ui, plural } = J;
  const { field, select, button, stack, row, saver, drop, alertBox, spot } = ui;

  // Finds a bright page on a darker table. Gives four corners (0 to 1), or the whole picture when unsure.
  function corners(c) {
    const all = [[0, 0], [1, 0], [1, 1], [0, 1]], k = 160 / Math.max(c.width, c.height), w = Math.round(c.width * k), H = Math.round(c.height * k);
    const s = newCanvas(w, H), g = s.getContext('2d', { willReadFrequently: true });
    g.drawImage(c, 0, 0, w, H);
    const px = g.getImageData(0, 0, w, H).data, lum = new Uint8Array(w * H), hist = new Array(256).fill(0);
    for (let i = 0; i < lum.length; i++) { lum[i] = px[i * 4] * .3 + px[i * 4 + 1] * .59 + px[i * 4 + 2] * .11; hist[lum[i]]++; }
    let sum = 0, sumB = 0, nB = 0, best = 0, cut = 128;
    hist.forEach((n, i) => { sum += n * i; });
    for (let i = 0; i < 256; i++) {
      nB += hist[i]; sumB += i * hist[i];
      const nF = lum.length - nB;
      if (!nB || !nF) continue;
      const v = nB * nF * (sumB / nB - (sum - sumB) / nF) ** 2;
      if (v > best) { best = v; cut = i; }
    }
    const seen = new Uint8Array(w * H);
    let big = [];
    for (let i = 0; i < lum.length; i++) {
      if (seen[i] || lum[i] <= cut) continue;
      const group = [i];
      seen[i] = 1;
      for (let n = 0; n < group.length; n++) {
        const p = group[n], x = p % w;
        for (const q of [x && p - 1, x < w - 1 && p + 1, p - w, p + w]) if (q !== false && q >= 0 && q < lum.length && !seen[q] && lum[q] > cut) { seen[q] = 1; group.push(q); }
      }
      if (group.length > big.length) big = group;
    }
    if (big.length < lum.length * .15) return all;
    const pick = f => big.reduce((a, b) => f(b % w, b / w | 0) > f(a % w, a / w | 0) ? b : a);
    const at = [pick((x, y) => -x - y), pick((x, y) => x - y), pick((x, y) => x + y), pick((x, y) => y - x)].map(p => [(p % w) / (w - 1), (p / w | 0) / (H - 1)]);
    const area = Math.abs(at.reduce((n, [x, y], i) => { const [X, Y] = at[(i + 1) % 4]; return n + x * Y - X * y; }, 0)) / 2 * lum.length;
    if (!(area > lum.length * .15 && big.length / area > .7)) return all;
    // A hair inside the paper, so the table does not show along the edges.
    const [mx, my] = [0, 1].map(k => at.reduce((n, p) => n + p[k], 0) / 4);
    return at.map(([x, y]) => [x + (mx - x) * .018, y + (my - y) * .018]);
  }

  // Pulls the four corners out to a flat page.
  function flatten(c, at, limit) {
    const p = at.map(([x, y]) => [x * (c.width - 1), y * (c.height - 1)]), far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    let W = (far(p[0], p[1]) + far(p[3], p[2])) / 2, H = (far(p[0], p[3]) + far(p[1], p[2])) / 2;
    const k = Math.min(1, limit / Math.max(W, H));
    W = Math.max(8, Math.round(W * k)); H = Math.max(8, Math.round(H * k));
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = p, dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, d = dx1 * dy2 - dx2 * dy1 || 1e-9;
    const g1 = (sx * dy2 - dx2 * sy) / d, h1 = (dx1 * sy - sx * dy1) / d, a = x1 - x0 + g1 * x1, b = x3 - x0 + h1 * x3, D = y1 - y0 + g1 * y1, e = y3 - y0 + h1 * y3;
    const from = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height), src = from.data, w = c.width, out = newCanvas(W, H), g = out.getContext('2d', { willReadFrequently: true }), to = g.createImageData(W, H), dst = to.data;
    for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, o += 4) {
      const u = x / (W - 1), v = y / (H - 1), z = g1 * u + h1 * v + 1;
      const X = Math.max(0, Math.min(w - 1.001, (a * u + b * v + x0) / z)), Y = Math.max(0, Math.min(c.height - 1.001, (D * u + e * v + y0) / z));
      const ix = X | 0, iy = Y | 0, fx = X - ix, fy = Y - iy, i = (iy * w + ix) * 4, j = i + w * 4;
      for (let q = 0; q < 3; q++) dst[o + q] = (src[i + q] * (1 - fx) + src[i + 4 + q] * fx) * (1 - fy) + (src[j + q] * (1 - fx) + src[j + 4 + q] * fx) * fy;
      dst[o + 3] = 255;
    }
    g.putImageData(to, 0, 0);
    return out;
  }

  // Evens out shadows by comparing each spot with the paper around it. look: 'ink' black and white, 'grey', 'colour', 'none'.
  function clean(c, look) {
    if (look === 'none') return c;
    const W = c.width, H = c.height, w = Math.max(4, Math.round(W / 24)), hh = Math.max(4, Math.round(H / 24));
    const small = newCanvas(w, hh), sg = small.getContext('2d', { willReadFrequently: true });
    sg.imageSmoothingQuality = 'high';
    sg.drawImage(c, 0, 0, w, hh);
    const s = sg.getImageData(0, 0, w, hh), copy = s.data.slice(), R = 2;
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) for (let q = 0; q < 3; q++) {
      let m = 0;
      for (let j = Math.max(0, y - R); j <= Math.min(hh - 1, y + R); j++) for (let i = Math.max(0, x - R); i <= Math.min(w - 1, x + R); i++) m = Math.max(m, copy[(j * w + i) * 4 + q]);
      s.data[(y * w + x) * 4 + q] = m;
    }
    sg.putImageData(s, 0, 0);
    const paper = newCanvas(W, H), pg = paper.getContext('2d', { willReadFrequently: true });
    pg.imageSmoothingQuality = 'high';
    pg.drawImage(small, 0, 0, W, H);
    const back = pg.getImageData(0, 0, W, H).data, g = c.getContext('2d', { willReadFrequently: true }), img = g.getImageData(0, 0, W, H), p = img.data;
    const [lo, hi] = look === 'ink' ? [.5, .8] : [.18, .9];
    for (let i = 0; i < p.length; i += 4) {
      if (look === 'colour') for (let q = 0; q < 3; q++) p[i + q] = Math.max(0, Math.min(1, (p[i + q] / Math.max(30, back[i + q]) - .1) / .8)) * 255;
      else {
        const v = (p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11) / Math.max(30, back[i] * .3 + back[i + 1] * .59 + back[i + 2] * .11);
        p[i] = p[i + 1] = p[i + 2] = Math.max(0, Math.min(1, (v - lo) / (hi - lo))) * 255;
      }
    }
    const out = newCanvas(W, H);
    out.getContext('2d').putImageData(img, 0, 0);
    return out;
  }
  async function load(file, max = 2600) {
    const b = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, max / Math.max(b.width, b.height)), c = newCanvas(b.width * k, b.height * k), g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.imageSmoothingQuality = 'high';
    g.drawImage(b, 0, 0, c.width, c.height);
    b.close();
    return c;
  }
  const turn = c => { const t = newCanvas(c.height, c.width), g = t.getContext('2d', { willReadFrequently: true }); g.translate(t.width, 0); g.rotate(Math.PI / 2); g.drawImage(c, 0, 0); return t; };
  J.scan = { corners, flatten, clean, load };

  tools['scan-to-pdf'] = {
    cat: 'pdf', mode: 'panel', takes: 'image', many: true, icon: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 9h8M8 12h8M8 15h5', words: 'scanner camera document notes homework assignment photo page straighten camscanner',
    tab: 'Scan to PDF', name: 'Scan to PDF', blurb: 'Turn photos of paper into straight, clean PDF pages.',
    steps: ['Take or add a photo of each page.', 'Move the four corners onto the corners of the paper.', 'Choose how clean it should look, then save the PDF.'],
    tip: 'Put the paper on a darker table in even light, and the corners are usually found for you. The text stays a picture. To copy words out of it, use Image to text.',
    panel(root) {
      const pages = [], msg = alertBox();
      let on = 0, grab = -1, look = 'ink';
      const board = h('canvas', { className: 'plate' }), result = h('canvas', { className: 'plate' }), strip = h('div', { className: 'filmstrip' }), work = stack();
      board.setAttribute('aria-label', 'Photo of the page. Drag the corners to the edges of the paper.');
      result.setAttribute('aria-label', 'The finished page');
      const finish = (p, limit) => clean(flatten(p.c, p.at, limit), look);
      async function take(files) {
        msg.say('');
        for (const f of files) {
          try { const c = await load(f); pages.push({ c, at: corners(c) }); } catch { msg.say(`${f.name} could not be opened. Try a JPG or PNG.`); }
        }
        if (pages.length) { on = pages.length - 1; draw(); }
      }
      function paint() {
        const p = pages[on], k = Math.min(1, 1100 / Math.max(p.c.width, p.c.height));
        board.width = p.c.width * k; board.height = p.c.height * k;
        const g = board.getContext('2d'), at = p.at.map(([x, y]) => [x * board.width, y * board.height]), u = board.width / (board.clientWidth || 360);
        g.drawImage(p.c, 0, 0, board.width, board.height);
        g.fillStyle = '#0007';
        g.beginPath(); g.rect(0, 0, board.width, board.height); at.slice().reverse().forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill('evenodd');
        g.strokeStyle = '#fff'; g.lineWidth = 2 * u; g.beginPath(); at.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.stroke();
        at.forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 11 * u, 0, 7); g.fillStyle = '#fff'; g.fill(); g.beginPath(); g.arc(x, y, 7 * u, 0, 7); g.fillStyle = '#2563eb'; g.fill(); });
      }
      function after() {
        const c = finish(pages[on], 900);
        result.width = c.width; result.height = c.height;
        result.getContext('2d').drawImage(c, 0, 0);
      }
      board.onpointerdown = e => {
        const s = spot(e, board), d = pages[on].at.map(([x, y]) => Math.hypot(x * board.width - s.x, y * board.height - s.y)), n = d.indexOf(Math.min(...d));
        if (d[n] > board.width / board.clientWidth * 44) return;
        grab = n;
        board.setPointerCapture(e.pointerId);
      };
      board.onpointermove = e => { if (grab < 0) return; const s = spot(e, board); pages[on].at[grab] = [J.clamp(s.x / board.width, 0, 1), J.clamp(s.y / board.height, 0, 1)]; paint(); };
      board.onpointerup = board.onpointercancel = () => { if (grab >= 0) { grab = -1; after(); } };
      function draw() {
        if (!pages.length) { work.replaceChildren(drop('Drop photos of your pages here', 'image/jpeg,image/png,image/webp', true, take, 'Choose photos'), msg); return; }
        strip.replaceChildren(...pages.map((p, i) => { const b = button(`Page ${i + 1}`, () => { on = i; draw(); }, 'chip'); b.setAttribute('aria-pressed', i === on); return b; }));
        const more = drop('Add another page', 'image/jpeg,image/png,image/webp', true, take, 'Choose photos'), looks = select([['ink', 'Black and white'], ['grey', 'Grey, softer'], ['colour', 'Colour, brighter'], ['none', 'As it is']], look);
        more.classList.add('thin');
        looks.onchange = () => { look = looks.value; after(); };
        const move = (n, d) => { const [p] = pages.splice(n, 1); pages.splice(n + d, 0, p); on = n + d; draw(); };
        work.replaceChildren(strip, h('div', { className: 'cols' }, stack(board, row(button('Turn', () => { const p = pages[on]; p.c = turn(p.c); p.at = p.at.map(([x, y]) => [1 - y, x]); p.at.unshift(p.at.pop()); draw(); }), button('Whole photo', () => { pages[on].at = [[0, 0], [1, 0], [1, 1], [0, 1]]; draw(); }))),
          stack(result, field('How it should look', looks), row(on > 0 && button('Move earlier', () => move(on, -1)), on < pages.length - 1 && button('Move later', () => move(on, 1)), button('Remove page', () => { pages.splice(on, 1); on = Math.max(0, on - 1); draw(); })),
            row(saver(`Save PDF, ${plural(pages.length, 'page')}`, async () => {
              await need('pdf');
              const files = [];
              for (const p of pages) files.push(await toBlob(finish(p, 2200), 'image/jpeg', .9));
              return ['scan.pdf', pdfBlob(await PdfTools.fromImages(files, { size: 'a4', margin: 0 }, () => {}))];
            })))), more, msg);
        paint();
        after();
      }
      root.append(work);
      draw();
    }
  };
}
