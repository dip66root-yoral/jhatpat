/* Student, everyday and developer tools. Each one fills an empty panel with its own controls. */
{
  const { h, kb, clamp, save, keep, newCanvas, toBlob, tools, need, pdfBlob } = J;
  const NS = 'http://www.w3.org/2000/svg';

  const { field, input, num, area, select, button, cols, stack, row, check, flash, copy, copyButton, saver } = J.ui;
  const fig = (value, label) => h('div', { className: 'fig' }, h('strong', {}, value), h('span', {}, label));
  const tidy = n => !isFinite(n) ? '0' : Math.abs(n) >= 1e12 || (n && Math.abs(n) < 1e-6) ? n.toExponential(6) : n.toLocaleString('en-IN', { maximumFractionDigits: Math.abs(n) < 1 ? 8 : 4 });
  const add = (id, t) => { tools[id] = { mode: 'panel', ...t }; };

  /* ---------- student ---------- */
  add('cgpa', {
    cat: 'student', icon: 'M5 3h14v18H5zM8 7h8M8 12h2M14 12h2M8 16h2M14 16h2', words: 'sgpa grade gpa percentage marks calculator semester credit',
    tab: 'CGPA', name: 'CGPA calculator', blurb: 'Work out SGPA, CGPA and percentage.',
    tip: 'Universities turn CGPA into a percentage in different ways. Check your own rule on your marksheet or your university website before you put it on a form.',
    panel(root) {
      const FORM = { a: ['CGPA × 9.5', x => x * 9.5], b: ['(CGPA − 0.75) × 10', x => (x - .75) * 10], c: ['CGPA × 10', x => x * 10] };
      const start = { sem: [['Semester 1', 8.2, 20], ['Semester 2', 7.9, 22]], sub: [['Maths', 9, 4], ['Physics', 8, 3], ['Programming lab', 10, 2]] };
      const st = { mode: 'sem', rule: 'a', ...start, ...keep.get('cgpa') };
      const mode = select([['sem', 'CGPA from semesters'], ['sub', 'SGPA from subjects']], st.mode), rule = select(Object.entries(FORM).map(([k, v]) => [k, v[0]]), st.rule);
      const list = h('div', { className: 'rows' }), out = h('div', { className: 'figs' });
      const show = () => {
        keep.set('cgpa', st);
        const r = st[st.mode].filter(x => +x[2] > 0 && x[1] !== ''), credits = r.reduce((n, x) => n + +x[2], 0), g = credits ? r.reduce((n, x) => n + x[1] * x[2], 0) / credits : 0;
        out.replaceChildren(fig(g.toFixed(2), st.mode === 'sem' ? 'CGPA' : 'SGPA'), fig(`${Math.max(0, FORM[st.rule][1](g)).toFixed(1)}%`, 'Percentage'), fig(tidy(credits), 'Credits'));
      };
      const draw = () => {
        list.replaceChildren(h('div', { className: 'gp head' }, h('span', {}, st.mode === 'sem' ? 'Semester' : 'Subject'), h('span', {}, st.mode === 'sem' ? 'SGPA' : 'Grade point'), h('span', {}, 'Credits'), h('span')),
          ...st[st.mode].map((x, i) => h('div', { className: 'gp' },
            input({ value: x[0], ariaLabel: 'Name', oninput: e => { x[0] = e.target.value; show(); } }),
            num(x[1], { min: 0, max: 10, ariaLabel: 'Points out of 10', oninput: e => { x[1] = e.target.value; show(); } }),
            num(x[2], { min: 0, max: 60, ariaLabel: 'Credits', oninput: e => { x[2] = e.target.value; show(); } }),
            h('button', { type: 'button', className: 'x', ariaLabel: `Remove ${x[0] || 'row'}`, onclick: () => { st[st.mode].splice(i, 1); draw(); } }, '×'))));
        show();
      };
      mode.onchange = () => { st.mode = mode.value; draw(); };
      rule.onchange = () => { st.rule = rule.value; show(); };
      root.append(cols(
        stack(field('Calculate', mode), list, row(button('Add a row', () => { st[st.mode].push([st.mode === 'sem' ? `Semester ${st.sem.length + 1}` : '', '', st.mode === 'sem' ? 20 : 3]); draw(); }), button('Clear all', () => { st[st.mode] = [['', '', '']]; draw(); }))),
        stack(out, field('Percentage rule', rule), h('p', { className: 'soft' }, 'The first rows are examples. Your entries stay in this browser.'))));
      draw();
    }
  });

  add('resume', {
    cat: 'student', icon: 'M5 3h14v18H5zM8 7h3v3H8zM13 7h3M13 10h3M8 14h8M8 17h8', words: 'cv biodata job internship placement maker builder',
    tab: 'Resume', name: 'Resume builder', blurb: 'Fill in a form and save a clean one-page PDF.',
    tip: 'Start each point with what you did and add a number where you can, such as "Built a quiz site used by 120 classmates". The PDF has real text, so hiring software can read it.',
    panel(root) {
      const blank = { name: '', role: '', phone: '', email: '', city: '', links: '', about: '', skills: '', edu: [['', '', '', '']], work: [], proj: [['', '', '', '']] };
      const demo = { name: 'Your Name', role: 'B.Tech student, Computer Science', phone: '00000 00000', email: 'you@example.com', city: 'Your city', links: 'github.com/yourname', about: 'Second-year student who enjoys building useful websites. Looking for a summer internship in web development.', skills: 'HTML, CSS, JavaScript, Python, Git', edu: [['B.Tech, Computer Science', 'Your college', '2024 to 2028', 'CGPA 8.1']], work: [], proj: [['Tools website', 'HTML, CSS, JavaScript', '2026', 'Built a site where people can edit files in the browser\nMade it work on phones as well as laptops']] };
      const d = { ...demo, ...keep.get('resume') };
      const page = h('div', { className: 'paper' }), form = h('div', { className: 'stack' });
      const SECT = { edu: ['Education', ['Degree or class', 'College or school', 'Years', 'Marks or notes']], work: ['Experience', ['Role', 'Company', 'Dates', 'What you did, one point per line']], proj: ['Projects', ['Project', 'Made with', 'Year', 'What it does, one point per line']] };
      const filled = k => d[k].filter(x => x.some(v => v.trim()));
      const contact = () => [d.phone, d.email, d.city, d.links].map(x => x.trim()).filter(Boolean).join('  |  ');
      const show = () => {
        keep.set('resume', d);
        const sec = (t, ...k) => [h('h3', {}, t), ...k];
        page.replaceChildren(...[h('h2', {}, d.name || 'Your name'), d.role && h('p', {}, d.role), contact() && h('p', { className: 'fine' }, contact()),
          d.about.trim() && sec('About', h('p', {}, d.about)),
          ...Object.entries(SECT).map(([k, [t]]) => filled(k).length && sec(t, ...filled(k).map(([a, b, c, n]) => h('div', { className: 'job' }, h('div', {}, h('b', {}, a), h('span', {}, c)), b && h('i', {}, b), n.trim() && (n.includes('\n') || k !== 'edu' ? h('ul', {}, n.split('\n').filter(x => x.trim()).map(x => h('li', {}, x))) : h('p', {}, n)))))),
          d.skills.trim() && sec('Skills', h('p', {}, d.skills))].flat().filter(Boolean));
      };
      const bind = (k, props = {}, big) => (big ? area : input)({ value: d[k], rows: 3, spellcheck: true, ...props, oninput: e => { d[k] = e.target.value; show(); } });
      const draw = () => {
        form.replaceChildren(
          h('div', { className: 'pair' }, field('Full name', bind('name', { autocomplete: 'name' })), field('Headline', bind('role'))),
          h('div', { className: 'pair' }, field('Phone', bind('phone', { type: 'tel', autocomplete: 'tel' })), field('Email', bind('email', { type: 'email', autocomplete: 'email' }))),
          h('div', { className: 'pair' }, field('City', bind('city')), field('Links', bind('links'), 'GitHub, LinkedIn or your site')),
          field('About you', bind('about', {}, true)),
          ...Object.entries(SECT).map(([k, [t, labels]]) => h('fieldset', { className: 'set' }, h('legend', {}, t),
            ...d[k].map((x, i) => h('div', { className: 'entry' },
              h('div', { className: 'pair' }, ...[0, 1].map(j => field(labels[j], input({ value: x[j], oninput: e => { x[j] = e.target.value; show(); } })))),
              field(labels[2], input({ value: x[2], oninput: e => { x[2] = e.target.value; show(); } })),
              field(labels[3], area({ value: x[3], rows: k === 'edu' ? 1 : 3, spellcheck: true, oninput: e => { x[3] = e.target.value; show(); } })),
              button('Remove', () => { d[k].splice(i, 1); draw(); }))),
            button(`Add ${t.toLowerCase()}`, () => { d[k].push(['', '', '', '']); draw(); }))),
          field('Skills', bind('skills', {}, true), 'Separate them with commas'));
        show();
      };
      async function pdf() {
        await need('pdf');
        const { PDFDocument, StandardFonts, rgb } = PDFLib, doc = await PDFDocument.create();
        const [reg, bold, ital] = await Promise.all([StandardFonts.Helvetica, StandardFonts.HelveticaBold, StandardFonts.HelveticaOblique].map(f => doc.embedFont(f)));
        const ok = new Set(reg.getCharacterSet()), clean = t => [...t.replace(/₹\s?/g, 'Rs. ')].filter(c => ok.has(c.codePointAt(0))).join('');
        const all = JSON.stringify(d);
        if (/[\u0900-\u0dff]/.test(all)) throw new Error('Please use English letters. Other scripts do not work in this PDF yet.');
        const L = 50, R = 545, dark = rgb(.1, .12, .14), grey = rgb(.36, .39, .43), green = rgb(.05, .42, .34);
        let p = doc.addPage([595, 842]), y = 790;
        const room = n => { if (y - n < 46) { p = doc.addPage([595, 842]); y = 790; } };
        const write = (t, { f = reg, s = 10.5, c = dark, x = L, w = R - x, gap = 1.42 } = {}) => {
          for (const para of clean(t).split('\n')) {
            let line = '';
            const put = () => { room(s * gap); p.drawText(line, { x, y: y - s, size: s, font: f, color: c }); y -= s * gap; line = ''; };
            for (let word of para.split(/\s+/).filter(Boolean)) {
              while (f.widthOfTextAtSize(word, s) > w) { let n = word.length; while (f.widthOfTextAtSize(word.slice(0, n), s) > w) n--; if (line) put(); line = word.slice(0, n); word = word.slice(n); put(); }
              if (line && f.widthOfTextAtSize(`${line} ${word}`, s) > w) put();
              line = line ? `${line} ${word}` : word;
            }
            if (line) put();
          }
        };
        const head = t => { room(60); y -= 12; write(t, { f: bold, s: 12, c: green }); p.drawLine({ start: { x: L, y: y - 1 }, end: { x: R, y: y - 1 }, thickness: .7, color: rgb(.78, .82, .82) }); y -= 7; };
        write(d.name || 'Your name', { f: bold, s: 25, gap: 1.2 });
        if (d.role.trim()) write(d.role, { s: 12, c: grey });
        if (contact()) write(contact(), { s: 9.5, c: grey });
        if (d.about.trim()) { head('About'); write(d.about); }
        for (const [k, [t]] of Object.entries(SECT)) {
          if (!filled(k).length) continue;
          head(t);
          for (const [a, b, c, n] of filled(k)) {
            room(44);
            const when = clean(c), ww = reg.widthOfTextAtSize(when, 9.5), top = y, on = p;
            write(a || ' ', { f: bold, s: 11, w: R - L - ww - 14 });
            if (when) on.drawText(when, { x: R - ww, y: top - 10.5, size: 9.5, font: reg, color: grey });
            if (b.trim()) write(b, { f: ital, s: 10, c: grey });
            for (const point of n.split('\n').filter(x => x.trim())) {
              if (k === 'edu') { write(point); continue; }
              room(16);
              p.drawText('•', { x: L + 3, y: y - 10.5, size: 10.5, font: reg, color: dark });
              write(point, { x: L + 15 });
            }
            y -= 6;
          }
        }
        if (d.skills.trim()) { head('Skills'); write(d.skills); }
        doc.setTitle(`${clean(d.name)} resume`);
        return [`${clean(d.name).trim().replace(/\s+/g, '-') || 'my'}-resume.pdf`, pdfBlob(await doc.save())];
      }
      const wipe = button('Clear all', () => { Object.assign(d, structuredClone(blank)); keep.drop('resume'); draw(); });
      root.append(h('div', { className: 'cols wide' }, form, h('div', { className: 'stack side' }, page, row(saver('Save PDF', pdf), wipe), h('p', { className: 'soft' }, 'The details shown at first are examples. What you type stays in this browser.'))));
      draw();
    }
  });

  const names = t => t.split(/;|\n/).map(x => x.trim()).filter(Boolean).map(x => { if (x.includes(',')) { const [l, f] = x.split(',').map(y => y.trim()); return { l, f: f || '' }; } const p = x.split(/\s+/); return { l: p.pop(), f: p.join(' ') }; });
  const ini = f => f.split(/[\s.]+/).filter(Boolean).map(x => `${x[0].toUpperCase()}.`).join(' ');
  function cite(style, type, v) {
    const a = names(v.authors), T = v.title.trim(), out = [], put = (t, i) => t && out.push([t, i]);
    const end = t => /[.?!]$/.test(t) ? t : `${t}.`;
    const long = v.seen && new Date(`${v.seen}T00:00`), MON = long && long.toLocaleString('en', { month: 'long' }), url = v.url.trim();
    if (style === 'apa') {
      const n = a.map(x => x.f ? `${x.l}, ${ini(x.f)}` : x.l), who = n.length > 1 ? `${n.slice(0, -1).join(', ')}, & ${n.at(-1)}` : n[0] || '', year = `(${v.year || 'n.d.'}). `;
      if (who) { put(`${end(who)} ${year}`); type === 'journal' ? put(`${end(T)} `) : (put(T, 1), put(type === 'book' && v.edition ? ` (${v.edition} ed.). ` : /[.?!]$/.test(T) ? ' ' : '. ')); }
      else { type === 'journal' ? put(`${end(T)} `) : (put(T, 1), put('. ')); put(year); }
      if (type === 'web' && v.source) put(`${end(v.source)} `);
      if (type === 'book' && v.source) put(`${end(v.source)} `);
      if (type === 'journal') { put(v.source, 1); if (v.volume) { put(', '); put(v.volume, 1); } if (v.issue) put(`(${v.issue})`); if (v.pages) put(`, ${v.pages}`); put('. '); }
      put(url);
    } else if (style === 'mla') {
      const who = !a.length ? '' : a.length === 1 ? [a[0].l, a[0].f].filter(Boolean).join(', ') : a.length === 2 ? `${[a[0].l, a[0].f].filter(Boolean).join(', ')}, and ${`${a[1].f} ${a[1].l}`.trim()}` : `${[a[0].l, a[0].f].filter(Boolean).join(', ')}, et al`;
      if (who) put(`${end(who)} `);
      if (type === 'book') { put(T, 1); put('. '); if (v.edition) put(`${v.edition} ed., `); put([v.source, v.year].filter(Boolean).join(', ')); put('.'); }
      else {
        put(`“${end(T)}” `); put(v.source, 1);
        const rest = type === 'journal' ? [v.volume && `vol. ${v.volume}`, v.issue && `no. ${v.issue}`, v.year, v.pages && `pp. ${v.pages}`] : [v.year];
        put([v.source ? '' : null, ...rest, url.replace(/^https?:\/\//, '')].filter((x, i) => x || (i === 0 && x === '')).join(', ')); put('.');
        if (type === 'web' && long) put(` Accessed ${long.getDate()} ${MON} ${long.getFullYear()}.`);
      }
    } else {
      const n = a.map(x => `${ini(x.f)} ${x.l}`.trim()), who = n.length > 6 ? `${n[0]} et al.` : n.length > 2 ? `${n.slice(0, -1).join(', ')}, and ${n.at(-1)}` : n.join(' and ');
      if (who) put(`${who}, `);
      if (type === 'book') { put(T, 1); put(v.edition ? `, ${v.edition} ed. ` : '. '); put(`${[v.source, v.year].filter(Boolean).join(', ')}.`); }
      else if (type === 'journal') { put(`“${T},” `); put(v.source, 1); put(`${[v.volume && `, vol. ${v.volume}`, v.issue && `, no. ${v.issue}`, v.pages && `, pp. ${v.pages}`, v.year && `, ${v.year}`].filter(Boolean).join('')}.`); if (url) put(` [Online]. Available: ${url}`); }
      else { put(`“${end(T)}” `); if (v.source) put(`${end(v.source)} `); if (url) put(`Accessed: ${long ? `${MON.slice(0, 3)}. ${long.getDate()}, ${long.getFullYear()}` : 'n.d.'}. [Online]. Available: ${url}`); }
    }
    return out.filter(x => x[0]);
  }
  const isoToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  add('citations', {
    cat: 'student', icon: 'M9 6H5v6h4V6zM9 12c0 3-1 5-4 6M19 6h-4v6h4V6zM19 12c0 3-1 5-4 6', words: 'reference bibliography apa mla ieee source project report',
    tab: 'Citations', name: 'Citation generator', blurb: 'Make references in APA, MLA or IEEE style.',
    tip: 'IEEE is common in engineering, APA in science and social studies, and MLA in languages. Colleges often add their own small rules, so compare one entry with your guide.',
    panel(root) {
      const v = { authors: 'Tim Berners-Lee', title: 'Information management: A proposal', source: 'CERN', year: '1989', url: 'https://www.w3.org/History/1989/proposal.html', seen: isoToday(), volume: '', issue: '', pages: '', edition: '' };
      const style = select([['apa', 'APA, 7th edition'], ['mla', 'MLA, 9th edition'], ['ieee', 'IEEE']]), type = select([['web', 'Website'], ['book', 'Book'], ['journal', 'Journal article']]);
      const box = h('div', { className: 'stack' }), out = h('p', { className: 'result' }), saved = [], list = h('ol', { className: 'refs' });
      const parts = () => cite(style.value, type.value, v), nodes = p => p.map(([t, i]) => i ? h('i', {}, t) : t), text = p => p.map(x => x[0]).join('');
      const html = p => { const d = h('div', {}, nodes(p)); return d.innerHTML; };
      const show = () => out.replaceChildren(...nodes(parts()));
      const draw = () => {
        const f = (k, label, hint, props) => field(label, input({ value: v[k], ...props, oninput: e => { v[k] = e.target.value; show(); } }), hint), t = type.value;
        box.replaceChildren(f('authors', 'Authors', 'Separate people with a semicolon'), f('title', 'Title'), f('source', { web: 'Website name', book: 'Publisher', journal: 'Journal name' }[t]),
          h('div', { className: 'pair' }, f('year', 'Year'), t === 'book' ? f('edition', 'Edition', 'Such as 2nd') : t === 'journal' ? f('pages', 'Pages') : f('seen', 'Date you read it', '', { type: 'date' })),
          ...t === 'journal' ? [h('div', { className: 'pair' }, f('volume', 'Volume'), f('issue', 'Issue'))] : [], ...t === 'book' ? [] : [f('url', t === 'journal' ? 'Link or DOI' : 'Link', '', { type: 'url' })]);
        show();
      };
      const refs = () => list.replaceChildren(...saved.map((p, i) => h('li', {}, h('span', {}, nodes(p)), h('button', { type: 'button', className: 'x', ariaLabel: 'Remove', onclick: () => { saved.splice(i, 1); refs(); } }, '×'))));
      style.onchange = show; type.onchange = draw;
      root.append(cols(stack(h('div', { className: 'pair' }, field('Style', style), field('Source', type)), box),
        stack(out, row(copyButton(() => text(parts()), 'Copy', () => html(parts())), button('Add to my list', () => { saved.push(parts()); refs(); })), list, copyButton(() => saved.map(text).join('\n'), 'Copy the whole list', () => saved.map(p => `<p>${html(p)}</p>`).join('')))));
      draw();
    }
  });

  add('word-counter', {
    cat: 'student', icon: 'M4 6h16M4 11h16M4 16h9M16 16l2 2 3-4', words: 'character letters essay count sentence reading time',
    tab: 'Word counter', name: 'Word counter', blurb: 'Count words, characters, sentences and reading time.',
    tip: 'Many forms limit characters, not words, and most count spaces too. Reading time assumes 200 words a minute.',
    panel(root) {
      const t = area({ rows: 12, spellcheck: true, placeholder: 'Type or paste your text here', ariaLabel: 'Your text' }), out = h('div', { className: 'figs' });
      const show = () => {
        const s = t.value, w = s.trim() ? s.trim().split(/\s+/).filter(x => /[\p{L}\p{N}]/u.test(x)).length : 0, chars = [...s].length, mins = w / 200;
        out.replaceChildren(fig(tidy(w), 'Words'), fig(tidy(chars), 'Characters'), fig(tidy([...s.replace(/\s/g, '')].length), 'Without spaces'), fig(tidy((s.match(/[^.!?।]+[.!?।]+|[^.!?।]+$/g) || []).filter(x => /[\p{L}\p{N}]/u.test(x)).length), 'Sentences'), fig(tidy(s.split(/\n+/).filter(x => x.trim()).length), 'Paragraphs'), fig(mins < 1 ? `${Math.ceil(mins * 60)} sec` : `${Math.round(mins)} min`, 'Reading time'));
      };
      t.oninput = show;
      root.append(stack(out, t, row(copyButton(() => t.value, 'Copy text'), button('Clear', () => { t.value = ''; show(); t.focus(); }))));
      show();
    }
  });

  const HANDS = { Kalam: 'Kalam, also Hindi', 'Patrick Hand': 'Neat', Caveat: 'Quick', 'Shadows Into Light': 'Light' };
  add('handwriting', {
    cat: 'student', icon: 'M4 20l4-1L20 7l-3-3L5 16zM14 7l3 3M13 20h7', words: 'assignment notes notebook ruled ink text to handwriting font',
    tab: 'Handwriting', name: 'Text to handwriting', blurb: 'Turn typed text into handwritten-looking pages.',
    tip: 'Good for cards, posters and your own notes. If your college asks for work written by hand, write that yourself.',
    panel(root) {
      const t = area({ rows: 10, spellcheck: true, value: 'Photosynthesis\n\nPlants use sunlight, water and carbon dioxide to make their own food. Oxygen is given out in the process.\n\nIt happens mostly in the leaves, inside tiny parts called chloroplasts.' });
      const hand = select(Object.entries(HANDS)), ink = select([['#1f3a93', 'Blue ink'], ['#1c1c22', 'Black ink'], ['#a02020', 'Red ink']]), paper = select([['ruled', 'Ruled page'], ['plain', 'Plain page'], ['grid', 'Square grid']]), size = h('input', { type: 'range', min: 24, max: 48, value: 34 });
      const view = h('div', { className: 'pages' }), info = h('p', { className: 'soft' });
      let pages = [], turn = 0;
      const css = h('link', { rel: 'stylesheet', href: `https://fonts.googleapis.com/css2?${Object.keys(HANDS).map(f => `family=${f.replaceAll(' ', '+')}`).join('&')}&display=swap` });
      document.head.append(css);
      const ready = new Promise(r => { css.onload = css.onerror = r; });
      const draw = async () => {
        const mine = ++turn, px = +size.value, face = `${px}px "${hand.value}", cursive`;
        await ready;
        await document.fonts.load(face, t.value || 'a').catch(() => {});
        if (mine !== turn) return;
        const W = 1240, H = 1754, lh = Math.round(px * 1.62), L = paper.value === 'ruled' ? 190 : 110, top = 190, per = Math.floor((H - top - 90) / lh);
        const m = newCanvas(1, 1).getContext('2d'); m.font = face;
        const lines = [];
        for (const para of t.value.split('\n')) {
          let line = '';
          for (let word of para.split(' ')) {
            while (m.measureText(word).width > W - L - 80) { let n = word.length; while (m.measureText(word.slice(0, n)).width > W - L - 80) n--; if (line) { lines.push(line); line = ''; } lines.push(word.slice(0, n)); word = word.slice(n); }
            const next = line ? `${line} ${word}` : word;
            if (m.measureText(next).width > W - L - 80) { lines.push(line); line = word; } else line = next;
          }
          lines.push(line);
        }
        let seed = 7;
        const wob = n => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647 - .5) * n; };
        pages = [];
        for (let p = 0; p < Math.min(40, Math.max(1, Math.ceil(lines.length / per))); p++) {
          const c = newCanvas(W, H), g = c.getContext('2d');
          g.fillStyle = '#fffefa'; g.fillRect(0, 0, W, H);
          g.lineWidth = 1.5; g.strokeStyle = '#b9cbe0';
          if (paper.value !== 'plain') for (let i = 0; i <= per; i++) { const y = top + i * lh + px * .28; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
          if (paper.value === 'grid') for (let x = lh; x < W; x += lh) { g.beginPath(); g.moveTo(x, top - lh + px * .28); g.lineTo(x, top + per * lh + px * .28); g.stroke(); }
          if (paper.value === 'ruled') { g.strokeStyle = '#e39a9a'; g.beginPath(); g.moveTo(150, 0); g.lineTo(150, H); g.stroke(); }
          g.font = face; g.fillStyle = ink.value;
          lines.slice(p * per, (p + 1) * per).forEach((line, i) => {
            let x = L + wob(8);
            for (const word of line.split(' ')) { g.save(); g.translate(x, top + i * lh + wob(4)); g.rotate(wob(.014)); g.fillText(word, 0, 0); g.restore(); x += m.measureText(`${word} `).width + wob(5); }
          });
          pages.push(c);
        }
        view.replaceChildren(...pages);
        info.textContent = J.plural(pages.length, 'page');
      };
      let wait;
      const later = () => { clearTimeout(wait); wait = setTimeout(draw, 250); };
      for (const e of [t, hand, ink, paper, size]) e.oninput = later;
      const pdf = async () => {
        await need('pdf');
        const doc = await PDFLib.PDFDocument.create();
        for (const c of pages) { const im = await doc.embedJpg(new Uint8Array(await (await toBlob(c, 'image/jpeg', .85)).arrayBuffer())); doc.addPage([595.28, 841.89]).drawImage(im, { x: 0, y: 0, width: 595.28, height: 841.89 }); }
        return ['handwritten.pdf', pdfBlob(await doc.save())];
      };
      const png = async () => { const r = await J.zipOr(await Promise.all(pages.map(async (c, i) => ({ name: `handwritten-${i + 1}.png`, blob: await toBlob(c, 'image/png') }))), 'handwritten'); return [r.name, r.blob]; };
      root.append(cols(stack(field('Your text', t), h('div', { className: 'pair' }, field('Handwriting', hand), field('Ink', ink)), h('div', { className: 'pair' }, field('Paper', paper), field('Size', size))), stack(view, info, row(saver('Save PDF', pdf), saver('Save pictures', png, 'quiet')))));
      draw();
    }
  });

  /* ---------- everyday ---------- */
  add('qr-code', {
    cat: 'everyday', icon: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM18 14h2M14 18v2', words: 'qr upi payment wifi link scan generator barcode',
    tab: 'QR code', name: 'QR code maker', blurb: 'For links, UPI payments, Wi-Fi and phone numbers.',
    tip: 'Scan the code with your own phone before you print it. For UPI, check that the right name appears in your payment app. These codes never expire.',
    async panel(root) {
      const KIND = {
        text: ['Link or text', [['text', 'Link or text', 'https://github.com']]],
        upi: ['UPI payment', [['pa', 'UPI ID', ''], ['pn', 'Name', ''], ['am', 'Amount in ₹ (optional)', '']]],
        wifi: ['Wi-Fi', [['ssid', 'Network name', ''], ['pass', 'Password', '']]],
        tel: ['Phone number', [['tel', 'Phone number', '']]]
      };
      const v = {}, kind = select(Object.entries(KIND).map(([k, x]) => [k, x[0]])), box = h('div', { className: 'stack' }), color = h('input', { type: 'color', value: '#111318' }), view = h('div', { className: 'qr' }), msg = h('p', { className: 'soft' });
      const esc = s => s.replace(/([\\;,:"])/g, '\\$1');
      const data = () => {
        const g = k => (v[k] || '').trim();
        if (kind.value === 'text') return v.text;
        if (kind.value === 'upi') return g('pa') && `upi://pay?pa=${encodeURIComponent(g('pa')).replace('%40', '@')}&pn=${encodeURIComponent(g('pn'))}${+g('am') ? `&am=${(+g('am')).toFixed(2)}` : ''}&cu=INR`;
        if (kind.value === 'wifi') return g('ssid') && (v.pass ? `WIFI:T:WPA;S:${esc(v.ssid)};P:${esc(v.pass)};;` : `WIFI:T:nopass;S:${esc(v.ssid)};;`);
        return g('tel') && `tel:${g('tel').replace(/[^\d+]/g, '')}`;
      };
      let code = null;
      const show = () => {
        const s = data();
        code = null;
        if (!s) { view.replaceChildren(h('p', {}, 'Fill in the details to see your code.')); msg.textContent = ''; return; }
        if (kind.value === 'upi' && !/^[\w.-]+@[\w.-]+$/.test(v.pa.trim())) { view.replaceChildren(h('p', {}, 'A UPI ID looks like name@bank.')); msg.textContent = ''; return; }
        try { code = qrcode(0, 'M'); code.addData(s, 'Byte'); code.make(); } catch { code = null; view.replaceChildren(h('p', {}, 'That is too much text for one QR code. Make it shorter.')); return; }
        const n = code.getModuleCount() + 8;
        let d = '';
        for (let r = 0; r < n - 8; r++) for (let c = 0; c < n - 8; c++) if (code.isDark(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`;
        const svg = document.createElementNS(NS, 'svg'), bg = document.createElementNS(NS, 'rect'), p = document.createElementNS(NS, 'path');
        svg.setAttribute('viewBox', `0 0 ${n} ${n}`); svg.setAttribute('xmlns', NS); svg.setAttribute('shape-rendering', 'crispEdges'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Your QR code');
        bg.setAttribute('width', n); bg.setAttribute('height', n); bg.setAttribute('fill', '#fff'); p.setAttribute('d', d); p.setAttribute('fill', color.value); p.setAttribute('stroke', 'none'); bg.setAttribute('stroke', 'none');
        svg.append(bg, p);
        view.replaceChildren(svg);
        const [r, g, b] = [1, 3, 5].map(i => parseInt(color.value.slice(i, i + 2), 16));
        msg.textContent = .3 * r + .59 * g + .11 * b > 140 ? 'This colour is light, so some phones may not scan it.' : '';
      };
      const draw = () => { box.replaceChildren(...KIND[kind.value][1].map(([k, l, def]) => { v[k] ??= def; const el = k === 'text' ? area({ value: v[k], rows: 3 }) : input({ value: v[k], ...k === 'am' ? { inputmode: 'decimal' } : k === 'tel' ? { type: 'tel' } : {} }); el.oninput = () => { v[k] = el.value; show(); }; return field(l, el); })); show(); };
      const png = async () => {
        if (!code) throw new Error('Fill in the details first');
        const n = code.getModuleCount(), k = Math.max(8, Math.ceil(1000 / (n + 8))), c = newCanvas((n + 8) * k, (n + 8) * k), g = c.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = color.value;
        for (let r = 0; r < n; r++) for (let q = 0; q < n; q++) if (code.isDark(r, q)) g.fillRect((q + 4) * k, (r + 4) * k, k, k);
        return ['qr-code.png', await toBlob(c, 'image/png')];
      };
      root.append(cols(stack(field('Make a code for', kind), box, field('Colour', color)), stack(view, msg, row(saver('Save picture', png), saver('Save SVG', async () => { if (!code) throw new Error('Fill in the details first'); return ['qr-code.svg', new Blob([view.innerHTML], { type: 'image/svg+xml' })]; }, 'quiet')))));
      await need('qr');
      qrcode.stringToBytes = s => [...new TextEncoder().encode(s)];
      kind.onchange = draw; color.oninput = show;
      draw();
    }
  });

  add('password', {
    cat: 'everyday', icon: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3M12 15v2', words: 'random strong secure generator passcode',
    tab: 'Password', name: 'Password maker', blurb: 'Make a strong random password.',
    tip: 'Use a different password for every account and keep them in a password manager. Nothing you make here is saved or sent anywhere.',
    panel(root) {
      const len = h('input', { type: 'range', min: 6, max: 40, value: 16 }), num = h('b', {}, '16'), out = h('output', { className: 'result code' }), how = h('p', { className: 'soft' });
      const sets = [['Capital letters', 'ABCDEFGHJKLMNPQRSTUVWXYZ', 'IO'], ['Small letters', 'abcdefghijkmnpqrstuvwxyz', 'lo'], ['Numbers', '23456789', '01'], ['Symbols', '!@#$%&*?-_+=', '']].map(([t, a, b]) => ({ ...check(t, true), a, b })), easy = check('Leave out look-alikes such as 0 and O', true);
      const rnd = n => { const lim = 2 ** 32 - 2 ** 32 % n, a = new Uint32Array(1); do crypto.getRandomValues(a); while (a[0] >= lim); return a[0] % n; };
      const make = () => {
        const on = sets.filter(s => s.box.checked).map(s => s.a + (easy.box.checked ? '' : s.b));
        num.textContent = len.value;
        if (!on.length) { out.textContent = ''; how.textContent = 'Tick at least one kind of character.'; return; }
        const all = on.join(''), p = on.map(s => s[rnd(s.length)]);
        while (p.length < +len.value) p.push(all[rnd(all.length)]);
        for (let i = p.length - 1; i > 0; i--) { const j = rnd(i + 1); [p[i], p[j]] = [p[j], p[i]]; }
        out.textContent = p.join('');
        const bits = len.value * Math.log2(all.length);
        how.textContent = bits < 50 ? 'Weak. Make it longer.' : bits < 75 ? 'Good for most accounts.' : 'Strong.';
      };
      for (const e of [len, easy.box, ...sets.map(s => s.box)]) e.oninput = make;
      root.append(cols(stack(field(h('span', {}, 'Length: ', num), len), ...sets.map(s => s.el), easy.el), stack(out, how, row(h('button', { type: 'button', className: 'go', onclick: e => copy(e.currentTarget, out.textContent) }, 'Copy'), button('Make another', make)))));
      make();
    }
  });

  const U = {
    Length: { mm: ['Millimetre', .001], cm: ['Centimetre', .01], m: ['Metre', 1], km: ['Kilometre', 1000], in: ['Inch', .0254], ft: ['Foot', .3048], yd: ['Yard', .9144], mi: ['Mile', 1609.344] },
    Weight: { mg: ['Milligram', 1e-6], g: ['Gram', .001], kg: ['Kilogram', 1], q: ['Quintal', 100], t: ['Tonne', 1000], oz: ['Ounce', .028349523125], lb: ['Pound', .45359237], tola: ['Tola', .0116638038] },
    Temperature: { c: ['Celsius'], f: ['Fahrenheit'], k: ['Kelvin'] },
    Area: { cm2: ['Square centimetre', 1e-4], m2: ['Square metre', 1], km2: ['Square kilometre', 1e6], ft2: ['Square foot', .09290304], yd2: ['Square yard (gaj)', .83612736], ac: ['Acre', 4046.8564224], ha: ['Hectare', 1e4] },
    Volume: { ml: ['Millilitre', .001], l: ['Litre', 1], m3: ['Cubic metre', 1000], tsp: ['Teaspoon (US)', .00492892159375], tbsp: ['Tablespoon (US)', .01478676478125], cup: ['Cup (US)', .2365882365], gal: ['Gallon (US)', 3.785411784] },
    Speed: { ms: ['Metres a second', 1], kmh: ['Kilometres an hour', 1 / 3.6], mph: ['Miles an hour', .44704], kn: ['Knot', 1852 / 3600] },
    Time: { s: ['Second', 1], min: ['Minute', 60], h: ['Hour', 3600], d: ['Day', 86400], w: ['Week', 604800], y: ['Year (365.25 days)', 31557600] },
    Data: { b: ['Bit', .125], B: ['Byte', 1], KB: ['Kilobyte (1000)', 1e3], MB: ['Megabyte (1000²)', 1e6], GB: ['Gigabyte (1000³)', 1e9], TB: ['Terabyte (1000⁴)', 1e12], KiB: ['Kibibyte (1024)', 1024], MiB: ['Mebibyte (1024²)', 1048576], GiB: ['Gibibyte (1024³)', 1073741824] },
    Pressure: { pa: ['Pascal', 1], kpa: ['Kilopascal', 1e3], bar: ['Bar', 1e5], atm: ['Atmosphere', 101325], psi: ['PSI', 6894.757293168], mmhg: ['mm of mercury', 133.322387415] },
    Energy: { j: ['Joule', 1], kj: ['Kilojoule', 1e3], cal: ['Calorie', 4.184], kcal: ['Kilocalorie', 4184], wh: ['Watt hour', 3600], kwh: ['Unit of electricity (kWh)', 3.6e6] }
  };
  const FIRST = { Length: ['ft', 'cm'], Weight: ['kg', 'lb'], Temperature: ['c', 'f'], Area: ['ac', 'm2'], Volume: ['l', 'cup'], Speed: ['kmh', 'ms'], Time: ['h', 'min'], Data: ['MB', 'KB'], Pressure: ['atm', 'kpa'], Energy: ['kwh', 'kj'] };
  const convert = (kind, x, a, b) => {
    if (kind !== 'Temperature') return x * U[kind][a][1] / U[kind][b][1];
    const c = a === 'c' ? x : a === 'f' ? (x - 32) / 1.8 : x - 273.15;
    return b === 'c' ? c : b === 'f' ? c * 1.8 + 32 : c + 273.15;
  };
  add('units', {
    cat: 'everyday', icon: 'M3 15 15 3l6 6L9 21zM8 10l2 2M11 7l2 2M5 13l2 2', words: 'converter cm inch feet kg pound celsius fahrenheit acre km mile length weight',
    tab: 'Units', name: 'Unit converter', blurb: 'Length, weight, temperature, area, data and more.',
    tip: 'Phones and storage makers count 1 GB as 1000 MB, while some computers count in 1024s. Both are in the list.',
    panel(root) {
      const kind = select(Object.keys(U).map(k => [k, k])), a = num(1), from = h('select'), to = h('select'), out = h('output', { className: 'result big' }), all = h('dl', { className: 'pairs' });
      const show = () => {
        const x = +a.value, k = kind.value;
        out.textContent = `${tidy(convert(k, x, from.value, to.value))} ${U[k][to.value][0].toLowerCase()}`;
        all.replaceChildren(...Object.entries(U[k]).filter(([u]) => u !== from.value).flatMap(([u, [n]]) => [h('dt', {}, n), h('dd', {}, tidy(convert(k, x, from.value, u)))]));
      };
      const fill = () => { for (const [s, i] of [[from, 0], [to, 1]]) { s.replaceChildren(...Object.entries(U[kind.value]).map(([u, [n]]) => h('option', { value: u }, n))); s.value = FIRST[kind.value][i]; } show(); };
      kind.onchange = fill; a.oninput = from.onchange = to.onchange = show;
      root.append(cols(stack(field('What to convert', kind), field('Amount', a), field('From', from), field('To', to), button('Swap', () => { [from.value, to.value] = [to.value, from.value]; show(); })), stack(out, all)));
      fill();
    }
  });

  add('age', {
    cat: 'everyday', icon: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M8 14h3M13 14h3M8 17h3', words: 'birthday date of birth days between difference calculator dob',
    tab: 'Age', name: 'Age calculator', blurb: 'Your exact age on any date, for forms and birthdays.',
    tip: 'Many exam forms ask for your age on a set date, not today. Put that date in the second box.',
    panel(root) {
      const dob = input({ type: 'date', value: '2006-01-15', max: '2100-12-31' }), on = input({ type: 'date', value: isoToday() }), out = h('div', { className: 'figs' }), big = h('p', { className: 'result big' });
      const show = () => {
        const day = v => { const [y, m, d] = v.split('-').map(Number); return Date.UTC(y, m - 1, d); };
        if (!dob.value || !on.value) return;
        const A = new Date(day(dob.value)), B = new Date(day(on.value));
        out.replaceChildren();
        if (B < A) { big.textContent = 'The second date is before the birth date.'; return; }
        let y = B.getUTCFullYear() - A.getUTCFullYear(), m = B.getUTCMonth() - A.getUTCMonth(), d = B.getUTCDate() - A.getUTCDate();
        if (d < 0) { m--; const last = new Date(Date.UTC(B.getUTCFullYear(), B.getUTCMonth(), 0)).getUTCDate(); d = Math.max(0, last - A.getUTCDate()) + B.getUTCDate(); }
        if (m < 0) { y--; m += 12; }
        const days = Math.round((B - A) / 864e5), P = J.plural;
        const bday = yr => { const t = new Date(Date.UTC(yr, A.getUTCMonth(), A.getUTCDate())); return t.getUTCMonth() === A.getUTCMonth() ? t : new Date(Date.UTC(yr, 1, 28)); };
        let next = bday(B.getUTCFullYear());
        if (next < B) next = bday(B.getUTCFullYear() + 1);
        const left = Math.round((next - B) / 864e5);
        big.textContent = `${P(y, 'year')}, ${P(m, 'month')} and ${P(d, 'day')}`;
        out.replaceChildren(fig(tidy(days), 'Days in total'), fig(tidy(Math.floor(days / 7)), 'Full weeks'), fig(left ? P(left, 'day') : 'Today', 'Next birthday'), fig(A.toLocaleDateString('en', { weekday: 'long', timeZone: 'UTC' }), 'Born on a'));
      };
      dob.oninput = on.oninput = show;
      root.append(cols(stack(field('Date of birth', dob), field('Age on this date', on)), stack(big, out)));
      show();
    }
  });

  const toHsl = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), x = Math.max(r, g, b), n = Math.min(r, g, b), l = (x + n) / 2, d = x - n; const H = !d ? 0 : x === r ? ((g - b) / d + 6) % 6 : x === g ? (b - r) / d + 2 : (r - g) / d + 4; return [H * 60, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l]; };
  const toHex = (H, s, l) => { const f = n => { const k = (n + ((H % 360) + 360) % 360 / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return `#${f(0)}${f(8)}${f(4)}`; };
  add('palette', {
    cat: 'everyday', icon: 'M12 3a9 9 0 1 0 0 18c2 0 2-1.500 1.500-2.500S14 16 16 16h2a3 3 0 0 0 3-3c0-6-4-10-9-10zM8 11h.01M11 7.500h.01M16 9h.01'.replaceAll('.500', '.5'), words: 'color colour hex rgb scheme design picker photo shades',
    tab: 'Colours', name: 'Colour palette', blurb: 'Pick matching colours, or pull them from a photo.',
    tip: 'Use one strong colour, one quiet colour and plenty of plain space. Tap any colour to copy its code.',
    panel(root) {
      const pickC = h('input', { type: 'color', value: '#8fdcc0' }), kind = select([['shades', 'Light to dark'], ['near', 'Neighbours'], ['opposite', 'Opposites'], ['three', 'Three-way']]), file = h('input', { type: 'file', accept: 'image/*' }), view = h('div', { className: 'swatches' }), msg = h('p', { className: 'soft', role: 'status' }, 'Tap a colour to copy it.');
      let now = [];
      const show = list => {
        now = list;
        view.replaceChildren(...list.map(c => { const l = toHsl(c)[2], [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); const e = h('button', { type: 'button', onclick: x => copy(x.currentTarget.firstChild, c) }, h('b', {}, c), h('span', {}, `rgb(${r}, ${g}, ${b})`)); e.style.background = c; e.style.color = .3 * r + .59 * g + .11 * b > 135 ? '#101214' : '#fff'; return e; }));
      };
      const scheme = () => {
        const [H, s, l] = toHsl(pickC.value);
        show({ shades: [.92, .75, .58, .4, .22].map(x => toHex(H, s, x)), near: [-50, -25, 0, 25, 50].map(x => toHex(H + x, s, l)), opposite: [toHex(H, s, clamp(l + .2, 0, .93)), pickC.value, toHex(H, s * .3, .5), toHex(H + 180, s, l), toHex(H + 180, s, clamp(l - .25, .1, 1))], three: [pickC.value, toHex(H, s, clamp(l - .25, .1, 1)), toHex(H + 120, s, l), toHex(H + 240, s, l), toHex(H, s * .2, .92)] }[kind.value]);
      };
      pickC.oninput = kind.onchange = scheme;
      file.onchange = async () => {
        if (!file.files[0]) return;
        try {
          const bmp = await createImageBitmap(file.files[0]), c = newCanvas(90, 90), g = c.getContext('2d');
          g.drawImage(bmp, 0, 0, 90, 90);
          const d = g.getImageData(0, 0, 90, 90).data, bins = new Map();
          for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; const k = (d[i] >> 5) << 10 | (d[i + 1] >> 5) << 5 | d[i + 2] >> 5, b = bins.get(k) || [0, 0, 0, 0]; b[0]++; b[1] += d[i]; b[2] += d[i + 1]; b[3] += d[i + 2]; bins.set(k, b); }
          const got = [];
          for (const [n, r, gg, b] of [...bins.values()].sort((x, y) => y[0] - x[0])) { const c1 = [r / n, gg / n, b / n]; if (got.every(o => Math.hypot(...o.map((v, i) => v - c1[i])) > 48)) got.push(c1); if (got.length === 6) break; }
          show(got.map(x => `#${x.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`));
          msg.textContent = `Main colours in ${file.files[0].name}. Tap one to copy it.`;
        } catch { msg.textContent = 'That picture could not be read.'; }
      };
      root.append(cols(stack(field('Start from a colour', pickC), field('Match by', kind), field('Or take colours from a photo', file)), stack(view, msg, copyButton(() => now.join(', '), 'Copy all'))));
      scheme();
    }
  });

  /* ---------- developer ---------- */
  add('json', {
    cat: 'code', icon: 'M8 4c-3 0-3 2-3 4s0 4-2 4c2 0 2 2 2 4s0 4 3 4M16 4c3 0 3 2 3 4s0 4 2 4c-2 0-2 2-2 4s0 4-3 4', words: 'format beautify minify validate pretty lint',
    tab: 'JSON', name: 'JSON formatter', blurb: 'Tidy, shrink and check JSON.',
    tip: 'Common mistakes are a comma after the last item, single quotes, and names without quotes. Very long numbers are shown the way JavaScript reads them, which can round them.',
    panel(root) {
      const t = area({ rows: 16, className: 'mono', ariaLabel: 'JSON', value: '{"name":"Jhatpat","tools":["PDF","Photo","Video"],"free":true}' }), msg = h('p', { className: 'result', role: 'status' });
      const read = () => {
        try { const v = JSON.parse(t.value); msg.textContent = `Valid JSON, ${kb(new Blob([t.value]).size)}.`; msg.classList.remove('bad'); return [v]; }
        catch (e) {
          const m = String(e.message), at = /position (\d+)/.exec(m), lc = /line (\d+) column (\d+)/.exec(m);
          let where = lc ? `Line ${lc[1]}, column ${lc[2]}: ` : '';
          if (!lc && at) { const up = t.value.slice(0, +at[1]).split('\n'); where = `Line ${up.length}, column ${up.at(-1).length + 1}: `; }
          msg.textContent = t.value.trim() ? where + m.replace(/\s*(in JSON )?at position.*$/, '').replace(/^JSON\.parse: /, '') : 'Paste some JSON to start.';
          msg.classList.add('bad');
          return null;
        }
      };
      const sort = v => Array.isArray(v) ? v.map(sort) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sort(v[k])])) : v;
      const act = fn => () => { const r = read(); if (r) { t.value = fn(r[0]); read(); } };
      t.oninput = read;
      root.append(stack(t, msg, row(button('Format', act(v => JSON.stringify(v, null, 2)), 'go'), button('Shrink', act(v => JSON.stringify(v))), button('Sort names', act(v => JSON.stringify(sort(v), null, 2))), copyButton(() => t.value), saver('Save file', async () => ['data.json', new Blob([t.value], { type: 'application/json' })], 'quiet'))));
      read();
    }
  });

  add('base64', {
    cat: 'code', icon: 'M4 8h12M13 5l3 3-3 3M20 16H8M11 13l-3 3 3 3', words: 'encode decode data url text file',
    tab: 'Base64', name: 'Base64 converter', blurb: 'Encode text or a small file, or decode it back.',
    tip: 'Base64 is a way to write data as plain letters. It is not encryption, so never use it to hide a password.',
    panel(root) {
      const plain = area({ rows: 7, className: 'mono', value: 'Har file ka kaam, jhatpat.' }), code = area({ rows: 7, className: 'mono' }), url = check('Safe for web links (no + / =)', false), file = h('input', { type: 'file' }), msg = h('p', { className: 'soft', role: 'status' });
      const enc = b => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); s = btoa(s); return url.box.checked ? s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : s; };
      const up = () => { code.value = enc(new TextEncoder().encode(plain.value)); msg.textContent = ''; };
      plain.oninput = url.box.onchange = up;
      code.oninput = () => {
        try { const s = code.value.trim().replace(/^data:[^,]*,/, '').replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/'); plain.value = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(s), c => c.charCodeAt(0))); msg.textContent = ''; }
        catch { msg.textContent = 'This is not Base64 text, or it holds a file and not words.'; }
      };
      file.onchange = async () => {
        const f = file.files[0];
        if (!f) return;
        if (f.size > 5e6) { msg.textContent = 'Choose a file under 5 MB.'; return; }
        code.value = `data:${f.type || 'application/octet-stream'};base64,${enc(new Uint8Array(await f.arrayBuffer()))}`;
        plain.value = '';
        msg.textContent = `${f.name} as a data URL.`;
      };
      root.append(cols(stack(field('Plain text', plain), copyButton(() => plain.value, 'Copy text')), stack(field('Base64', code), row(copyButton(() => code.value, 'Copy Base64')))), h('div', { className: 'stack more' }, url.el, field('Or encode a file', file), msg));
      up();
    }
  });

  add('regex', {
    cat: 'code', icon: 'M15 4v8M11.500 6l7 4M18.500 6l-7 4M5 17h.01M9 17h.01'.replaceAll('.500', '.5'), words: 'regular expression pattern match test replace',
    tab: 'Regex', name: 'Regex tester', blurb: 'Test a pattern and see every match.',
    tip: 'This uses the JavaScript flavour. Python and Java patterns are nearly the same, but named groups are written a little differently in Python.',
    panel(root) {
      const pat = input({ className: 'mono', value: '(\\w+)@(\\w+)\\.com', spellcheck: false, autocapitalize: 'off' }), flags = input({ className: 'mono', value: 'gi', spellcheck: false, autocapitalize: 'off' }), t = area({ rows: 6, className: 'mono', value: 'Write to asha@example.com or ravi@example.com' }), rep = input({ className: 'mono', value: '', placeholder: 'Such as $1' }), view = h('pre', { className: 'result marks' }), msg = h('p', { className: 'soft', role: 'status' }), list = h('ol', { className: 'refs' }), done = h('pre', { className: 'result' });
      // Runs apart from the page, so a runaway pattern can be stopped.
      const code = `onmessage=e=>{const[p,f,t,r]=e.data;try{const x=new RegExp(p,f),m=[];if(x.global||x.sticky){for(const k of t.matchAll(new RegExp(p,f.includes('g')?f:f+'g'))){m.push([k.index,k[0],k.slice(1)]);if(m.length>=500)break}}else{const k=x.exec(t);k&&m.push([k.index,k[0],k.slice(1)])}postMessage({m,out:r===''?'':t.replace(x,r)})}catch(z){postMessage({err:z.message})}}`;
      let w, src, stop, wait;
      const run = () => {
        w?.terminate(); clearTimeout(stop);
        if (!pat.value) { view.textContent = t.value; list.replaceChildren(); done.hidden = true; msg.textContent = 'Type a pattern.'; return; }
        const text = t.value;
        w = new Worker(src ||= URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
        stop = setTimeout(() => { w.terminate(); msg.textContent = 'Stopped. This pattern takes too long on this text, so try a simpler one.'; }, 1500);
        w.onmessage = ({ data }) => {
          clearTimeout(stop);
          w.terminate();
          if (data.err) { msg.textContent = data.err; view.textContent = text; list.replaceChildren(); done.hidden = true; return; }
          let at = 0;
          view.replaceChildren(...data.m.flatMap(([i, s]) => { const a = text.slice(at, i); at = i + s.length; return [a, h('mark', {}, s)]; }), text.slice(at));
          msg.textContent = data.m.length >= 500 ? 'Showing the first 500 matches.' : J.plural(data.m.length, 'match').replace('matchs', 'matches');
          list.replaceChildren(...data.m.slice(0, 50).map(([i, s, g]) => h('li', {}, h('span', {}, h('b', {}, s || '(empty)'), ` at ${i}`, g.length ? `. Groups: ${g.map(x => x ?? 'none').join(', ')}` : ''))));
          done.hidden = rep.value === '';
          done.textContent = data.out;
        };
        w.postMessage([pat.value, flags.value, text, rep.value]);
      };
      const later = () => { clearTimeout(wait); wait = setTimeout(run, 150); };
      for (const e of [pat, flags, t, rep]) e.oninput = later;
      root.append(cols(stack(h('div', { className: 'pair lop' }, field('Pattern', pat), field('Flags', flags)), field('Text to search', t), field('Replace with (optional)', rep)), stack(msg, view, done, list)));
      run();
    }
  });
}
