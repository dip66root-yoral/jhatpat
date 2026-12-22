/* EMI and GST calculator, attendance calculator and invoice maker. */
{
  const { h, tools, need, keep, pdfBlob, newCanvas, toBlob, ui } = J;
  const { field, input, num, area, select, button, stack, row, check, saver, drop } = ui;
  const add = (id, t) => { tools[id] = { mode: 'panel', ...t }; };
  const money = (n, d = 2) => n.toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });
  const val = el => el.value.trim() === '' ? NaN : +el.value;
  const facts = (...list) => h('dl', { className: 'facts' }, list.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v))));

  add('emi-gst', {
    cat: 'everyday', icon: 'M5 3h14v18H5zM8 6h8v3H8zM8.500 13h.01M12 13h.01M15.500 13h.01M8.500 17h.01M12 17h.01M15.500 17h.01'.replaceAll('.500', '.5'), words: 'loan interest bank monthly instalment tax cgst sgst igst percent calculator money',
    tab: 'EMI and GST', name: 'EMI and GST calculator', blurb: 'Monthly loan payments, and GST added or taken out.',
    tip: 'The EMI uses the usual reducing-balance method. Your bank may add fees or insurance, so its figure can differ a little.',
    panel(root) {
      const loan = num(500000, { min: 1 }), rate = num(10.5, { min: 0, max: 100 }), time = num(5, { min: .1 }), unit = select([['12', 'Years'], ['1', 'Months']]), out = h('div', { className: 'stack' }), table = h('details', { className: 'fold' });
      const emi = () => {
        const P = val(loan), r = val(rate) / 1200, n = Math.round(val(time) * unit.value);
        table.hidden = true;
        if (!(P > 0) || !(r >= 0) || !(n >= 1) || n > 600) return out.replaceChildren(h('p', { className: 'result bad' }, n > 600 ? 'Use 50 years or less.' : 'Fill in the amount, rate and time.'));
        const m = r ? P * r * (1 + r) ** n / ((1 + r) ** n - 1) : P / n;
        out.replaceChildren(h('p', { className: 'result big', role: 'status' }, `₹${money(m, 0)} a month`), facts(['Total interest', `₹${money(m * n - P, 0)}`], ['Total you pay', `₹${money(m * n, 0)}`], ['Payments', String(n)]));
        const rows = [];
        let left = P, paid = 0;
        for (let i = 1; i <= n; i++) { const it = left * r; left -= m - it; paid += it; if (i % 12 === 0 || i === n) { rows.push(h('tr', {}, h('td', {}, `Year ${Math.ceil(i / 12)}`), h('td', {}, money(paid, 0)), h('td', {}, money(Math.max(0, left), 0)))); paid = 0; } }
        table.hidden = false;
        table.replaceChildren(h('summary', {}, 'Year by year'), h('div', { className: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, ['', 'Interest, ₹', 'Still to pay, ₹'].map(x => h('th', {}, x)))), h('tbody', {}, rows))));
      };
      const amount = num(1000, { min: 0 }), tax = select([['5', '5%'], ['18', '18%'], ['40', '40%'], ['3', '3%'], ['12', '12%, old rate'], ['28', '28%, old rate'], ['own', 'Another rate']], '18'), own = num(18, { min: 0, max: 100 }), ownBox = field('Rate in %', own), way = select([['add', 'Add GST to this amount'], ['cut', 'The amount already has GST in it']]), place = select([['in', 'Same state'], ['out', 'Another state']]), res = h('div', { className: 'stack' });
      const gst = () => {
        ownBox.hidden = tax.value !== 'own';
        const a = val(amount), r = tax.value === 'own' ? val(own) : +tax.value;
        if (!(a >= 0) || !(r >= 0)) return res.replaceChildren(h('p', { className: 'result bad' }, 'Fill in the amount and rate.'));
        const net = way.value === 'add' ? a : a / (1 + r / 100), t = way.value === 'add' ? a * r / 100 : a - net;
        res.replaceChildren(h('p', { className: 'result big', role: 'status' }, way.value === 'add' ? `₹${money(net + t)} with GST` : `₹${money(net)} before GST`), facts(['Before GST', `₹${money(net)}`], ...place.value === 'in' ? [[`CGST ${r / 2}%`, `₹${money(t / 2)}`], [`SGST ${r / 2}%`, `₹${money(t / 2)}`]] : [[`IGST ${r}%`, `₹${money(t)}`]], ['Total', `₹${money(net + t)}`]));
      };
      [loan, rate, time, unit].forEach(x => { x.oninput = emi; });
      [amount, tax, own, way, place].forEach(x => { x.oninput = gst; });
      root.append(h('div', { className: 'cols' },
        stack(h('h3', {}, 'Loan EMI'), field('Loan amount in ₹', loan), field('Interest rate, % a year', rate), h('div', { className: 'pair' }, field('Time', time), field('In', unit)), out, table),
        stack(h('h3', {}, 'GST'), field('Amount in ₹', amount), field('GST rate', tax), ownBox, field('Work out', way), field('Buyer is in', place), res)));
      emi(); gst();
    }
  });

  add('attendance', {
    cat: 'student', icon: 'M4 5h16v16H4zM4 9h16M8 3v4M16 3v4M8.500 15l2.500 2.500 4.500-5'.replaceAll('.500', '.5'), words: 'class bunk miss leave college school percentage 75 percent subject',
    tab: 'Attendance', name: 'Attendance calculator', blurb: 'See how many classes you can miss and stay above 75%.',
    tip: 'Some colleges count each subject on its own and others count the total, so check both. What you type stays in this browser.',
    panel(root) {
      const d = { need: 75, rows: [['', '', '']], ...keep.get('attendance') }, list = h('div', { className: 'stack' }), total = h('p', { className: 'result big', role: 'status' });
      const word = n => `${n} ${n === 1 ? 'class' : 'classes'}`;
      // Whole numbers only, so 75% of 40 is never 29.999.
      const tell = (a, n) => {
        if (!(n > 0) || !(a >= 0)) return '';
        if (a > n) return 'You cannot have attended more classes than were held.';
        const now = `${(a / n * 100).toFixed(1).replace('.0', '')}% now. `, t = d.need;
        if (100 * a >= t * n) { const miss = Math.floor((100 * a - t * n) / t); return now + (miss ? `You can miss the next ${word(miss)}.` : 'You cannot miss the next class.'); }
        return now + (t >= 100 ? 'You cannot get back to 100%.' : `Attend the next ${word(Math.ceil((t * n - 100 * a) / (100 - t)))} in a row to reach ${t}%.`);
      };
      const goal = num(d.need, { min: 1, max: 100, step: 1 });
      const show = () => {
        keep.set('attendance', d);
        let A = 0, N = 0;
        d.rows.forEach((r, i) => { const [a, n] = [+r[1], +r[2]], out = list.children[i].querySelector('.says'); out.textContent = r[1] === '' || r[2] === '' ? 'Fill in both numbers.' : tell(a, n); out.classList.toggle('low', n > 0 && 100 * a < d.need * n); if (r[1] !== '' && n > 0 && a <= n) { A += a; N += n; } });
        total.textContent = N ? (d.rows.length > 1 ? 'All together: ' : '') + tell(A, N) : 'Type how many classes you attended and how many were held.';
      };
      const draw = () => {
        list.replaceChildren(...d.rows.map((r, i) => h('div', { className: 'entry' }, field('Subject (optional)', input({ value: r[0], oninput: e => { r[0] = e.target.value; keep.set('attendance', d); } })),
          h('div', { className: 'pair' }, ...[['Classes attended', 1], ['Classes held', 2]].map(([l, k]) => field(l, num(r[k], { min: 0, step: 1, inputmode: 'numeric', oninput: e => { r[k] = e.target.value; show(); } })))), h('p', { className: 'says' }), d.rows.length > 1 && button('Remove', () => { d.rows.splice(i, 1); draw(); }))));
        show();
      };
      goal.oninput = () => { const v = val(goal); if (v >= 1 && v <= 100) { d.need = v; show(); } };
      root.append(h('div', { className: 'cols wide' }, stack(list, row(button('Add a subject', () => { d.rows.push(['', '', '']); draw(); }))), stack(field('Attendance you need, in %', goal), total)));
      draw();
    }
  });

  /* ---------- invoice ---------- */

  const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TENS = '- - twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
  const words = n => n < 20 ? ONES[n] : n < 100 ? TENS[n / 10 | 0] + (n % 10 ? `-${ONES[n % 10]}` : '') : n < 1000 ? `${ONES[n / 100 | 0]} hundred${n % 100 ? ` ${words(n % 100)}` : ''}` : (([size, name]) => `${words(Math.floor(n / size))} ${name}${n % size ? ` ${words(n % size)}` : ''}`)(n >= 1e7 ? [1e7, 'crore'] : n >= 1e5 ? [1e5, 'lakh'] : [1000, 'thousand']);
  const inWords = x => { const p = Math.round(x * 100), r = Math.floor(p / 100), t = `${words(r)} rupees${p % 100 ? ` and ${words(p % 100)} paise` : ''} only`; return t[0].toUpperCase() + t.slice(1); };
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const nice = t => t ? new Date(`${t}T00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

  add('invoice', {
    cat: 'everyday', icon: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 15.500h3'.replaceAll('.500', '.5'), words: 'bill receipt gst business shop freelance quotation payment maker',
    tab: 'Invoice', name: 'Invoice maker', blurb: 'Fill in a form and save a neat bill as a PDF, with or without GST.',
    tip: 'What you type stays in this browser, so your own details are there next time. If you are registered for GST, check that the invoice has everything your accountant needs.',
    panel(root) {
      const blank = () => ({ title: 'Invoice', no: '1', date: iso(new Date()), due: '', from: '', fromMore: '', gstin: '', to: '', toMore: '', toGstin: '', gst: true, state: 'in', items: [['', '1', '', '18', '']], less: '', note: '' });
      const d = { ...blank(), ...keep.get('invoice') }, form = stack(), paper = h('div', { className: 'paper bill' });
      const sums = () => {
        const list = d.items.filter(x => x[0].trim() || +x[2]).map(x => { const net = Math.round((+x[1] || 0) * (+x[2] || 0) * 100) / 100; return { name: x[0].trim() || 'Item', qty: +x[1] || 0, rate: +x[2] || 0, tax: d.gst ? +x[3] || 0 : 0, hsn: x[4], net }; });
        const net = list.reduce((n, x) => n + x.net, 0), less = Math.min(net, Math.max(0, +d.less || 0)), k = net ? 1 - less / net : 1, tax = Math.round(list.reduce((n, x) => n + x.net * k * x.tax / 100, 0) * 100) / 100, half = Math.round(tax * 50) / 100;
        const lines = [['Subtotal', net]];
        if (less) lines.push(['Discount', -less]);
        if (d.gst) lines.push(...d.state === 'in' ? [['CGST', half], ['SGST', Math.round((tax - half) * 100) / 100]] : [['IGST', tax]]);
        return { list, lines, total: Math.round((net - less + tax) * 100) / 100, hsn: d.gst && list.some(x => x.hsn.trim()) };
      };
      const show = () => {
        keep.set('invoice', d);
        const s = sums(), who = (label, name, more, id) => h('div', {}, h('small', {}, label), h('b', {}, name || '…'), more.split('\n').map(x => h('span', {}, x)), id && d.gst && h('span', {}, `GSTIN ${id}`));
        paper.replaceChildren(h('div', { className: 'heads' }, h('h2', {}, d.title || 'Invoice'), h('div', {}, d.no && h('span', {}, `No. ${d.no}`), h('span', {}, nice(d.date)), d.due && h('span', {}, `Due ${nice(d.due)}`))),
          h('div', { className: 'heads' }, who('From', d.from, d.fromMore, d.gstin), who('Bill to', d.to, d.toMore, d.toGstin)),
          h('table', {}, h('thead', {}, h('tr', {}, ['Item', 'Qty', 'Rate', 'Amount'].map(x => h('th', {}, x)))), h('tbody', {}, s.list.map(x => h('tr', {}, h('td', {}, x.name, d.gst && h('small', {}, `GST ${x.tax}%${x.hsn.trim() ? `, HSN/SAC ${x.hsn}` : ''}`)), [String(x.qty), money(x.rate), money(x.net)].map(v => h('td', {}, v)))))),
          h('div', { className: 'sums' }, s.lines.map(([k, v]) => h('p', {}, h('span', {}, k), h('span', {}, money(v)))), h('p', { className: 'all' }, h('span', {}, 'Total'), h('span', {}, `₹${money(s.total)}`))), s.total > 0 && h('p', { className: 'fine' }, inWords(s.total)), d.note.trim() && h('p', { className: 'fine' }, d.note));
      };
      const bind = (k, props = {}, big) => (big ? area : input)({ value: d[k], ...big && { rows: 2 }, ...props, oninput: e => { d[k] = e.target.value; show(); } });
      function draw() {
        const gst = check('Charge GST', d.gst), state = select([['in', 'Same state: CGST and SGST'], ['out', 'Another state: IGST']], d.state);
        gst.box.onchange = () => { d.gst = gst.box.checked; draw(); };
        state.onchange = () => { d.state = state.value; show(); };
        const cell = (x, j, label, props) => field(label, (props?.type === 'number' ? num : input)(props?.type === 'number' ? x[j] : { value: x[j], oninput: e => { x[j] = e.target.value; show(); } }, { ...props, oninput: e => { x[j] = e.target.value; show(); } }));
        form.replaceChildren(
          h('div', { className: 'pair' }, field('Heading', bind('title'), 'Or "Bill", "Receipt", "Quotation"'), field('Number', bind('no'))),
          h('div', { className: 'pair' }, field('Date', bind('date', { type: 'date' })), field('Pay by (optional)', bind('due', { type: 'date' }))),
          h('fieldset', { className: 'set' }, h('legend', {}, 'From'), field('Your name or business', bind('from')), field('Address and phone', bind('fromMore', {}, true)), d.gst && field('Your GSTIN', bind('gstin'))),
          h('fieldset', { className: 'set' }, h('legend', {}, 'Bill to'), field('Customer', bind('to')), field('Address and phone', bind('toMore', {}, true)), d.gst && field('Their GSTIN (optional)', bind('toGstin'))),
          gst.el, d.gst && field('Customer is in', state),
          h('fieldset', { className: 'set' }, h('legend', {}, 'Items'), ...d.items.map((x, i) => h('div', { className: 'entry' }, cell(x, 0, 'Item or work'), h('div', { className: 'pair' }, cell(x, 1, 'Quantity', { type: 'number', min: 0 }), cell(x, 2, 'Rate in ₹', { type: 'number', min: 0 })), d.gst && h('div', { className: 'pair' }, cell(x, 3, 'GST in %', { type: 'number', min: 0, max: 100 }), cell(x, 4, 'HSN/SAC (optional)')), d.items.length > 1 && button('Remove', () => { d.items.splice(i, 1); draw(); }))),
            button('Add item', () => { d.items.push(['', '1', '', d.items.at(-1)?.[3] || '18', '']); draw(); })),
          field('Discount in ₹ (optional)', num(d.less, { min: 0, oninput: e => { d.less = e.target.value; show(); } })), field('Note (optional)', bind('note', { placeholder: 'UPI ID, bank details or thanks' }, true)));
        show();
      }
      async function pdf() {
        const s = sums();
        if (!s.list.length) throw new Error('Add an item first');
        await need('pdf');
        const { PDFDocument, StandardFonts, rgb } = PDFLib, doc = await PDFDocument.create(), reg = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold), ok = new Set(reg.getCharacterSet());
        const L = 48, R = 547, dark = rgb(.1, .11, .13), grey = rgb(.4, .42, .45), main = rgb(.08, .1, .12);
        let p, y;
        const page = () => { p = doc.addPage([595.28, 841.89]); y = 790; };
        page();
        // The PDF's own font only has Latin letters. Other scripts are drawn as small pictures.
        const plain = t => [...t].every(c => ok.has(c.codePointAt(0))), FACE = '"Noto Sans Devanagari", "Noto Sans Bengali", Figtree, sans-serif';
        const rule = newCanvas(1, 1).getContext('2d');
        const wide = (t, z, f) => { if (plain(t)) return f.widthOfTextAtSize(t, z); rule.font = `${f === bold ? 700 : 400} ${z * 4}px ${FACE}`; return rule.measureText(t).width / 4; };
        async function text(t, x, yy, { z = 10, f = reg, c = dark, right } = {}) {
          t = String(t).replace(/[\t\r]/g, ' ');
          if (!t.trim()) return;
          const w = wide(t, z, f), X = right ? x - w : x;
          if (plain(t)) return p.drawText(t, { x: X, y: yy, size: z, font: f, color: c });
          const k = 4, can = newCanvas(w * k + 8, z * k * 1.9), g = can.getContext('2d');
          g.font = `${f === bold ? 700 : 400} ${z * k}px ${FACE}`; g.textBaseline = 'alphabetic';
          g.fillStyle = `rgb(${[c.red, c.green, c.blue].map(v => Math.round(v * 255))})`;
          g.fillText(t, 2, z * k * 1.3);
          const img = await doc.embedPng(new Uint8Array(await (await toBlob(can, 'image/png')).arrayBuffer()));
          p.drawImage(img, { x: X - 2 / k, y: yy - z * .6, width: can.width / k, height: can.height / k });
        }
        const wrap = (t, w, z, f) => t.split('\n').flatMap(para => {
          const out = []; let line = '';
          for (let word of para.split(/\s+/).filter(Boolean)) {
            while (wide(word, z, f) > w) { let n = word.length; while (n > 1 && wide(word.slice(0, n), z, f) > w) n--; if (line) { out.push(line); line = ''; } out.push(word.slice(0, n)); word = word.slice(n); }
            const next = line ? `${line} ${word}` : word;
            if (line && wide(next, z, f) > w) { out.push(line); line = word; } else line = next;
          }
          if (line) out.push(line);
          return out;
        });
        const line = (yy, c = rgb(.85, .86, .88)) => p.drawLine({ start: { x: L, y: yy }, end: { x: R, y: yy }, thickness: .8, color: c });
        await text(d.title || 'Invoice', L, y - 14, { z: 26, f: bold, c: main });
        let q = y - 2;
        for (const t of [d.no && `No. ${d.no}`, nice(d.date), d.due && `Due ${nice(d.due)}`].filter(Boolean)) { await text(t, R, q, { right: true }); q -= 15; }
        y -= 62;
        const top = y;
        let low = y;
        for (const [x, label, name, more, id] of [[L, 'FROM', d.from, d.fromMore, d.gstin], [310, 'BILL TO', d.to, d.toMore, d.toGstin]]) {
          let v = top;
          await text(label, x, v, { z: 8.5, c: grey }); v -= 16;
          for (const t of wrap(name, 235, 12, bold)) { await text(t, x, v, { z: 12, f: bold }); v -= 16; }
          for (const t of wrap(more, 235, 10, reg)) { await text(t, x, v, { c: grey }); v -= 14; }
          if (d.gst && id.trim()) { await text(`GSTIN ${id.trim()}`, x, v); v -= 14; }
          low = Math.min(low, v);
        }
        y = low - 20;
        const col = { hsn: s.hsn ? 330 : 0, qty: d.gst ? 368 : 400, rate: d.gst ? 438 : 470, tax: d.gst ? 474 : 0, amount: R }, nameW = (s.hsn ? 270 : col.qty - 40) - L;
        const head = async () => { await text('Item', L, y, { f: bold }); if (s.hsn) await text('HSN/SAC', col.hsn, y, { f: bold, right: true }); await text('Qty', col.qty, y, { f: bold, right: true }); await text('Rate', col.rate, y, { f: bold, right: true }); if (d.gst) await text('GST', col.tax, y, { f: bold, right: true }); await text('Amount', R, y, { f: bold, right: true }); line(y - 8, dark); y -= 24; };
        await head();
        for (const x of s.list) {
          const names = wrap(x.name, nameW, 10, reg);
          if (y - names.length * 14 < 60) { page(); await head(); }
          if (s.hsn) await text(x.hsn, col.hsn, y, { right: true });
          await text(String(x.qty), col.qty, y, { right: true }); await text(money(x.rate), col.rate, y, { right: true });
          if (d.gst) await text(`${x.tax}%`, col.tax, y, { right: true });
          await text(money(x.net), R, y, { right: true });
          for (const t of names) { await text(t, L, y); y -= 14; }
          line(y + 3); y -= 12;
        }
        if (y < 190) page();
        y -= 6;
        for (const [k, v] of s.lines) { await text(k, 400, y, { c: grey }); await text(money(v), R, y, { right: true }); y -= 17; }
        y -= 6;
        await text('Total', 400, y, { z: 13, f: bold }); await text(`Rs. ${money(s.total)}`, R, y, { z: 13, f: bold, right: true }); y -= 26;
        for (const t of wrap(inWords(s.total), R - L, 9.5, reg)) { await text(t, L, y, { z: 9.5, c: grey }); y -= 14; }
        if (d.note.trim()) { y -= 10; for (const t of wrap(d.note, R - L, 10, reg)) { if (y < 50) page(); await text(t, L, y); y -= 15; } }
        doc.setTitle(`${d.title || 'Invoice'} ${d.no}`);
        return [`${(d.title || 'invoice').toLowerCase()}-${d.no || 1}.pdf`.replace(/[^\p{L}\p{M}\p{N}.-]+/gu, '-'), pdfBlob(await doc.save())];
      }
      root.append(h('div', { className: 'cols wide' }, form, h('div', { className: 'stack side' }, paper, row(saver('Save PDF', pdf), button('New invoice', () => { const next = String(+d.no + 1); Object.assign(d, { ...blank(), title: d.title, from: d.from, fromMore: d.fromMore, gstin: d.gstin, gst: d.gst, note: d.note, no: next === 'NaN' ? '' : next }); draw(); })), h('p', { className: 'soft' }, 'New invoice keeps your own details and moves to the next number.'))));
      draw();
    }
  });
}
