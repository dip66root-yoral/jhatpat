/* Presentation maker: the screens. Prompt, then outline, then an editor where you type straight onto the cards.
   cards.js draws the cards and writer.js does the writing. */
{
  const { h, clamp, plural, newCanvas, tools, keep } = J;
  const { field, input, area, select, button, row, stack, saver, check } = J.ui;
  const { SIZES, THEMES, ICONS, layout, paint, fontsReady, picsReady, picture, makePdf, makePptx, fontCss } = J.cards;
  const { LOOKS, AMOUNTS, LANGS, design, fromNotes, seed, iconFor } = J.writer, write = J.writer;
  const NS = 'http://www.w3.org/2000/svg';

  const TEMPLATES = {
    'College project': [['Your project title', 'Your name, roll number\nCollege name'], ['What we will cover', 'The problem\nOur idea\nHow it works\nWhat we found'], ['The problem', 'Who has it: The people this affects\nToday: How they manage now\nThe gap: Why that is not enough'], ['How it works', 'Collect: First step\nCheck: Second step\nShow: Third step'], ['Before and after', 'Today: Slow and done by hand\nWith our project: Quick and automatic'], ['What we found', 'First test: 42%\nSecond test: 61%\nFinal test: 88%'], ['What comes next', 'What we would improve\nWhat we would add with more time'], ['Thank you', 'Questions?']],
    Seminar: [['Your topic', 'Your name and class'], ['Why it matters', 'First reason\nSecond reason\nThird reason'], ['How it began', '1950: The first step\n1985: The big change\n2020: Where it is now'], ['Good and bad', 'Advantages: What it does well\nLimits: Where it falls short'], ['To sum up', 'The one thing to remember\nWhere to read more'], ['Thank you', 'Questions?']],
    'Business pitch': [['Business name', 'What you do, in one line'], ['The problem', 'Cost: What it costs people today\nTime: How long it takes\nTrust: Why they are not happy'], ['Our answer', 'Simple: What it does\nFair price: Why it is worth it\nQuick: How soon it helps'], ['How it works', 'Order: The customer asks\nMake: We do the work\nDeliver: They get it'], ['Growth so far', 'April: 120\nMay: 190\nJune: 310'], ['What we need', 'Money: How much, and for what\nPeople: Who we want to hire'], ['Let us talk', 'Your phone or email']]
  };

  /* ---------- presentations kept in this browser (photos are too big for localStorage) ---------- */
  const store = (mode, act) => new Promise((ok, no) => {
    const o = indexedDB.open('jhatpat', 1);
    o.onupgradeneeded = () => o.result.createObjectStore('drafts');
    o.onerror = () => no(o.error);
    o.onsuccess = () => { const tx = o.result.transaction('drafts', mode), r = act(tx.objectStore('drafts')); tx.oncomplete = () => { ok(r.result); o.result.close(); }; tx.onerror = tx.onabort = () => { no(tx.error); o.result.close(); }; };
  });
  const allDecks = async () => { try { return (await store('readonly', s => s.getAll())).filter(d => d.id && d.cards?.length).sort((a, b) => b.updated - a.updated); } catch { return []; } };
  const saveDeck = async d => { try { await store('readwrite', s => s.put({ ...d, updated: Date.now() }, `deck:${d.id}`)); return true; } catch { return false; } };
  const dropDeck = id => store('readwrite', s => s.delete(`deck:${id}`)).catch(() => {});
  const newDeck = (name, cards, set = {}) => ({ id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name, theme: 'night', size: 'wide', grow: false, ...set, cards });

  // Slides made with the first version of this tool are turned into cards once.
  async function bringOld() {
    try {
      const old = await store('readonly', s => s.get('slides'));
      if (!old?.slides?.length) return;
      const items = t => t.split('\n').filter(x => x.trim()).map(x => { const m = x.match(/^(.*?)[\s,:]+(\S*\d\S*)$/); return { title: m ? m[1] : x, value: m ? m[2] : '0' }; });
      const cards = old.slides.map(s => ({ art: s.pic ? { full: 'back' }[s.layout] || 'right' : 'none', seed: null, pic: s.pic, tone: /title|big/.test(s.layout) ? 'cover' : 'plain', big: /title|big/.test(s.layout), note: s.note, blocks: [{ type: 'title', text: s.title }, ...s.sub ? [{ type: 'p', text: s.sub }] : [],
        ...s.layout === 'two' ? [{ type: 'grid', look: 'plain', items: [{ icon: 'check', title: s.head1, text: s.body }, { icon: 'check', title: s.head2, text: s.body2 }] }] : s.layout === 'chart' ? [{ type: 'chart', look: 'bars', items: items(s.body) }] : s.layout === 'table' ? [{ type: 'table', rows: s.body.split('\n').map(l => l.split(l.includes('|') ? '|' : /(?<!\d),|,(?!\d)/).map(c => c.trim())) }] : /points|photo/.test(s.layout) && s.body ? [{ type: 'list', text: s.body }] : []] }));
      await saveDeck(newDeck(old.slides[0].title || 'My slides', cards, { theme: { white: 'snow', blue: 'sky' }[old.theme] || old.theme }));
      await store('readwrite', s => s.delete('slides'));
    } catch { /* nothing to bring over */ }
  }

  /* ---------- small helpers ---------- */
  const at = (o, path) => path.split('.').reduce((x, k) => x?.[k], o);
  const put = (o, path, v) => { const k = path.split('.'), last = k.pop(); k.reduce((x, y) => x[y], o)[last] = v; };
  const copy = o => Array.isArray(o) ? o.map(copy) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, copy(v)])) : o;
  const iconEl = n => { const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICONS[n]); s.append(p); return s; };
  const menu = (label, opts, act) => { const s = select([['', label], ...opts]); s.className = 'menu'; s.setAttribute('aria-label', label); s.onchange = () => { const v = s.value; s.value = ''; if (v) act(v); }; return s; };
  const small = (text, act, on) => { const b = button(text, act, 'chip'); if (on !== undefined) b.setAttribute('aria-pressed', on); return b; };
  async function readPhoto(f) {
    const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' }), png = f.type === 'image/png', k = Math.min(1, (png ? 1200 : 1600) / Math.max(bmp.width, bmp.height)), c = newCanvas(bmp.width * k, bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    const src = c.toDataURL(png ? 'image/png' : 'image/jpeg', .86);
    await picture(src).ready;
    return src;
  }
  const choosePhoto = () => new Promise(ok => { const f = h('input', { type: 'file', accept: 'image/*', className: 'hide' }); f.onchange = () => { ok(f.files[0]); f.remove(); }; f.oncancel = () => { ok(null); f.remove(); }; document.body.append(f); f.click(); });
  const themePicker = (get, set) => {
    const box = h('div', { className: 'themes', role: 'group', ariaLabel: 'Theme' });
    for (const [id, t] of Object.entries(THEMES)) {
      const b = h('button', { type: 'button', onclick: () => { set(id); mark(); } }, h('span', {}, h('b', {}, 'Aa'), h('i')), t.name);
      b.firstChild.style.cssText = `background:${t.bg};color:${t.ink};font-family:"${t.fonts[0]}",sans-serif`;
      b.firstChild.lastChild.style.background = `linear-gradient(90deg,${t.cover[0]} 60%,${t.accent} 60%)`;
      b.dataset.k = id;
      box.append(b);
    }
    const mark = () => { for (const b of box.children) b.setAttribute('aria-pressed', b.dataset.k === get()); };
    mark();
    return box;
  };

  /* ---------- full screen ---------- */
  function present(d, from, done) {
    let i = from, x0 = null;
    const c = newCanvas(1, 1), count = h('span', { ariaLive: 'polite' });
    const close = () => { removeEventListener('keydown', key, true); removeEventListener('resize', show); removeEventListener('hashchange', close); document.removeEventListener('fullscreenchange', left); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); box.remove(); document.body.classList.remove('showing'); done(i); };
    const left = () => { if (!document.fullscreenElement) close(); };
    const go = n => { i = clamp(i + n, 0, d.cards.length - 1); show(); };
    const show = () => {
      const L = layout(d.cards[i], d, { grow: d.grow }), f = Math.min(innerWidth / L.W, innerHeight / L.H);
      paint(c, d.cards[i], d, L.W * f * Math.min(2, devicePixelRatio || 1), { grow: d.grow });
      c.style.width = `${L.W * f}px`; c.style.height = `${L.H * f}px`;
      c.setAttribute('role', 'img');
      c.setAttribute('aria-label', `Card ${i + 1}: ${L.items.filter(b => b.kind === 'text').map(b => b.paras.join(' ')).join('. ')}`);
      count.textContent = `${i + 1} / ${d.cards.length}`;
    };
    const key = e => {
      const n = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ' ': 1, Enter: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key];
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (n && !(e.target.closest?.('.ctl') && [' ', 'Enter'].includes(e.key))) { e.preventDefault(); go(n); }
    };
    const box = h('div', { className: 'show', role: 'dialog', ariaLabel: 'Presentation', tabIndex: -1 }, c, h('div', { className: 'ctl' }, button('Back', () => go(-1)), count, button('Next', () => go(1)), button('Close', close)));
    box.onpointerdown = e => { x0 = e.target.closest('.ctl') ? null : e.clientX; };
    box.onpointerup = e => { if (x0 === null) return; const dx = e.clientX - x0; x0 = null; go(Math.abs(dx) > 40 ? (dx < 0 ? 1 : -1) : e.clientX < innerWidth * .3 ? -1 : 1); };
    document.body.append(box);
    document.body.classList.add('showing');
    addEventListener('keydown', key, true); addEventListener('resize', show); addEventListener('hashchange', close);
    box.focus();
    show();
    box.requestFullscreen?.().then(() => { document.addEventListener('fullscreenchange', left); show(); }).catch(() => {});
  }

  /* ---------- the tool ---------- */
  tools.slides = {
    mode: 'panel', cat: 'student', icon: 'M3 4h18v12H3zM12 16v4M8 20h8M7 12V9M11 12V7M15 12v-2', words: 'ppt pptx powerpoint slide deck slideshow presentation pdf maker builder ai prompt generate project seminar pitch google',
    tab: 'Slides', name: 'Presentation maker', blurb: 'Describe what you need, get finished slides, and save as PDF or PowerPoint.',
    tip: 'AI can get facts wrong, so check names, dates and numbers before you present. The PowerPoint file uses everyday fonts, so it opens the same on any computer, and it also opens in Google Slides.',
    panel(root) {
      root.className = 'maker';
      const o = { topic: '', notes: '', count: 8, amount: 'medium', lang: 'English', style: '', theme: 'night', size: 'wide', art: 'art', ...keep.get('maker') };
      o.topic = o.notes = '';
      const remember = () => { const { topic, notes, ...rest } = o; keep.set('maker', rest); };
      let stop = null;
      const go = (...kids) => { stop?.abort(); stop = null; document.querySelector('.type-sheet')?.remove(); root.replaceChildren(...kids); };
      const bind = (el, k) => { el.value = o[k]; el.oninput = el.onchange = () => { o[k] = el.type === 'number' ? write.limit(el.value) : el.value; remember(); }; return el; };
      const problem = h('p', { className: 'result bad', role: 'alert' });
      const oops = e => { problem.textContent = e.message; problem.hidden = false; };
      const calm = () => { problem.hidden = true; };

      /* ----- 1. what do you want? ----- */
      async function start() {
        calm();
        let way = 'topic';
        const topic = area({ rows: 4, spellcheck: true, placeholder: 'Such as: a 10 minute talk on solar energy for class 10 students, with simple examples from India', oninput: () => { o.topic = topic.value; } });
        const notes = area({ rows: 9, spellcheck: true, placeholder: 'Paste an essay, a chapter, rough points or a script', oninput: () => { o.notes = notes.value; } });
        topic.value = o.topic; notes.value = o.notes;
        const topicBox = field('What should the presentation be about?', topic), notesBox = field('Your notes', notes, 'The slides will use only what is in your notes.');
        const ways = h('div', { className: 'ways', role: 'group', ariaLabel: 'How to start' }), pick = w => { way = w; topicBox.hidden = w !== 'topic'; notesBox.hidden = w !== 'notes'; [...ways.children].forEach(b => b.setAttribute('aria-pressed', b.dataset.k === w)); };
        for (const [k, t, s] of [['topic', 'Write a prompt', 'Say what you need'], ['notes', 'Paste my notes', 'Turn text into slides']]) ways.append(h('button', { type: 'button', data: { k }, onclick: () => pick(k) }, h('b', {}, t), h('small', {}, s)));
        const set = () => ({ ...o, topic: way === 'topic' ? o.topic : '', notes: way === 'notes' ? o.notes : '' });
        const make = button('Make outline', async () => {
          calm();
          if (!(way === 'topic' ? o.topic : o.notes).trim()) { oops(new Error(way === 'topic' ? 'Type what the presentation is about first.' : 'Paste your notes first.')); (way === 'topic' ? topic : notes).focus(); return; }
          make.disabled = true;
          const can = await write.ready();
          make.disabled = false;
          if (!root.contains(make)) return;
          can ? outline({ name: '', cards: [] }, set(), true) : byHand(set());
        }, 'go');
        const mine = h('div', { className: 'mine' });
        go(ways, topicBox, notesBox,
          h('div', { className: 'four' }, field('Cards', bind(input({ type: 'number', min: 3, max: 20, inputmode: 'numeric' }), 'count')), field('Amount of text', bind(select(Object.entries(AMOUNTS).map(([k, v]) => [k, v[0]])), 'amount')), field('Language', bind(select(LANGS.map(l => [l, l])), 'lang')), field('For whom, and in what style (optional)', bind(input({ placeholder: 'Such as: teachers, friendly' }), 'style'))),
          problem, h('div', { className: 'row' }, make),
          h('div', { className: 'more' }, h('h3', {}, 'Or start from a template'), h('div', { className: 'row' }, ...Object.entries(TEMPLATES).map(([n, list]) => button(n, () => outline({ name: n, cards: list.map(([title, points]) => ({ title, points })) }, { ...set(), topic: n, notes: '' }))), button('Blank', () => open(newDeck('My presentation', [{ art: 'right', seed: seed(), pic: '', tone: 'cover', big: true, note: '', blocks: [{ type: 'title', text: '' }, { type: 'p', text: '' }] }], { theme: o.theme, size: o.size }))))),
          mine);
        pick(o.notes && !o.topic ? 'notes' : 'topic');
        await bringOld();
        const list = await allDecks();
        if (!list.length || !root.contains(mine)) return;
        mine.append(h('h3', {}, 'Your presentations'), h('p', { className: 'soft' }, 'Kept in this browser only.'), h('div', { className: 'decks' }, list.map(d => {
          const c = newCanvas(1, 1), line = h('div', {}), bin = small('Delete', async () => { if (bin.dataset.sure) { await dropDeck(d.id); line.remove(); } else { bin.dataset.sure = 1; bin.textContent = 'Delete it?'; setTimeout(() => { delete bin.dataset.sure; bin.textContent = 'Delete'; }, 3500); } });
          Promise.all([fontsReady(d.theme), picsReady(d.cards.slice(0, 1))]).then(() => paint(c, d.cards[0], d, 440));
          line.append(h('button', { type: 'button', className: 'open', onclick: () => open(d) }, c, h('b', {}, d.name || 'Untitled'), h('small', {}, `${plural(d.cards.length, 'card')}, ${new Date(d.updated).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`)), bin);
          return line;
        })));
      }

      /* ----- without AI on this page: use the visitor's own AI chat ----- */
      function byHand(s) {
        calm();
        const text = write.forChat(s), back = area({ rows: 7, placeholder: 'Paste the whole answer here' }), copyIt = J.ui.copyButton(() => text, 'Copy the instructions');
        copyIt.className = 'go';
        go(button('Back', start), h('h2', {}, 'Use any free AI chat for the writing'), h('p', { className: 'soft' }, 'This page designs the slides. The writing comes from an AI chat you already use, so it costs nothing here.'),
          h('ol', { className: 'guide' }, h('li', {}, h('p', {}, 'Copy these instructions. Your request is already inside.'), copyIt), h('li', {}, h('p', {}, 'Paste them into ChatGPT, Gemini, Claude or any other AI chat, and send.')), h('li', {}, field('Copy its whole answer and paste it here', back))),
          problem, h('div', { className: 'row' }, button('Make my slides', () => { const cards = write.fromChat(back.value, s.art); if (!cards.length) return oops(new Error('Paste the answer from the AI chat first.')); open(newDeck((s.topic || cards[0].blocks[0].text).split('\n')[0].slice(0, 60), cards, { theme: s.theme, size: s.size }), true); }, 'go'),
            button('Plan the outline myself', () => outline({ name: '', cards: s.notes ? fromNotes(s.notes) : [{ title: s.topic.split('\n')[0].slice(0, 90), points: '' }, ...Array.from({ length: s.count - 2 }, () => ({ title: '', points: '' })), { title: 'Thank you', points: '' }] }, s))));
        back.setAttribute('aria-label', 'Answer from the AI chat');
      }

      /* ----- 2. the outline ----- */
      function outline(plan, s, ask) {
        calm();
        const list = h('ol', { className: 'plan' }), title = h('h2', {}, 'Your outline'), status = h('p', { className: 'soft', role: 'status' });
        let cards = plan.cards, name = plan.name;
        const draw = () => { list.replaceChildren(...cards.map((c, i) => {
          const t = input({ value: c.title, placeholder: 'What this card is about', ariaLabel: `Card ${i + 1} title`, oninput: () => { c.title = t.value; } }), p = area({ value: c.points, rows: Math.max(2, c.points.split('\n').length), placeholder: 'Points, one on each line', ariaLabel: `Card ${i + 1} points`, spellcheck: true, oninput: () => { c.points = p.value; } });
          const mv = n => { cards.splice(i + n, 0, ...cards.splice(i, 1)); draw(); list.children[i + n].querySelector('input').focus(); };
          return h('li', {}, h('div', { className: 'entry' }, t, p, h('div', { className: 'row' }, small('Up', () => mv(-1)), small('Down', () => mv(1)), small('Remove', () => { cards.splice(i, 1); draw(); }), small('Add below', () => { cards.splice(i + 1, 0, { title: '', points: '' }); draw(); list.children[i + 1].querySelector('input').focus(); }))));
        })); [...list.children].forEach((li, i) => { const [u, d, x] = li.querySelectorAll('.chip'); u.disabled = !i; d.disabled = i === cards.length - 1; x.disabled = cards.length < 2; }); };
        const build = button('Make cards', async () => {
          calm();
          const good = cards.filter(c => c.title.trim() || c.points.trim()).map(c => ({ title: c.title.trim() || c.points.split('\n')[0], points: c.points }));
          if (!good.length) return oops(new Error('Write at least one card title first.'));
          build.disabled = true;
          const can = await write.ready();
          build.disabled = false;
          const d = newDeck(name || good[0].title, [], { theme: o.theme, size: o.size });
          can ? generate(d, good, s) : open({ ...d, cards: design(good, o.art) }, true);
        }, 'go');
        const again = button('Write it again', () => run()), art = select([['art', 'Artwork in the theme colours'], ['photo', 'Leave room for my photos'], ['none', 'No pictures']]);
        const looks = h('div', { className: 'stack more' }, h('h3', {}, 'How it should look'), themePicker(() => o.theme, v => { o.theme = v; remember(); fontsReady(v); }), h('div', { className: 'pair' }, field('Card size', bind(select(Object.entries(SIZES).map(([k, v]) => [k, v[0]])), 'size')), field('Pictures', bind(art, 'art'))));
        go(button('Back', start), title, status, list, looks, problem, h('div', { className: 'row pin' }, build, ask && again, ask && button('Use my own AI chat', () => byHand(s))));
        async function run() {
          calm();
          const ctl = stop = new AbortController();
          build.disabled = again.disabled = true;
          title.textContent = 'Writing your outline…';
          try {
            const got = await write.outline(s, { signal: ctl.signal, onPart: x => { if (stop !== ctl) return; cards = x.cards; status.textContent = `${cards.length} of ${s.count}`; draw(); } });
            if (stop !== ctl) return;
            ({ cards, name } = got);
            status.textContent = 'Change anything you like, then make the cards.';
            draw();
          } catch (e) { if (stop === ctl) { oops(e); status.textContent = ''; } }
          if (stop !== ctl) return;
          title.textContent = 'Your outline';
          build.disabled = again.disabled = false;
        }
        draw();
        if (ask) run(); else status.textContent = 'Change anything you like, then make the cards.';
      }

      /* ----- 3. cards appear one by one while the AI writes ----- */
      async function generate(d, plan, s) {
        await fontsReady(d.theme);
        const status = h('p', { role: 'status' }, 'Starting…'), bar = h('i'), grid = h('div', { className: 'coming' }), ctl = new AbortController();
        go(h('h2', {}, 'Making your cards'), status, h('div', { className: 'track' }, bar), grid, problem, h('div', { className: 'row' }, button('Stop', () => ctl.abort())));
        stop = ctl;
        grid.append(...plan.map(c => h('div', { className: 'wait' }, h('span', {}, c.title))));
        const onCards = cards => { cards.slice(0, plan.length).forEach((c, i) => { const el = grid.children[i]; if (el.className !== 'wait') return; const cv = newCanvas(1, 1); d.cards[i] = c; paint(cv, c, d, 480); el.className = ''; el.replaceChildren(cv); }); status.textContent = `${Math.min(cards.length, plan.length)} of ${plan.length} cards ready`; bar.style.width = `${cards.length / plan.length * 100}%`; };
        try {
          const got = await write.cards(plan, { ...s, art: o.art }, { signal: ctl.signal, onCards });
          if (stop !== ctl) return;
          d.cards = got.map((c, i) => d.cards[i] || c);
          open(d, true);
        } catch (e) {
          if (stop !== ctl) return;
          // Keep what is finished, and lay out the rest from the outline.
          const n = d.cards.length;
          d.cards = [...d.cards, ...design(plan, o.art).slice(n)];
          await open(d, true);
          note(`${e.message} ${n ? `${plural(n, 'card')} came from the AI. The rest use your outline.` : 'These cards use your outline.'}`);
        }
      }

      /* ----- 4. the editor ----- */
      let note = () => {};
      async function open(d, fresh) {
        const past = [];
        let cur = 0, sel = -1, path = '', typing = '', wait, L = [], pal = '', smart = false, box = null;
        await Promise.all([fontsReady(d.theme), picsReady(d.cards)]);
        const status = h('p', { className: 'soft', role: 'status' }), thumbs = h('div', { className: 'thumbs', role: 'group', ariaLabel: 'Cards' }), list = h('div', { className: 'cardlist' });
        note = t => { status.textContent = t; };
        const later = () => { clearTimeout(wait); wait = setTimeout(async () => { if (!await saveDeck(d)) note('This browser is not keeping your work, so save the file before you close the page.'); }, 500); };
        const mark = why => { if (why && why === typing) return; typing = why || ''; past.push(copy({ name: d.name, theme: d.theme, size: d.size, grow: d.grow, cards: d.cards, cur })); if (past.length > 60) past.shift(); undo.disabled = false; };
        const card = () => d.cards[cur], opt = { ghost: true, grow: d.grow };
        const widthOf = () => Math.max(260, list.clientWidth || 800);
        const drawCard = (i, skip) => { const el = list.children[i]?.querySelector('canvas'); if (!el) return; opt.grow = d.grow; L[i] = paint(el, d.cards[i], d, widthOf() * Math.min(innerWidth < 760 ? 2 : 1.6, devicePixelRatio || 1), { ...opt, skip }); el.setAttribute('aria-label', `Card ${i + 1}: ${L[i].items.filter(b => b.kind === 'text' && !b.faint).map(b => b.paras.join(' ')).join('. ')}`); const t = thumbs.children[i]?.querySelector('canvas'); if (t) paint(t, d.cards[i], d, 260, { grow: d.grow, ghost: true }); };
        const change = (act, why) => { mark(why); act(card()); refresh(); };

        /* the see-through buttons over the chosen card: one for each piece of text, icon and picture */
        function spots() {
          const layer = list.children[cur]?.querySelector('.layer');
          if (!layer) return;
          const m = L[cur], pc = (b, pad = 0) => `left:${(b.x - pad) / m.W * 100}%;top:${(b.y - pad) / m.H * 100}%;width:${(b.w + 2 * pad) / m.W * 100}%;height:${(b.h + 2 * pad) / m.H * 100}%`;
          const kids = m.items.filter(b => b.path && ['text', 'icon', 'pic', 'art'].includes(b.kind)).map(b => { const cardPic = b.path === 'pic', e = h('button', { type: 'button', className: `spot${cardPic ? ' under' : ''}`, data: { path: b.path }, ariaLabel: b.kind === 'text' ? `Edit: ${b.paras.join(' ')}` : b.kind === 'icon' ? 'Change the icon' : 'Change the picture', onclick: () => tap(b, cardPic) }); e.style.cssText = pc(b, cardPic ? 0 : 5); return e; });
          const s = m.blocks.find(b => b.i === sel);
          if (s) {
            const ring = h('div', { className: 'ring' }), grip = h('button', { type: 'button', className: 'grip', ariaLabel: 'Move this block. Drag it, or use the arrow keys.' }, '✥'), size = h('button', { type: 'button', className: 'grip size', ariaLabel: 'Change the width. Drag it, or use the left and right arrow keys.' }, '↔');
            ring.style.cssText = pc(s, 10);
            ring.append(grip, size);
            drag(grip, s, (f, dx, dy) => { f.x = near(clamp(f.x + dx, -.05, .95), (1 - f.w) / 2, .062); f.y = clamp(f.y + dy, -.02, m.H / m.H0 - .03); });
            drag(size, s, (f, dx) => { f.w = clamp(f.w + dx, .1, 1); });
            kids.push(ring);
          }
          layer.replaceChildren(...kids);
          if (box?.parentNode === undefined || box?.isConnected === false) box = null;
        }
        // Snaps to the middle of the card and to its margin.
        const near = (x, ...stops) => stops.find(v => Math.abs(v - x) < .012) ?? x;
        const loose = s => card().blocks[s.i].free ||= { x: s.x / L[cur].W, y: s.y / L[cur].H0, w: s.w / L[cur].W, k: L[cur].k };
        function drag(el, s, act) {
          let p = null, base;
          el.onpointerdown = e => { e.preventDefault(); el.setPointerCapture(e.pointerId); p = [e.clientX, e.clientY]; base = null; };
          el.onpointermove = e => {
            if (!p) return;
            const r = list.children[cur].querySelector('canvas').getBoundingClientRect(), dx = (e.clientX - p[0]) / r.width, dy = (e.clientY - p[1]) / (r.width * L[cur].H0 / L[cur].W);
            if (!base) { if (Math.hypot(e.clientX - p[0], e.clientY - p[1]) < 4) return; mark(); base = { ...loose(s) }; }
            const f = { ...base };
            act(f, dx, dy);
            card().blocks[s.i].free = f;
            drawCard(cur);
            const q = L[cur].blocks.find(b => b.i === s.i), ring = el.parentNode;
            ring.style.left = `${(q.x - 10) / L[cur].W * 100}%`; ring.style.top = `${(q.y - 10) / L[cur].H * 100}%`; ring.style.width = `${(q.w + 20) / L[cur].W * 100}%`; ring.style.height = `${(q.h + 20) / L[cur].H * 100}%`;
          };
          el.onpointerup = el.onpointercancel = () => { p = null; if (base) refresh(); };
          el.onkeydown = e => { const v = { ArrowLeft: [-.01, 0], ArrowRight: [.01, 0], ArrowUp: [0, -.015], ArrowDown: [0, .015] }[e.key]; if (!v) return; e.preventDefault(); const cls = el.className; change(() => act(loose(s), ...v), `move${cur}.${s.i}`); [...list.querySelectorAll('.grip')].find(g => g.className === cls)?.focus(); };
        }

        async function tap(b, cardPic) {
          finish();
          if (b.kind === 'text' && b.path !== 'pic' && !b.path.endsWith('.pic')) { sel = b.block; path = b.path; pal = ''; tray(); spots(); return type(b.path); }
          if (b.kind === 'icon') { sel = b.block; path = b.path; pal = pal === b.path ? '' : b.path; tray(); spots(); return; }
          await photo(cardPic ? null : b.block);
        }
        async function photo(block) {
          const f = await choosePhoto();
          if (!f) return;
          try { const src = await readPhoto(f); change(c => { if (block === null) { c.pic = src; if (c.art === 'none') c.art = 'right'; } else c.blocks[block].pic = src; }); note(''); }
          catch { note('That photo could not be opened. Try a JPG or PNG.'); }
        }

        /* typing: straight on the card when the letters are big enough, otherwise in a bar at the bottom of a phone */
        function finish() { const b = box; box = null; if (b) { b.remove(); drawCard(cur); } }
        const paths = () => L[cur].items.filter(b => b.kind === 'text' && b.path).map(b => b.path);
        function type(where) {
          const item = () => L[cur].items.find(b => b.path === where), k = widthOf() / L[cur].W, low = innerWidth < 760 || item().size * k < 13;
          let fit;
          const value = String(at(card().blocks, where) ?? ''), t = area({ value, spellcheck: true, ariaLabel: 'Your text' });
          t.oninput = () => { mark(`${cur}.${where}`); put(card().blocks, where, t.value); drawCard(cur, low ? '' : where); if (!low) fit(); later(); };
          t.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); finish(); spots(); } };
          if (low) {
            const next = () => { const p = paths(), n = p[p.indexOf(where) + 1]; if (!n) { finish(); spots(); return; } const b = L[cur].items.find(x => x.path === n); tap(b); };
            t.rows = 3;
            box = h('div', { className: 'type-sheet' }, t, h('div', { className: 'row' }, button('Next text', next), button('Done', () => { finish(); spots(); }, 'go')));
            document.body.append(box);
            list.children[cur].scrollIntoView({ block: 'start', behavior: 'smooth' });
          } else {
            fit = () => {
              const b = item() || layout(card(), d, { ...opt }).items.find(x => x.path === where);
              if (!b) return;
              const f = widthOf() / L[cur].W, lines = b.lines.flat().length, one = b.lines.every(x => x.length === 1);
              t.style.cssText = `left:${b.x * f}px;top:${b.y * f}px;width:${b.w * f + 2}px;height:${Math.max(b.h, b.size * b.lh) * f + 6}px;font:${fontCss(b.font, b.size * f, b.bold)};line-height:${(b.size * b.lh + (one && lines > 1 ? b.gap : 0)) * f}px;color:${b.color};caret-color:${b.color};text-align:${b.align};padding-left:${b.indent * f}px`;
            };
            t.className = 'on-card';
            box = t;
            list.children[cur].querySelector('.layer').append(t);
            drawCard(cur, where);
            fit();
            t.onblur = () => setTimeout(() => { if (box === t) { finish(); spots(); } }, 120);
          }
          t.focus({ preventScroll: true });
          t.setSelectionRange(value.length, value.length);
        }

        /* tools for the chosen block and card */
        const fresh1 = { p: () => ({ type: 'p', text: '' }), h: () => ({ type: 'h', text: '' }), list: () => ({ type: 'list', text: '' }), quote: () => ({ type: 'quote', text: '', by: '' }), image: () => ({ type: 'image', pic: '' }), table: () => ({ type: 'table', rows: [['', '', ''], ['', '', ''], ['', '', '']] }), bars: () => ({ type: 'chart', look: 'bars', items: [['First', '40'], ['Second', '65'], ['Third', '90']].map(([title, value]) => ({ title, value })) }) };
        fresh1.bars2 = () => ({ ...fresh1.bars(), look: 'columns' });
        const blank = look => ({ type: 'grid', look, items: ['star', 'bulb', 'check'].map(icon => ({ icon, title: '', text: '' })) });
        const ADD = [['p', 'Text'], ['h', 'Small heading'], ['list', 'List of points'], ...Object.entries(LOOKS), ['bars', 'Bar chart'], ['bars2', 'Column chart'], ['table', 'Table'], ['quote', 'Quote'], ['image', 'Photo']];
        const add = k => change(c => { const n = sel >= 0 ? sel + 1 : c.blocks.length; c.blocks.splice(n, 0, (fresh1[k] || (() => blank(k)))()); sel = n; path = ''; });
        // Changes one kind of block into another and keeps the words.
        function turn(b, k) {
          const items = b.items ? b.items.map(q => ({ icon: q.icon || iconFor(q.title), title: q.title, text: q.text ?? q.value ?? '' })) : b.rows ? b.rows.slice(1).map(r => ({ icon: iconFor(r[0] || ''), title: r[0] || '', text: r.slice(1).filter(Boolean).join(', ') })) : (b.text || '').split('\n').filter(x => x.trim()).map(x => { const m = x.match(/^(.{2,48}?)\s*:\s+(.+)$/); return { icon: iconFor(x), title: m ? m[1] : x, text: m ? m[2] : '' }; });
          const free = b.free ? { free: b.free } : {};
          if (LOOKS[k]) return { type: 'grid', look: k, items: items.length ? items : blank(k).items, ...free };
          if (k === 'bars' || k === 'bars2') return { type: 'chart', look: k === 'bars' ? 'bars' : 'columns', items: items.map(q => ({ title: q.title, value: /\d/.test(q.text) ? q.text : '0' })), ...free };
          if (k === 'table') return { type: 'table', rows: [['', ''], ...items.map(q => [q.title, q.text])], ...free };
          return { type: k, text: items.map(q => q.text ? `${q.title}: ${q.text.replace(/\n/g, ', ')}` : q.title).join('\n'), ...free };
        }
        function blockTools(c) {
          const b = c.blocks[sel];
          if (!b) return null;
          const kind = b.type === 'grid' ? b.look : b.type === 'chart' ? (b.look === 'bars' ? 'bars' : 'bars2') : b.type, kids = [], n = b.items?.length || 0, m = path.match(/^\d+\.(items|rows)\.(\d+)(?:\.(\d+))?/), one = m ? +m[2] : -1;
          if (['grid', 'chart', 'list', 'p', 'table'].includes(b.type)) { const s = select(ADD.filter(([k]) => !['h', 'quote', 'image'].includes(k)), kind); s.className = 'menu'; s.setAttribute('aria-label', 'Layout of this block'); s.onchange = () => change(x => { x.blocks[sel] = turn(b, s.value); path = ''; }); kids.push(s); }
          if (b.items) kids.push(small('Add item', () => change(() => b.items.splice(one >= 0 ? one + 1 : n, 0, b.type === 'chart' ? { title: '', value: '10' } : { icon: 'star', title: '', text: '' }))), small('Remove item', () => change(() => { b.items.splice(one >= 0 ? one : n - 1, 1); path = ''; })));
          if (b.items && n < 2) kids.at(-1).disabled = true;
          if (b.items && n > 7) kids.at(-2).disabled = true;
          if (b.rows) kids.push(small('Add row', () => change(() => b.rows.splice(one >= 0 ? one + 1 : b.rows.length, 0, b.rows[0].map(() => '')))), small('Remove row', () => change(() => { if (b.rows.length > 1) b.rows.splice(one >= 0 ? one : -1, 1); path = ''; })), small('Add column', () => change(() => b.rows.forEach(r => r.push('')))), small('Remove column', () => change(() => { if (b.rows[0].length > 1) b.rows.forEach(r => r.splice(m?.[3] ?? -1, 1)); path = ''; })));
          if (b.type === 'image') kids.push(small(b.pic ? 'Change photo' : 'Choose photo', () => photo(sel)));
          if (b.free) kids.push(small('Bigger', () => change(() => { b.free.k = Math.min(3, b.free.k * 1.1); }, `big${cur}.${sel}`)), small('Smaller', () => change(() => { b.free.k = Math.max(.25, b.free.k / 1.1); }, `big${cur}.${sel}`)), small('Put back in place', () => change(() => { delete b.free; })));
          else { const mv = q => change(x => { x.blocks.splice(sel + q, 0, ...x.blocks.splice(sel, 1)); sel += q; path = ''; }); kids.push(small('Up', () => mv(-1)), small('Down', () => mv(1))); kids.at(-2).disabled = !sel; kids.at(-1).disabled = sel === c.blocks.length - 1; }
          kids.push(small('Delete block', () => change(x => { x.blocks.splice(sel, 1); sel = -1; path = ''; })));
          const icons = pal && at(c.blocks, pal) !== undefined && h('div', { className: 'icons', role: 'group', ariaLabel: 'Icons' }, Object.keys(ICONS).map(k => { const e = h('button', { type: 'button', ariaLabel: k, onclick: () => { const p = pal; pal = ''; change(x => put(x.blocks, p, k)); } }, iconEl(k)); return e; }));
          return [h('div', { className: 'tray-row' }, h('b', {}, 'Block'), kids), icons];
        }
        function tray() {
          list.querySelectorAll('.tray').forEach(x => x.remove());
          const c = card(), el = list.children[cur];
          if (!el) return;
          const pics = select([['none', 'No picture'], ['right', 'Picture on the right'], ['left', 'Picture on the left'], ['top', 'Picture on top'], ['back', 'Picture behind']], c.art);
          pics.className = 'menu'; pics.setAttribute('aria-label', 'Picture'); pics.onchange = () => change(x => { x.art = pics.value; if (!x.pic && x.seed == null) x.seed = seed(); });
          const notes = area({ value: c.note || '', rows: 2, spellcheck: true, oninput: () => { mark(`note${cur}`); c.note = notes.value; later(); } });
          const wish = input({ placeholder: 'Such as: make it shorter, add an example, write it in Hindi', ariaLabel: 'What should AI change on this card?' }), send = button('Change it', () => improve(wish.value), 'go');
          wish.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); improve(wish.value); } };
          const improve = async want => {
            if (!want.trim()) return wish.focus();
            const i = cur, me = c, ctl = stop = new AbortController();
            send.disabled = true; send.textContent = 'Writing…'; note('AI is changing this card…');
            try { const next = await write.change(me, want, d.name, { signal: ctl.signal }); if (d.cards[i] !== me || !list.isConnected) return; mark(); d.cards[i] = next; sel = -1; path = ''; refresh(); note('Changed. Press Undo to get the old card back.'); }
            catch (e) { if (list.isConnected) note(e.message); }
            send.disabled = false; send.textContent = 'Change it';
          };
          const last = d.cards.length - 1, mv = n => { mark(); d.cards.splice(cur + n, 0, ...d.cards.splice(cur, 1)); cur += n; rebuild(true); };
          const up = small('Up', () => mv(-1)), down = small('Down', () => mv(1)), bin = small('Delete card', () => { mark(); d.cards.splice(cur, 1); cur = Math.min(cur, d.cards.length - 1); sel = -1; rebuild(true); });
          up.disabled = !cur; down.disabled = cur === last; bin.disabled = !last;
          el.lastChild.before(h('div', { className: 'tray' }, blockTools(c),
            h('div', { className: 'tray-row' }, h('b', {}, 'Card'), menu('Add block…', ADD, add), pics, c.art !== 'none' && small(c.pic ? 'Change photo' : 'Use my photo', () => photo(null)), c.art !== 'none' && small('New artwork', () => change(x => { x.pic = ''; x.seed = seed(); })), small('Strong colour', () => change(x => { x.tone = x.tone === 'cover' ? 'plain' : 'cover'; }), c.tone === 'cover'), small('Big title', () => change(x => { x.big = !x.big; }), !!c.big),
              small('Copy card', () => { mark(); d.cards.splice(cur + 1, 0, copy(c)); cur++; sel = -1; rebuild(true); }), up, down, bin),
            smart && h('div', { className: 'ai' }, field('Ask AI to change this card', wish), send, h('div', { className: 'tray-row' }, ['Make it shorter', 'Add more detail', 'Use simpler words', 'Try another layout'].map(t => small(t, () => improve(t))))),
            h('details', {}, h('summary', {}, 'Speaker notes'), field('Only you see these. They are saved in the PowerPoint file.', notes))));
          if (c.note) el.querySelector('details').open = innerWidth > 760;
        }

        const refresh = () => { finish(); drawCard(cur); tray(); spots(); later(); };
        const plus = i => h('button', { type: 'button', className: 'plus', ariaLabel: `Add a card after card ${i + 1}`, onclick: () => { mark(); d.cards.splice(i + 1, 0, { art: 'none', seed: seed(), pic: '', tone: 'plain', big: false, note: '', blocks: [{ type: 'title', text: '' }, { type: 'list', text: '' }] }); cur = i + 1; sel = 0; rebuild(true); } }, '+ Add card');
        function rebuild(show) {
          finish();
          list.replaceChildren(...d.cards.map((c, i) => {
            const cv = h('canvas', {}), layer = h('div', { className: 'layer' }), el = h('section', { className: 'onecard', ariaLabel: `Card ${i + 1}` }, h('div', { className: 'face' }, cv, layer), plus(i));
            cv.setAttribute('role', 'img');
            cv.onclick = e => { if (i !== cur) { choose(i); const s = document.elementsFromPoint(e.clientX, e.clientY).find(x => x.classList.contains('spot') && !x.classList.contains('under')); s?.click(); } else { finish(); sel = -1; path = pal = ''; tray(); spots(); } };
            return el;
          }));
          thumbs.replaceChildren(...d.cards.map((c, i) => { const b = h('button', { type: 'button', draggable: true, ariaLabel: `Go to card ${i + 1}`, onclick: () => { choose(i); list.children[i].scrollIntoView({ block: 'start', behavior: 'smooth' }); } }, h('span', {}, i + 1), newCanvas(1, 1)); b.ondragstart = e => { e.dataTransfer.setData('text/plain', i); }; b.ondragover = e => e.preventDefault(); b.ondrop = e => { e.preventDefault(); const from = +e.dataTransfer.getData('text/plain'); if (from === i || !(from >= 0)) return; mark(); d.cards.splice(i, 0, ...d.cards.splice(from, 1)); cur = i; rebuild(true); }; return b; }));
          d.cards.forEach((_, i) => drawCard(i));
          choose(cur, true);
          if (show) list.children[cur].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          later();
        }
        function choose(i, keepSel) {
          finish();
          if (!keepSel) { sel = -1; path = ''; } 
          pal = '';
          list.querySelectorAll('.layer').forEach(x => x.replaceChildren());
          cur = clamp(i, 0, d.cards.length - 1); typing = '';
          [...list.children].forEach((x, k) => x.classList.toggle('on', k === cur));
          [...thumbs.children].forEach((x, k) => k === cur ? x.setAttribute('aria-current', 'true') : x.removeAttribute('aria-current'));
          tray(); spots();
        }

        const undo = button('Undo', () => { const p = past.pop(); if (!p) return; const { cur: c, ...rest } = p; Object.assign(d, rest); cur = Math.min(c, d.cards.length - 1); sel = -1; typing = ''; undo.disabled = !past.length; name.value = d.name; size.value = d.size; grow.box.checked = d.grow; fontsReady(d.theme).then(() => rebuild(true)); });
        undo.disabled = true;
        const name = input({ value: d.name, ariaLabel: 'Name of the presentation', className: 'deckname', oninput: () => { mark('name'); d.name = name.value; later(); } });
        const size = select(Object.entries(SIZES).map(([k, v]) => [k, v[0]]), d.size), grow = check('Let long cards grow taller instead of using smaller text', d.grow);
        size.onchange = () => { mark(); d.size = size.value; rebuild(); };
        grow.box.onchange = () => { mark(); d.grow = grow.box.checked; rebuild(); };
        const design1 = h('details', { className: 'look' }, h('summary', {}, 'Theme and size'), themePicker(() => d.theme, async v => { mark(); d.theme = v; await fontsReady(v); if (d.theme === v) rebuild(); }), h('div', { className: 'pair' }, field('Card size', size), grow.el));
        go(h('div', { className: 'topbar' }, button('All presentations', async () => { finish(); clearTimeout(wait); await saveDeck(d); start(); }), name, h('div', { className: 'row' }, undo, button('Present', () => { finish(); present(d, cur, i => { choose(i); list.children[i]?.scrollIntoView({ block: 'nearest' }); }); }), saver('Save PDF', () => { finish(); return makePdf(d); }), saver('Save PowerPoint', () => { finish(); return makePptx(d); }, 'quiet'))),
          design1, status, h('div', { className: 'studio' }, thumbs, list));
        rebuild();
        if (fresh) { root.scrollIntoView({ block: 'start' }); note('Choose any words to change them. Choose a card to see its tools.'); }
        write.ready().then(v => { smart = v; if (v && list.isConnected && !box) tray(); });
        let was = innerWidth;
        const resize = () => { if (!list.isConnected) return removeEventListener('resize', resize); if (innerWidth === was) return; was = innerWidth; finish(); d.cards.forEach((_, i) => drawCard(i)); spots(); };
        addEventListener('resize', resize);
        addEventListener('hashchange', () => { box?.remove(); }, { once: true });
      }
      start();
    }
  };
}
