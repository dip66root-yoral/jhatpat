/* Sign PDF and PDF password. */
{
  const { h, kb, base, newCanvas, toBlob, tools, need, pdfBlob, clamp, ui } = J;
  const { field, input, select, button, stack, row, check, saver, drop, alertBox, range, spot } = ui;
  const PDF = 'application/pdf,.pdf';

  tools['sign-pdf'] = {
    cat: 'pdf', mode: 'panel', takes: 'pdf', icon: 'M3 20h18M5 15c3-9 6-12 7.5-10.500S10 14 9 15.500c2-3 4-4 4.500-3s-1 3 .5 3 2-1.500 5-1.500'.replace(/\.(\d)00/g, '.$1'), words: 'signature sign esign draw initials agreement form',
    tab: 'Sign', name: 'Sign PDF', blurb: 'Draw your signature and put it where it belongs on the page.',
    steps: ['Add a PDF.', 'Draw your signature with a finger or mouse, or add a photo of it.', 'Press Put it on this page, drag it into place and save.'],
    tip: 'This puts a picture of your signature on the page, which many forms and letters accept. It is not a certified digital signature such as Aadhaar eSign or a DSC, so check which one you are asked for. Your signature is not stored.',
    panel(root) {
      const work = stack(), msg = alertBox();
      let doc, bytes, name, n = 1, sign = null, marks = [], strokes = [], shown = 0;
      const pad = h('canvas', { width: 900, height: 330, className: 'pad' }), page = h('canvas', { className: 'plate' }), sheet = h('div', { className: 'signsheet' }, page), where = h('span', { className: 'soft' });
      pad.setAttribute('aria-label', 'Draw your signature here');
      page.setAttribute('aria-label', 'The page');
      let ink = '#14213d', url = '';
      const repaint = (c = pad, white) => {
        const g = c.getContext('2d');
        g.clearRect(0, 0, c.width, c.height);
        g.strokeStyle = g.fillStyle = ink; g.lineWidth = 7; g.lineCap = g.lineJoin = 'round';
        for (const s of strokes) {
          g.beginPath();
          if (s.length < 2) { g.arc(s[0].x, s[0].y, 4, 0, 7); g.fill(); continue; }
          g.moveTo(s[0].x, s[0].y);
          for (let i = 1; i < s.length - 1; i++) g.quadraticCurveTo(s[i].x, s[i].y, (s[i].x + s[i + 1].x) / 2, (s[i].y + s[i + 1].y) / 2);
          g.lineTo(s.at(-1).x, s.at(-1).y);
          g.stroke();
        }
      };
      // Cuts away the empty space around the ink.
      function trim(c) {
        const g = c.getContext('2d', { willReadFrequently: true }), d = g.getImageData(0, 0, c.width, c.height).data;
        let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
        for (let y = 0, i = 3; y < c.height; y++) for (let x = 0; x < c.width; x++, i += 4) if (d[i] > 40) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        if (x1 < 0) return null;
        const out = newCanvas(x1 - x0 + 9, y1 - y0 + 9);
        out.getContext('2d').drawImage(c, 4 - x0, 4 - y0);
        return out;
      }
      const use = c => { sign = c; URL.revokeObjectURL(url); url = c ? c.toDataURL('image/png') : ''; place(); };
      let live = false;
      pad.onpointerdown = e => { live = true; pad.setPointerCapture(e.pointerId); strokes.push([spot(e, pad)]); repaint(); };
      pad.onpointermove = e => { if (!live) return; for (const x of e.getCoalescedEvents?.() || [e]) strokes.at(-1).push(spot(x, pad)); repaint(); };
      pad.onpointerup = pad.onpointercancel = () => { if (!live) return; live = false; use(trim(pad)); };
      async function fromPhoto([f]) {
        try {
          const c = J.scan.clean(await J.scan.load(f, 1200), 'ink'), g = c.getContext('2d', { willReadFrequently: true }), img = g.getImageData(0, 0, c.width, c.height), p = img.data, [r, gr, b] = [1, 3, 5].map(i => parseInt(ink.slice(i, i + 2), 16));
          for (let i = 0; i < p.length; i += 4) { p[i + 3] = 255 - p[i]; p[i] = r; p[i + 1] = gr; p[i + 2] = b; }
          g.putImageData(img, 0, 0);
          const t = trim(c);
          if (!t) throw 0;
          strokes = []; repaint(); use(t); msg.say('');
        } catch { msg.say('No signature could be found in that photo. Use dark ink on plain white paper.'); }
      }
      function place() {
        sheet.querySelectorAll('.stamp').forEach(x => x.remove());
        marks.forEach(m => {
          if (!m.all && m.n !== n) return;
          const ratio = m.c.height / m.c.width, el = h('div', { className: 'stamp', tabIndex: 0 }, h('img', { src: m.url, alt: 'Your signature', draggable: false })), size = h('i', { className: 'corner' }), kill = button('×', () => { marks = marks.filter(x => x !== m); place(); }, 'kill');
          kill.setAttribute('aria-label', 'Remove this signature');
          const put = () => {
            const H = m.w * ratio * page.width / page.height;
            m.x = clamp(m.x, 0, Math.max(0, 1 - m.w)); m.y = clamp(m.y, 0, Math.max(0, 1 - H));
            Object.assign(el.style, { left: `${m.x * 100}%`, top: `${m.y * 100}%`, width: `${m.w * 100}%` });
          };
          el.append(size, kill);
          el.onpointerdown = e => {
            if (e.target === kill) return;
            e.preventDefault();
            el.setPointerCapture(e.pointerId);
            const r = page.getBoundingClientRect(), a = { x: e.clientX, y: e.clientY, mx: m.x, my: m.y, w: m.w }, grow = e.target === size;
            el.onpointermove = v => { const dx = (v.clientX - a.x) / r.width, dy = (v.clientY - a.y) / r.height; if (grow) m.w = clamp(a.w + dx, .04, 1 - m.x); else { m.x = a.mx + dx; m.y = a.my + dy; } put(); };
            el.onpointerup = el.onpointercancel = () => { el.onpointermove = null; };
          };
          el.onkeydown = e => {
            const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
            if (d) { e.preventDefault(); m.x += d[0] * .01; m.y += d[1] * .01; put(); }
            if (e.key === 'Delete') kill.click();
          };
          put();
          sheet.append(el);
        });
      }
      async function show() {
        const mine = ++shown, c = await PdfTools.renderPage(doc, n, 1.6);
        if (mine !== shown) return;
        page.width = c.width; page.height = c.height;
        page.getContext('2d').drawImage(c, 0, 0);
        where.textContent = `Page ${n} of ${doc.numPages}`;
        place();
      }
      async function take([f]) {
        msg.say('');
        try { await need('pdf'); bytes = new Uint8Array(await f.arrayBuffer()); doc?.destroy(); doc = await PdfTools.view(bytes); await PdfTools.open(bytes); }
        catch (e) { return msg.say(/password|encrypt/i.test(e.message) ? 'This PDF is locked. Take the password off first with PDF password.' : 'This PDF could not be opened. It may be damaged.'); }
        name = base(f); n = 1; marks = [];
        const colour = select([['#14213d', 'Blue-black'], ['#111111', 'Black'], ['#1d4ed8', 'Blue']], ink);
        colour.onchange = () => { ink = colour.value; repaint(); if (strokes.length) use(trim(pad)); };
        const photo = drop('Or add a photo of your signature', 'image/jpeg,image/png,image/webp', false, fromPhoto, 'Choose a photo');
        photo.classList.add('thin');
        J.give = take;
        const add = all => () => {
          if (!sign) return msg.say('Draw your signature first.');
          msg.say('');
          marks.push({ n, all, c: sign, url, x: .55, y: .78, w: .3 });
          place();
          sheet.scrollIntoView({ block: 'nearest' });
        };
        work.replaceChildren(h('div', { className: 'cols wide' },
          stack(h('h3', {}, 'Your signature'), pad, row(button('Clear', () => { strokes = []; repaint(); use(null); })), field('Ink', colour), photo,
            row(button('Put it on this page', add(false), 'go'), button('On every page', add(true))), msg),
          stack(row(button('Previous', () => { if (n > 1) { n--; show(); } }), button('Next', () => { if (n < doc.numPages) { n++; show(); } }), where), sheet,
            row(saver('Save signed PDF', save), button('Another PDF', start)), h('p', { className: 'soft' }, 'Drag the signature to move it. Pull its corner to change the size.'))));
        repaint();
        await show();
      }
      async function save() {
        if (!marks.length) throw new Error('Put your signature on a page first');
        const out = await PdfTools.open(bytes), pages = out.getPages(), pics = new Map();
        for (const m of marks) {
          if (!pics.has(m.c)) pics.set(m.c, await out.embedPng(new Uint8Array(await (await toBlob(m.c, 'image/png')).arrayBuffer())));
          for (const p of m.all ? pages : [pages[m.n - 1]]) {
            const s = PdfTools.seen(p), w = m.w * s.W, H = w * m.c.height / m.c.width;
            p.drawImage(pics.get(m.c), { ...s.at(m.x * s.W, s.H - m.y * s.H - H), width: w, height: H, rotate: PDFLib.degrees(s.r) });
          }
        }
        return [`${name}-signed.pdf`, pdfBlob(await out.save())];
      }
      function start() { doc?.destroy(); doc = null; strokes = []; sign = null; work.replaceChildren(drop('Drop a PDF here', PDF, false, take), msg); }
      root.append(work);
      start();
    }
  };

  async function qpdf(bytes, args) {
    await need('qpdf');
    const q = await Module({ locateFile: () => new URL('js/vendor/qpdf.wasm', document.baseURI).href, noInitialRun: true });
    q.FS.writeFile('/in.pdf', bytes);
    let code = 0;
    try { code = q.callMain([...args, '/in.pdf', '/out.pdf']) || 0; } catch (e) { if (typeof e.status !== 'number') throw e; code = e.status; }
    // 3 means it worked, with warnings.
    if (code !== 0 && code !== 3) throw new Error('This PDF could not be changed. It may be damaged.');
    return q.FS.readFile('/out.pdf');
  }
  tools['pdf-password'] = {
    cat: 'pdf', mode: 'panel', takes: 'pdf', icon: 'M6 11h12v9H6zM8.5 11V8a3.500 3.500 0 0 1 7 0v3M12 15v2'.replaceAll('.500', '.5'), words: 'lock unlock protect encrypt decrypt remove open secure',
    tab: 'Password', name: 'PDF password', blurb: 'Lock a PDF with a password, or take off one you know.',
    steps: ['Add a PDF.', 'Type a new password to lock it, or the current one to unlock it.', 'Save the new file.'],
    tip: 'Locking uses strong AES-256 encryption, so nobody can open the file without the password, and it cannot be recovered. Write it down. This tool cannot open a PDF when you do not know its password.',
    panel(root) {
      const work = stack(), msg = alertBox();
      async function take([f]) {
        msg.say('');
        let bytes, locked = false;
        try {
          await need('pdf');
          bytes = new Uint8Array(await f.arrayBuffer());
          (await PdfTools.view(bytes)).destroy();
          // Opens for reading, but may still carry limits on printing or copying.
          locked = /\/Encrypt\s/.test(new TextDecoder('latin1').decode(bytes.slice(-4096)));
        } catch (e) { if (e.name !== 'PasswordException') return msg.say('This PDF could not be opened. It may be damaged.'); locked = true; }
        const a = input({ type: 'password', autocomplete: 'new-password' }), b = input({ type: 'password', autocomplete: 'new-password' }), see = check('Show the password');
        see.box.onchange = () => { a.type = b.type = see.box.checked ? 'text' : 'password'; };
        const go = saver(locked ? 'Save without a password' : 'Save locked PDF', async () => {
          msg.say('');
          try {
            if (locked) {
              try { (await pdfjsLib.getDocument({ data: bytes.slice(), password: a.value, isEvalSupported: false }).promise).destroy(); }
              catch (e) { throw new Error(e.name === 'PasswordException' ? 'That password does not open this PDF.' : 'This PDF could not be read. It may be damaged.'); }
            }
            if (locked) return [`${base(f)}-unlocked.pdf`, pdfBlob(await qpdf(bytes, [`--password=${a.value}`, '--decrypt']))];
            if (a.value.length < 4) throw new Error('Use at least 4 characters. Longer is safer.');
            if (a.value !== b.value) throw new Error('The two passwords are not the same.');
            return [`${base(f)}-locked.pdf`, pdfBlob(await qpdf(bytes, ['--encrypt', a.value, a.value, '256', '--']))];
          } catch (e) { msg.say(e.message); throw new Error('Not saved'); }
        });
        work.replaceChildren(h('p', {}, h('strong', {}, f.name), ` (${kb(f.size)}) ${locked ? 'has a password or limits on it.' : 'has no password.'}`),
          field(locked ? 'Current password' : 'New password', a, locked ? 'Leave it empty if the PDF opens without one.' : 'At least 4 characters.'), !locked && field('Type it again', b) || '', see.el, row(go, button('Another PDF', start)), msg);
        a.focus();
      }
      function start() { work.replaceChildren(drop('Drop a PDF here', PDF, false, take), msg); }
      root.append(work);
      start();
    }
  };
}
