/* Drawing for the presentation maker. A deck is a list of cards, and a card is a list of blocks (title, text, boxes, chart...).
   layout() turns one card into a list of shapes. The editor, full-screen view, PDF and PowerPoint file all use that same list. */
J.cards = (() => {
  const { clamp, newCanvas, toBlob, need, pdfBlob } = J;

  const SIZES = { wide: ['Wide slides, 16:9', 1280, 720], classic: ['Older screens, 4:3', 1024, 768], page: ['A4 pages', 1000, 1414], square: ['Square posts', 1080, 1080] };
  // fonts: [headings, text] on screen and in the PDF, then the everyday fonts used in the PowerPoint file.
  const theme = (name, fonts, ppt, bg, ink, soft, accent, on, panel, cover) => ({ name, fonts, ppt, bg, ink, soft, accent, on, panel, cover });
  const THEMES = {
    night: theme('Night', ['Figtree', 'Figtree'], ['Arial', 'Arial'], '#15171a', '#f2f2ef', '#b3b8be', '#8fdcc0', '#10201a', '#23272c', ['#0d2a22', '#f2fbf7', '#8fdcc0']),
    snow: theme('Snow', ['Figtree', 'Figtree'], ['Arial', 'Arial'], '#ffffff', '#16191c', '#555c64', '#0d6b57', '#ffffff', '#eef4f2', ['#0d6b57', '#ffffff', '#c4ebdd']),
    ocean: theme('Ocean', ['Outfit', 'Outfit'], ['Trebuchet MS', 'Trebuchet MS'], '#0a1c33', '#eef5fc', '#a9bfd6', '#6cc7f5', '#06203a', '#142c4a', ['#6cc7f5', '#06203a', '#0f3a5e']),
    sky: theme('Sky', ['Outfit', 'Outfit'], ['Trebuchet MS', 'Trebuchet MS'], '#eaf2fb', '#10203c', '#4c5c78', '#1f55d0', '#ffffff', '#ffffff', ['#1f55d0', '#ffffff', '#cfdefc']),
    sun: theme('Marigold', ['Bricolage Grotesque', 'Figtree'], ['Trebuchet MS', 'Arial'], '#ffffff', '#241c0a', '#66593c', '#a85500', '#ffffff', '#fdf0d0', ['#f9b934', '#241c0a', '#54400d']),
    coral: theme('Coral', ['Bricolage Grotesque', 'Figtree'], ['Trebuchet MS', 'Arial'], '#ffffff', '#2a1512', '#6d544f', '#c93c24', '#ffffff', '#fdece7', ['#e2533d', '#ffffff', '#ffe0d9']),
    maroon: theme('Maroon', ['Playfair Display', 'Source Sans 3'], ['Georgia', 'Arial'], '#f2f3f5', '#1f1a1d', '#5b5559', '#7a1f3d', '#ffffff', '#ffffff', ['#7a1f3d', '#ffffff', '#f0ccd8']),
    plum: theme('Plum', ['Playfair Display', 'Source Sans 3'], ['Georgia', 'Arial'], '#221830', '#f6f1fb', '#bfb2cf', '#f0a6c8', '#2b1230', '#332646', ['#f0a6c8', '#2b1230', '#5a2a55']),
    forest: theme('Forest', ['Fraunces', 'Source Sans 3'], ['Georgia', 'Arial'], '#10231b', '#eff5ea', '#aebfb0', '#d5e06f', '#1b2608', '#1b3429', ['#d5e06f', '#16240a', '#3f4d14']),
    lilac: theme('Lilac', ['Nunito', 'Nunito'], ['Verdana', 'Verdana'], '#f2eefb', '#1f1836', '#5a5272', '#5b3cc4', '#ffffff', '#ffffff', ['#5b3cc4', '#ffffff', '#ddd3fb']),
    ink: theme('Ink', ['Archivo', 'Archivo'], ['Arial', 'Arial'], '#ffffff', '#000000', '#4b4b4b', '#000000', '#ffffff', '#f0f0f0', ['#000000', '#ffffff', '#c9c9c9']),
    slate: theme('Slate', ['IBM Plex Sans', 'IBM Plex Sans'], ['Verdana', 'Verdana'], '#26303b', '#f3f6f9', '#b4c0cc', '#ffb86b', '#2a1a05', '#33404d', ['#ffb86b', '#22190c', '#5a3d15'])
  };

  /* ---------- small drawings ---------- */
  const ICONS = {
    star: 'M12 3l2.7 5.8 6.3.8-4.600 4.400 1.200 6.200L12 17.200 6.400 20.200l1.200-6.200L3 9.600l6.300-.8z', heart: 'M12 20S4 15 4 9.200A4.200 4.200 0 0 1 12 7a4.200 4.200 0 0 1 8 2.200C20 15 12 20 12 20z', check: 'M4 12.500l5 5L20 6.500', bulb: 'M9 18h6M10 21h4M8 14a6 6 0 1 1 8 0c-.700.700-1 1.500-1 2.500H9c0-1-.300-1.800-1-2.500z',
    people: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7M2.500 20a6.500 6.500 0 0 1 13 0M16 4.300a3.500 3.500 0 0 1 0 6.400M18 14.200A6.500 6.500 0 0 1 21.500 20', person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4.500 21a7.500 7.500 0 0 1 15 0', money: 'M7 5h10M7 9h10M7 5c7 0 7 8 0 8l7 7', chart: 'M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6',
    growth: 'M4 17l5-5 4 4 7-8M15 8h5v5', clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3.500 2', calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18', pin: 'M12 21s-7-6.500-7-11.500a7 7 0 0 1 14 0C19 14.500 12 21 12 21zM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5', leaf: 'M5 19C4 9 10 4 20 4c0 10-5 16-15 15zM5 19c2-5 5-8 9-10',
    sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2', water: 'M12 3s6.500 7 6.500 11.500a6.500 6.500 0 0 1-13 0C5.500 10 12 3 12 3z', bolt: 'M13 2L5 13.500h6L10 22l9-12h-6z', gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M18.700 5.300l-2.100 2.100M7.400 16.600l-2.100 2.100', tool: 'M14 6a4.500 4.500 0 0 1 6-1l-3 3 .500 1.500L19 10l3-3a4.500 4.500 0 0 1-6 5.500L8 20.500 4 16.500 12 9a4.500 4.500 0 0 1 2-3z',
    shield: 'M12 3l8 3v6c0 5-3.500 8-8 9.500C7.500 20 4 17 4 12V6zM8.500 12l2.500 2.500 4.500-5', lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3', book: 'M4 5c3-1.500 6-1 8 1 2-2 5-2.500 8-1v14c-3-1.500-6-1-8 1-2-2-5-2.500-8-1zM12 6v14', school: 'M2 9l10-5 10 5-10 5zM6 11.500V17c3 2.500 9 2.500 12 0v-5.500', health: 'M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z', food: 'M6 3v7a2.500 2.500 0 0 0 5 0V3M8.500 3v18M17 21v-8c-2 0-3-2-3-5s1.500-5 3-5z',
    home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', building: 'M5 21V4h9v17M14 9h5v12M3 21h18M8 8h3M8 12h3M8 16h3', truck: 'M3 6h11v10H3zM14 10h4l3 3v3h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4M17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4', cart: 'M3 4h2.500l2.500 11h10l2-8H7M9 20h.01M17 20h.01', phone: 'M7 3h10v18H7zM11 18h2', computer: 'M4 5h16v11H4zM9 20h6M12 16v4', code: 'M8 7l-5 5 5 5M16 7l5 5-5 5', chat: 'M4 5h16v11H11l-5 4v-4H4z',
    mail: 'M3 6h18v12H3zM3 7l9 7 9-7', camera: 'M4 8h4l1.500-3h5L16 8h4v11H4zM12 16.500a3 3 0 1 0 0-6 3 3 0 0 0 0 6', music: 'M9 18V5l10-2v13M6.500 20.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5M16.500 18.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5', trophy: 'M8 4h8v6a4 4 0 0 1-8 0zM8 6H4c0 3 1.500 5 4 5M16 6h4c0 3-1.500 5-4 5M12 14v4M8 20h8', target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9M12 12h.01', flag: 'M5 21V4M5 5c5-3 8 3 14 0v9c-6 3-9-3-14 0',
    search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16 16l5 5', warning: 'M12 4l9 16H3zM12 10v4M12 17h.01', question: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.700.300-1 .800-1 1.700M12 16.500h.01', link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1', key: 'M8 11a4 4 0 1 0 0 8 4 4 0 0 0 0-8M11 12l9-9M16 7l3 3', recycle: 'M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5'
  };
  for (const k in ICONS) ICONS[k] = ICONS[k].replace(/(\.\d)00/g, '$1');
  const iconPaths = {};
  const iconOf = n => iconPaths[n] ||= new Path2D(ICONS[n] || ICONS.star);

  const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const mix = (a, b, f) => { const x = rgb(a), y = rgb(b); return `#${x.map((v, i) => Math.round(v + (y[i] - v) * f).toString(16).padStart(2, '0')).join('')}`; };
  const random = seed => () => { seed = seed + 0x6D2B79F5 | 0; let n = Math.imul(seed ^ seed >>> 15, 1 | seed); n = n + Math.imul(n ^ n >>> 7, 61 | n) ^ n; return ((n ^ n >>> 14) >>> 0) / 4294967296; };

  /* Artwork made on the spot in the theme's own colours, so a card without a photo still looks finished. */
  const arts = new Map();
  function artwork(t, seed, w, h) {
    const key = [t.name, seed, w | 0, h | 0].join();
    if (arts.has(key)) return arts.get(key);
    const f = Math.min(1, 900 / Math.max(w, h)), c = newCanvas(w * f, h * f), g = c.getContext('2d'), r = random(seed * 7919 + 13), [cb, ci, cs] = t.cover;
    const tones = [cb, mix(cb, t.accent, .5), mix(cb, ci, .16), cs, mix(cs, t.bg, .45), t.accent], W = c.width, H = c.height, pick = () => tones[Math.floor(r() * tones.length)];
    g.fillStyle = cb; g.fillRect(0, 0, W, H);
    const kind = seed % 5;
    if (kind === 0) { // tiles
      const n = Math.max(2, Math.round(Math.min(W, H) / 150)), s = Math.min(W, H) / n;
      for (let y = 0; y < H; y += s) for (let x = 0; x < W; x += s) {
        g.fillStyle = pick(); g.fillRect(x, y, s + 1, s + 1);
        g.fillStyle = pick(); g.beginPath();
        const q = Math.floor(r() * 6), cx = [x, x + s, x + s, x][q % 4], cy = [y, y, y + s, y + s][q % 4];
        if (q < 4) { g.moveTo(cx, cy); g.arc(cx, cy, s, q * Math.PI / 2, (q + 1) * Math.PI / 2); } else if (q === 4) g.arc(x + s / 2, y + s / 2, s * .34, 0, 7); else { g.moveTo(x, y); g.lineTo(x + s, y); g.lineTo(x, y + s); }
        g.fill();
      }
    } else if (kind === 1) { // hills
      g.fillStyle = cs; g.beginPath(); g.arc(W * (.3 + r() * .4), H * (.24 + r() * .12), Math.min(W, H) * .15, 0, 7); g.fill();
      for (let i = 0; i < 5; i++) { const a = r() * 6, b = r() * 6, y0 = H * (.42 + i * .125); g.fillStyle = mix(mix(cb, cs, .5), mix(cb, '#000000', .25), i / 4); g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W + 8; x += 8) g.lineTo(x, y0 + Math.sin(x / W * 5 + a) * H * .055 + Math.sin(x / W * 11 + b) * H * .022); g.lineTo(W, H); g.fill(); }
    } else if (kind === 2) { // rings
      const x = W * (r() < .5 ? 0 : 1), y = H * (r() < .5 ? 0 : 1), n = 9, far = Math.hypot(W, H) * .95;
      for (let i = n; i > 0; i--) { g.fillStyle = i % 2 ? mix(cb, cs, .12 + i / n * .75) : mix(cb, t.accent, .3 - i / n * .2); g.beginPath(); g.arc(x, y, far * i / n, 0, 7); g.fill(); }
    } else if (kind === 3) { // dots
      const s = Math.min(W, H) / 15, a = r() * 6, b = 2 + r() * 2;
      for (let y = s / 2; y < H + s; y += s) for (let x = s / 2; x < W + s; x += s) { const v = (Math.sin(x / W * b * 2 + a) + Math.cos(y / H * b * 2 - a) + 2) / 4; g.fillStyle = mix(cb, cs, .25 + v * .75); g.beginPath(); g.arc(x, y, s * (.08 + v * .4), 0, 7); g.fill(); }
    } else { // ribbons
      g.lineCap = 'round'; const n = 7, s = Math.max(W, H) / 11, a = r() * 3;
      for (let i = 0; i < n; i++) { g.strokeStyle = mix(i % 2 ? cs : t.accent, cb, i / n * .7); g.lineWidth = s * .72; g.beginPath(); for (let k = -.1; k <= 1.1; k += .02) { const x = k * W, y = H * (.1 + i * .14) + Math.sin(k * 4 + a + i * .12) * H * .16; k < 0 && k < -.09 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); }
    }
    if (arts.size > 80) arts.delete(arts.keys().next().value);
    arts.set(key, c);
    return c;
  }

  /* ---------- fonts ---------- */
  const loading = {};
  function fontsReady(id) {
    const t = THEMES[id];
    return loading[id] ||= (async () => {
      const names = [...new Set(t.fonts)].filter(f => f !== 'Figtree');
      if (names.length) await new Promise(ok => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `https://fonts.googleapis.com/css2?${names.map(f => `family=${f.replace(/ /g, '+')}:wght@400;700`).join('&')}&display=swap`; l.onload = l.onerror = ok; setTimeout(ok, 5000); document.head.append(l); });
      await Promise.race([Promise.all(t.fonts.flatMap(f => [document.fonts.load(`400 30px "${f}"`), document.fonts.load(`700 30px "${f}"`)])).catch(() => {}), new Promise(ok => setTimeout(ok, 5000))]);
    })();
  }
  const pen = newCanvas(1, 1).getContext('2d');
  const fontCss = (name, size, bold) => `${bold ? 700 : 400} ${size}px "${name}", ${/Georgia|Playfair|Fraunces/.test(name) ? 'serif' : 'Arial, sans-serif'}`;
  function wrap(str, w) {
    const out = [];
    let line = '';
    for (let word of str.split(/\s+/).filter(Boolean)) {
      if (line && pen.measureText(`${line} ${word}`).width > w) { out.push(line); line = ''; }
      while (word.length > 1 && pen.measureText(word).width > w) { let n = word.length - 1; while (n > 1 && pen.measureText(word.slice(0, n)).width > w) n--; out.push(word.slice(0, n)); word = word.slice(n); }
      line = line ? `${line} ${word}` : word;
    }
    out.push(line);
    return out;
  }

  /* ---------- card to shapes ---------- */
  const number = v => { const m = String(v).replace(/(\d),(?=\d)/g, '$1').match(/\d+(\.\d+)?/); return m ? +m[0] : 0; };
  // o: ghost shows hints in empty boxes, grow lets the card get taller, ppt measures with the PowerPoint fonts.
  function layout(card, deck, o = {}) {
    const t = THEMES[deck.theme] || THEMES.night, [, W, H0] = SIZES[deck.size] || SIZES.wide, fonts = o.ppt ? t.ppt : t.fonts;
    const art = H0 >= W && /left|right/.test(card.art) ? 'top' : card.art, M = Math.round(W * .062), showArt = art !== 'none' && (card.pic || o.ghost || card.seed != null);
    let bg = t.bg, ink = t.ink, soft = t.soft, accent = t.accent, on = t.on, panel = t.panel;
    if (card.tone === 'cover') { bg = t.cover[0]; ink = t.cover[1]; soft = accent = t.cover[2]; on = bg; panel = mix(bg, ink, .12); }
    if (art === 'back') { ink = '#ffffff'; soft = '#e6e9ec'; accent = '#ffffff'; on = '#15171a'; bg = '#15171a'; panel = '#2c3137'; }
    const side = Math.round(W * .38), tall = Math.round(H0 * (H0 > W ? .27 : .34));
    const x0 = art === 'left' ? side + M * .8 : M, w0 = /left|right/.test(art) ? W - side - M * 1.8 : W - 2 * M, y0 = art === 'top' ? tall + M * .5 : M * .75, foot = M * .75;

    const run = (b, i, x, w, k) => {
      const out = [], p = `${i}.`;
      // Items nobody filled in are left out of the finished files.
      if (!o.ghost && b.items) { b = { ...b, items: b.items.filter(q => `${q.title}${q.text ?? ''}`.trim()) }; if (!b.items.length) return { items: out, high: 0 }; }
      // Adds words and gives back how tall they are.
      const T = (path, str, hint, tx, ty, tw, size, a = {}) => {
        str = String(str ?? '');
        const v = str.trim() ? str : o.ghost ? hint : '';
        if (!v) return 0;
        const font = fonts[a.head ? 0 : 1], lh = a.lh || 1.35, paras = v.split('\n').filter(q => q.trim());
        size *= k;
        pen.font = fontCss(font, size, a.bold);
        const indent = a.points ? size * 1.1 : 0, gap = a.points ? size * .45 : size * .3, lines = paras.map(q => wrap(q.trim(), (tw - indent) * .985)), high = lines.flat().length * size * lh + (paras.length - 1) * gap;
        out.push({ kind: 'text', path: p + path, x: tx, y: ty, w: tw, h: high, size, lh, font, paras, lines, gap, indent, points: !!a.points, bold: !!a.bold, color: a.color || ink, align: a.align || 'left', faint: !str.trim(), dot: accent, hint });
        return high;
      };
      const R = (x1, y1, w1, h1, fill, r = 0) => { const q = { kind: 'rect', x: x1, y: y1, w: w1, h: h1, fill, r: r * k }; out.push(q); return q; };
      const icon = (n, x1, y1, s, color, a) => out.push({ kind: 'icon', path: `${p}items.${a}.icon`, name: n, x: x1, y: y1, w: s, h: s, color });
      const big = card.big;
      let high = 0;

      if (b.type === 'title') high = T('text', b.text, 'Title', x, 0, w, big ? 76 : 44, { head: true, bold: true, lh: 1.12 });
      if (b.type === 'h') high = T('text', b.text, 'Heading', x, 0, w, 28, { head: true, bold: true, lh: 1.2, color: accent });
      if (b.type === 'p') high = T('text', b.text, 'Write something', x, 0, w, big ? 27 : 22, { color: soft, lh: 1.45 });
      if (b.type === 'list') high = T('text', b.text, 'First point\nSecond point', x, 0, w, 24, { points: true });
      if (b.type === 'quote') {
        T('mark', '“', '', x, -14 * k, 90 * k, 110, { head: true, bold: true, color: accent, lh: 1 }); out.at(-1).path = '';
        high = 62 * k + T('text', b.text, 'The words you want people to remember', x, 62 * k, w, 38, { head: true, lh: 1.25 });
        const by = T('by', b.by, 'Who said it', x, high + 18 * k, w, 21, { color: soft });
        high += by ? 18 * k + by : 0;
      }
      if (b.type === 'image') {
        const im = b.pic && picture(b.pic), ratio = im?.naturalWidth ? im.naturalHeight / im.naturalWidth : .5, h1 = Math.min(w * ratio, 330 * k), w1 = im?.naturalWidth ? h1 / ratio : w;
        if (b.pic) out.push({ kind: 'pic', path: `${p}pic`, x, y: 0, w: w1, h: h1, src: b.pic, r: 12 * k });
        else if (o.ghost) { R(x, 0, w, h1, panel, 12); T('pic', '', 'Add a photo', x, h1 / 2 - 16 * k, w, 22, { align: 'center', color: soft }); }
        high = b.pic || o.ghost ? h1 : 0;
      }
      if (b.type === 'table') {
        const rows = b.rows, n = Math.max(1, ...rows.map(r => r.length)), cw = w / n, start = out.length, cells = [];
        const tops = rows.map((r, a) => { const y = high, hs = Array.from({ length: n }, (_, c) => { const len = out.length, q = T(`rows.${a}.${c}`, r[c], a ? '…' : 'Heading', x + c * cw + 16 * k, y + 13 * k, cw - 32 * k, 20, { bold: !a, color: a ? ink : on }); (cells[a] ||= [])[c] = out[len]; return q; }), h1 = Math.max(26 * k, ...hs) + 26 * k; high += h1; return [y, h1]; });
        out.splice(start, 0, { kind: 'table', x, y: 0, w, h: high, cw, tops, head: accent, line: mix(bg, ink, .16), cells, size: 20 * k, r: 0 });
      }
      if (b.type === 'chart') {
        const list = b.items, top = Math.max(...list.map(q => number(q.value)), 0) || 1, n = list.length;
        if (b.look === 'columns') {
          const gap = Math.min(40 * k, w / n * .3), cw = Math.min(230 * k, (w - gap * (n - 1)) / n), hmax = 230 * k;
          let low = 0;
          list.forEach((q, a) => { const bh = Math.max(4, hmax * number(q.value) / top), cx = x + a * (cw + gap), base = 34 * k + hmax; R(cx, base - bh, cw, bh, accent, 6); T(`items.${a}.value`, q.value, '0', cx, base - bh - 34 * k, cw, 22, { bold: true, align: 'center' }); low = Math.max(low, T(`items.${a}.title`, q.title, 'Name', cx, base + 10 * k, cw, 18, { align: 'center', color: soft, lh: 1.25 })); });
          high = 44 * k + hmax + low;
        } else list.forEach((q, a) => {
          const lab = w * .27, bx = x + lab + 18 * k, long = w - lab - 18 * k - 120 * k, start = out.length, th = T(`items.${a}.title`, q.title, 'Name', x, high, lab, 21, { lh: 1.25 }), h1 = Math.max(36 * k, th);
          if (out[start]) out[start].y += (h1 - th) / 2;
          R(bx, high + (h1 - 36 * k) / 2, Math.max(4, long * number(q.value) / top), 36 * k, accent, 6);
          T(`items.${a}.value`, q.value, '0', bx + long * number(q.value) / top + 14 * k, high + h1 / 2 - 14 * k, 108 * k, 21, { bold: true });
          high += h1 + (a < n - 1 ? 16 * k : 0);
        });
      }
      if (b.type === 'grid') high = grid(b, x, w, k, { T, R, icon, out, ink, soft, accent, on, panel, bg });
      return { items: out, high };
    };

    /* The ready-made layouts. Each one shows the same items, so people can switch between them. */
    function grid(b, x, w, k, c) {
      const { T, R, icon, out } = c, list = b.items, n = list.length, gap = 20 * k;
      const fit = (min, max) => { let m = clamp(Math.floor((w + gap) / (min * k + gap)), 1, Math.min(max, n)); if (n === 4 && m === 3) m = 2; if (m === 4 && n > 4 && n < 7) m = 3; return m; };
      const body = (q, a, x1, y1, w1, o1 = {}) => {
        let y = y1;
        const th = T(`items.${a}.title`, q.title, 'Name', x1, y, w1, o1.size || 23, { head: true, bold: true, lh: 1.2, color: o1.color, align: o1.align });
        y += th;
        const many = q.text?.includes('\n'), xh = T(`items.${a}.text`, q.text, 'A few words', x1, y + (th ? 7 * k : 0), w1, 18.5, { color: c.soft, lh: 1.38, points: many, align: o1.align });
        return y + (xh ? xh + (th ? 7 * k : 0) : 0) - y1;
      };
      // Draws items in rows, and makes every panel in a row the same height.
      const rows = (m, pad, draw, boxed) => {
        const cw = (w - gap * (m - 1)) / m;
        let y = 0;
        for (let s = 0; s < n; s += m) {
          const panels = [], hs = list.slice(s, s + m).map((q, j) => { const cx = x + j * (cw + gap); if (boxed) panels.push(R(cx, y, cw, 0, c.panel, 14)); return draw(q, s + j, cx + pad, y + pad, cw - 2 * pad) + 2 * pad; }), high = Math.max(...hs);
          panels.forEach(q => { q.h = high; });
          y += high + (s + m < n ? gap : 0);
        }
        return y;
      };
      if (b.look === 'boxes') return rows(fit(230, 4), 24 * k, (q, a, x1, y1, w1) => { icon(q.icon, x1, y1, 32 * k, c.accent, a); return 46 * k + body(q, a, x1, y1 + 46 * k, w1); }, true);
      if (b.look === 'numbers') return rows(fit(230, 4), 24 * k, (q, a, x1, y1, w1) => { const nh = T('n', String(a + 1), '', x1, y1 - 4 * k, w1, 40, { head: true, bold: true, color: c.accent, lh: 1.1 }); out.at(-1).path = ''; return nh + 6 * k + body(q, a, x1, y1 + nh + 6 * k, w1); }, true);
      if (b.look === 'columns') return rows(fit(220, 4), 0, (q, a, x1, y1, w1) => { icon(q.icon, x1, y1, 38 * k, c.accent, a); return 54 * k + body(q, a, x1, y1 + 54 * k, w1 - 8 * k); });
      if (b.look === 'plain') return rows(fit(300, 3), 26 * k, (q, a, x1, y1, w1) => body(q, a, x1, y1, w1, { color: c.accent, size: 25 }), true);
      if (b.look === 'stats') return rows(fit(210, 4), 0, (q, a, x1, y1, w1) => body(q, a, x1, y1, w1 - 8 * k, { size: 58, color: c.accent }));
      if (b.look === 'icons') return rows(n > 3 && w > 820 ? 2 : 1, 0, (q, a, x1, y1, w1) => { const s = 50 * k; R(x1, y1, s, s, c.accent, 13); icon(q.icon, x1 + 12 * k, y1 + 12 * k, s - 24 * k, c.on, a); return Math.max(s, body(q, a, x1 + s + 18 * k, y1, w1 - s - 18 * k)); });
      const flat = w / n >= 185 * k && n > 1, cw = (w - gap * (n - 1)) / n;
      if (b.look === 'steps' && flat) {
        const hs = list.map((q, a) => { const cx = x + a * (cw + gap); out.push({ kind: 'arrow', x: cx, y: 0, w: cw + (a < n - 1 ? gap * .5 : 0), h: 54 * k, fill: mix(c.accent, c.bg, n > 1 ? (n - 1 - a) / n * .55 : 0), first: !a }); T('n', String(a + 1), '', cx, 12 * k, cw + gap * .5, 22, { head: true, bold: true, color: c.on, align: 'center' }); out.at(-1).path = ''; return body(q, a, cx, 72 * k, cw - 6 * k); });
        return 72 * k + Math.max(...hs);
      }
      if (b.look === 'timeline' && flat) {
        R(x, 9 * k, w, 3 * k, mix(c.bg, c.accent, .45));
        const hs = list.map((q, a) => { const cx = x + a * (cw + gap); out.push({ kind: 'dot', x: cx, y: 0, w: 21 * k, h: 21 * k, fill: c.accent }); return body(q, a, cx, 38 * k, cw - 6 * k); });
        return 38 * k + Math.max(...hs);
      }
      // Too narrow to go across, so timelines and steps go down the card.
      let y = 0;
      const line = b.look === 'timeline' ? R(x + 13 * k, 12 * k, 3 * k, 0, mix(c.bg, c.accent, .45)) : null;
      list.forEach((q, a) => {
        const s = 29 * k;
        out.push({ kind: 'dot', x, y, w: s, h: s, fill: c.accent });
        if (!line) { T('n', String(a + 1), '', x, y + 3.5 * k, s, 16, { bold: true, color: c.on, align: 'center' }); out.at(-1).path = ''; }
        const high = Math.max(s, body(q, a, x + 48 * k, y, w - 48 * k));
        if (line) line.h = y;
        y += high + (a < n - 1 ? 20 * k : 0);
      });
      return y;
    }

    const flow = card.blocks.map((b, i) => [b, i]).filter(([b]) => !b.free);
    const build = k => {
      let y = 0;
      const parts = flow.map(([b, i], a) => { const r = run(b, i, x0, w0, k); if (!r.high && !r.items.length) return null; y += a && y ? (flow[a - 1][0].type === 'title' ? 24 : 26) * k : 0; const at = y; y += r.high; return { i, at, ...r }; }).filter(Boolean);
      return { parts, high: y, k };
    };
    let H = H0, got = build(1);
    const room = () => H - y0 - foot;
    if (o.grow && got.high > room()) H = Math.ceil(got.high + y0 + foot);
    else if (got.high > room()) for (let k = .96; k >= .3 && got.high > room(); k -= .04) got = build(k);
    else if (got.high < room() * .72 && !card.big) for (let k = 1.05; k <= 1.41; k += .05) { const next = build(k); if (next.high > room() * .84) break; got = next; }

    const items = [], blocks = [], from = y0 + (H0 > W && !card.big ? 0 : Math.max(0, (room() - got.high) / 2));
    if (showArt) {
      const box = { left: [0, 0, side, H], right: [W - side, 0, side, H], top: [0, 0, W, tall], back: [0, 0, W, H] }[art];
      items.push({ kind: card.pic ? 'pic' : 'art', path: 'pic', x: box[0], y: box[1], w: box[2], h: box[3], src: card.pic, seed: card.seed || 0, r: 0, cover: true });
      if (art === 'back') items.push({ kind: 'rect', x: 0, y: 0, w: W, h: H, fill: '#0b0d10', see: card.pic ? 42 : 35, r: 0 });
    }
    const put = (r, dy, i) => { r.items.forEach(q => { q.y += dy; q.block = i; items.push(q); }); };
    got.parts.forEach(r => { put(r, from + r.at, r.i); blocks.push({ i: r.i, x: x0, y: from + r.at, w: w0, h: r.high }); });
    card.blocks.forEach((b, i) => { if (!b.free) return; const f = b.free, r = run(b, i, f.x * W, f.w * W, f.k); put(r, f.y * H0, i); blocks.push({ i, x: f.x * W, y: f.y * H0, w: f.w * W, h: r.high }); });
    return { W, H, H0, bg, items, blocks, k: got.k, small: got.k < .62 };
  }

  /* ---------- shapes to a picture ---------- */
  const pics = new Map();
  const picture = src => { let q = pics.get(src); if (!q) { q = new Image(); q.ready = new Promise(ok => { q.onload = q.onerror = ok; }); q.src = src; pics.set(src, q); } return q; };
  const picsReady = cards => Promise.all(cards.flatMap(c => [c.pic, ...c.blocks.map(b => b.pic)]).filter(Boolean).map(s => picture(s).ready));
  const round = (g, x, y, w, h, r) => { g.beginPath(); r ? g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)) : g.rect(x, y, w, h); };
  function drawPic(g, im, b) {
    const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
    if (!iw) return;
    const f = Math.max(b.w / iw, b.h / ih), w = iw * f, h = ih * f;
    g.save(); round(g, b.x, b.y, b.w, b.h, b.r); g.clip(); g.drawImage(im, b.x + (b.w - w) / 2, b.y + (b.h - h) / 2, w, h); g.restore();
  }
  function arrow(g, b) { const d = b.h * .42; g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.x + b.w - d, b.y); g.lineTo(b.x + b.w, b.y + b.h / 2); g.lineTo(b.x + b.w - d, b.y + b.h); g.lineTo(b.x, b.y + b.h); if (!b.first) g.lineTo(b.x + d, b.y + b.h / 2); g.closePath(); g.fill(); }
  function drawIcon(g, b) { g.save(); g.translate(b.x, b.y); g.scale(b.w / 24, b.h / 24); g.strokeStyle = b.color; g.lineWidth = 1.7; g.lineCap = g.lineJoin = 'round'; g.stroke(iconOf(b.name)); g.restore(); }
  function drawText(g, b) {
    const lh = b.size * b.lh;
    let y = b.y;
    g.font = fontCss(b.font, b.size, b.bold); g.fillStyle = b.color; g.textBaseline = 'alphabetic'; g.textAlign = b.align; g.globalAlpha = b.faint ? .4 : 1;
    const x = b.align === 'center' ? b.x + b.w / 2 : b.align === 'right' ? b.x + b.w : b.x + b.indent;
    for (const lines of b.lines) {
      if (b.points) { g.fillStyle = b.dot; g.beginPath(); g.arc(b.x + b.size * .3, y + lh * .5, b.size * .14, 0, 7); g.fill(); g.fillStyle = b.color; }
      for (const l of lines) { g.fillText(l, x, y + lh / 2 + b.size * .35); y += lh; }
      y += b.gap;
    }
    g.globalAlpha = 1;
  }
  // width: how many pixels wide to draw. skip: the words being typed right now, which the editor shows itself.
  function paint(c, card, deck, width, o = {}) {
    const L = layout(card, deck, o), k = width / L.W, t = THEMES[deck.theme] || THEMES.night, g = c.getContext('2d');
    c.width = Math.round(width); c.height = Math.round(L.H * k);
    g.setTransform(k, 0, 0, k, 0, 0);
    g.imageSmoothingQuality = 'high';
    g.fillStyle = L.bg; g.fillRect(0, 0, L.W, L.H);
    for (const b of L.items) {
      if (b.kind === 'rect') { g.globalAlpha = 1 - (b.see || 0) / 100; g.fillStyle = b.fill; round(g, b.x, b.y, b.w, b.h, b.r); g.fill(); g.globalAlpha = 1; }
      if (b.kind === 'dot') { g.fillStyle = b.fill; g.beginPath(); g.ellipse(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, b.h / 2, 0, 0, 7); g.fill(); }
      if (b.kind === 'arrow') { g.fillStyle = b.fill; arrow(g, b); }
      if (b.kind === 'icon') drawIcon(g, b);
      if (b.kind === 'art') drawPic(g, artwork(t, b.seed, b.w, b.h), b);
      if (b.kind === 'pic') drawPic(g, picture(b.src), b);
      if (b.kind === 'table') { const [y, h] = b.tops[0]; g.fillStyle = b.head; g.fillRect(b.x, b.y + y, b.w, h); g.fillStyle = b.line; b.tops.slice(1).forEach(([y1, h1]) => g.fillRect(b.x, b.y + y1 + h1 - 1.5, b.w, 1.5)); }
      if (b.kind === 'text' && !(o.skip && b.path === o.skip)) drawText(g, b);
    }
    return L;
  }

  /* ---------- files ---------- */
  const fileName = d => (d.name || 'presentation').replace(/[\\/:*?"<>|\n]+/g, ' ').trim().slice(0, 60) || 'presentation';
  async function makePdf(d) {
    await Promise.all([need('pdf'), fontsReady(d.theme), picsReady(d.cards)]);
    const { PDFDocument, StandardFonts } = PDFLib, doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica), ok = new Set(font.getCharacterSet()), c = newCanvas(1, 1);
    for (const card of d.cards) {
      const L = paint(c, card, d, 1800, { grow: d.grow }), f = .75, page = doc.addPage([L.W * f, L.H * f]);
      page.drawImage(await doc.embedJpg(new Uint8Array(await (await toBlob(c, 'image/jpeg', .92)).arrayBuffer())), { x: 0, y: 0, width: L.W * f, height: L.H * f });
      // The words again, unseen, so people can search and copy them.
      for (const b of L.items) if (b.kind === 'text') { let y = b.y; for (const lines of b.lines) { for (const l of lines) { const s = [...l].filter(q => ok.has(q.codePointAt(0))).join(''); if (s.trim()) page.drawText(s, { x: (b.x + b.indent) * f, y: (L.H - y - b.size) * f, size: b.size * f, font, opacity: 0 }); y += b.size * b.lh; } y += b.gap; } }
    }
    doc.setTitle(fileName(d));
    return [`${fileName(d)}.pdf`, pdfBlob(await doc.save())];
  }
  async function makePptx(d) {
    await Promise.all([need('pptx'), fontsReady(d.theme), picsReady(d.cards)]);
    const file = new PptxGenJS(), inch = v => v / 96, hex = c => c.slice(1), pt = v => Math.round(v * 7.5) / 10, t = THEMES[d.theme], [, W, H] = SIZES[d.size];
    file.defineLayout({ name: 'DECK', width: inch(W), height: inch(H) });
    file.layout = 'DECK';
    file.title = fileName(d);
    file.theme = { headFontFace: t.ppt[0], bodyFontFace: t.ppt[1] };
    for (const card of d.cards) {
      const s = file.addSlide(), L = layout(card, d, { ppt: true });
      s.background = { color: hex(L.bg) };
      const drawn = (b, k, type, act) => { const c = newCanvas(b.w * k, b.h * k), g = c.getContext('2d'); g.scale(k, k); g.imageSmoothingQuality = 'high'; g.translate(-b.x, -b.y); act(g); return c.toDataURL(type, .9); };
      const inTable = new Set(L.items.filter(b => b.kind === 'table').flatMap(b => b.cells.flat()));
      for (const b of L.items) {
        const box = { x: inch(b.x), y: inch(b.y), w: inch(b.w), h: inch(b.h) };
        if (b.kind === 'rect') s.addShape(b.r ? 'roundRect' : 'rect', { ...box, fill: { color: hex(b.fill), transparency: b.see || 0 }, ...(b.r ? { rectRadius: inch(Math.min(b.r, b.h / 2, b.w / 2)) } : {}) });
        if (b.kind === 'dot') s.addShape('ellipse', { ...box, fill: { color: hex(b.fill) } });
        if (b.kind === 'arrow') s.addShape(b.first ? 'homePlate' : 'chevron', { ...box, fill: { color: hex(b.fill) } });
        if (b.kind === 'icon') s.addImage({ ...box, data: drawn(b, 4, 'image/png', g => drawIcon(g, b)) });
        if (b.kind === 'art') s.addImage({ ...box, data: drawn(b, 1.4, 'image/jpeg', g => drawPic(g, artwork(t, b.seed, b.w, b.h), b)) });
        if (b.kind === 'pic' && picture(b.src).naturalWidth) s.addImage({ ...box, data: drawn(b, 1.5, b.r || b.src.startsWith('data:image/png') ? 'image/png' : 'image/jpeg', g => drawPic(g, picture(b.src), b)) });
        if (b.kind === 'table') s.addTable(b.cells.map((r, i) => r.map(q => ({ text: q ? q.paras.join('\n') : '', options: { bold: !i, color: hex(i ? q?.color || t.ink : q?.color || t.on), ...(i ? {} : { fill: { color: hex(b.head) } }), border: [{ type: 'none' }, { type: 'none' }, i ? { type: 'solid', pt: 1, color: hex(b.line) } : { type: 'none' }, { type: 'none' }] } }))),
          { x: box.x, y: box.y, w: box.w, colW: b.cells[0].map(() => inch(b.cw)), rowH: b.tops.map(q => inch(q[1])), fontFace: t.ppt[1], fontSize: pt(b.size), valign: 'middle', margin: [0, .14, 0, .14] });
        if (b.kind === 'text' && !inTable.has(b)) s.addText(b.paras.map((q, i) => ({ text: q.trim(), options: { breakLine: i < b.paras.length - 1, ...(b.points ? { bullet: { indent: pt(b.indent) } } : {}), paraSpaceAfter: i < b.paras.length - 1 ? pt(b.gap) : 0 } })),
          { ...box, x: b.align === 'center' ? inch(b.x - b.w * .015) : box.x, w: inch(b.w * 1.03), margin: 0, fontFace: b.font, fontSize: pt(b.size), lineSpacing: pt(b.size * b.lh), bold: b.bold, color: hex(b.color), align: b.align, valign: 'top', wrap: true });
      }
      if (card.note?.trim()) s.addNotes(card.note);
    }
    const blob = await file.write({ outputType: 'blob' });
    return [`${fileName(d)}.pptx`, new Blob([blob], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' })];
  }

  return { SIZES, THEMES, ICONS, layout, paint, fontsReady, picsReady, picture, makePdf, makePptx, fontCss };
})();
