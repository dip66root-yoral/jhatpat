/* The site itself: menu, home page, adding files, options, running a tool, saving.
   Tools live in pdf-list.js, photo.js, media.js and panels.js. To add one, add an entry to J.tools there. */
{
  const { $, h, kb, plural, need, clamp, tools: TOOLS } = J;

  const CATS = {
    pdf: ['PDF', 'PDF tools', 'Merge, split, shrink, convert and mark PDFs.', 'M14 3H6v18h12V7zM14 3v4h4M9 12h6M9 16h6'],
    photo: ['Photo', 'Photo tools', 'Exact KB sizes, passport photos, crop and edit.', 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15.5 9h.01'],
    media: ['Video', 'Video and audio tools', 'Trim, shrink, join, and make GIFs or MP3s.', 'M3 6h12v12H3zM15 10l6-3v10l-6-3'],
    student: ['Study', 'Study tools', 'Slides, resume, CGPA, citations and notes.', 'M2 9l10-5 10 5-10 5zM6 11.5V17c3 2.500 9 2.500 12 0v-5.500'.replaceAll('.500', '.5')],
    everyday: ['Everyday', 'Everyday tools', 'QR codes, passwords, units, age and colours.', 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM17 14v6M14 17h6'],
    code: ['Code', 'Developer tools', 'JSON, Base64 and regex helpers.', 'M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14']
  };
  const inCat = c => Object.entries(TOOLS).filter(([, t]) => t.cat === c);
  const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const tile = d => `<i class="ico">${icon(d)}</i>`;

  const KINDS = { pdf: ['PDF', 'PDFs'], image: ['photo', 'JPG, PNG or WebP photos'], video: ['video', 'videos'], audio: ['sound file', 'sound files'] };
  function kindOf(f) {
    if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) return 'pdf';
    if (/^image\/(jpeg|png|webp|gif|bmp|avif)$/.test(f.type)) return 'image';
    if (/^video\//.test(f.type) || /\.(mp4|mov|m4v|webm|mkv)$/i.test(f.name)) return 'video';
    if (/^audio\//.test(f.type) || /\.(mp3|m4a|wav|ogg|flac|aac|opus)$/i.test(f.name)) return 'audio';
    return '';
  }
  const takes = (t, f) => !!t.takes && t.takes.split(' ').includes(kindOf(f));

  /* ---------- state ---------- */
  let id = '', S, result = null, job = 0;
  const opts = {};
  for (const k in TOOLS) opts[k] = Object.fromEntries((TOOLS[k].fields || []).map(f => [f.id, f.def]));
  const tool = () => TOOLS[id];
  const fresh = () => ({ items: [], past: [], file: null, bytes: null, doc: null });
  S = fresh();

  const show = part => {
    ['empty', 'work', 'busy', 'done'].forEach(x => $(x).hidden = x !== part);
    document.body.classList.toggle('working', part === 'work');
    if (part !== 'work') $('player').querySelector('video, audio')?.pause();
  };
  const say = text => { $('msg').hidden = !text; $('msg').textContent = text || ''; if (text) $('msg').scrollIntoView({ block: 'nearest' }); };
  const tick = f => { $('fill').style.width = `${Math.round(clamp(f || 0, 0, 1) * 100)}%`; };
  const breathe = () => new Promise(r => setTimeout(r, 30));
  const urls = new Set();
  const urlOf = blob => { const u = URL.createObjectURL(blob); urls.add(u); return u; };

  function explain(e) {
    console.error(e);
    const m = String(e && e.message || e);
    if (/encrypt|password/i.test(m)) return 'This PDF is locked with a password. If you know it, take it off with the PDF password tool first, then try again.';
    if (/No PDF header|Invalid PDF|parse/i.test(m)) return 'This file could not be read as a PDF. It may be damaged.';
    if (/memory|allocation/i.test(m)) return 'This file is too big for your device to handle. Try a smaller one, or use a laptop.';
    return m || 'Something went wrong. Please try again.';
  }

  function reset() {
    job++;
    S.cancel?.();
    S.doc?.destroy();
    S.bmp?.close();
    show('empty');
    $('player').replaceChildren();
    $('peek').replaceChildren();
    urls.forEach(u => URL.revokeObjectURL(u));
    urls.clear();
    S = fresh();
    result = null;
    say('');
    $('file').value = '';
  }

  /* ---------- menu and home page ---------- */
  J.menu.start(CATS, TOOLS);
  const QUICK = ['merge', 'compress', 'photo-compress', 'signature-resize', 'passport-photo', 'scan-to-pdf', 'remove-background', 'slides', 'sign-pdf', 'image-to-text', 'video-to-mp3', 'resume', 'qr-code'];
  $('howMany').textContent = `${Object.keys(TOOLS).length} free tools`;
  $('howSplit').textContent = `${Object.keys(TOOLS).length} tools in ${Object.keys(CATS).length} sections`;
  // Common jobs: a tool with its settings already chosen.
  const TASKS = [
    ['Photo to 50 KB', 'photo-compress', { level: 'target', kb: 50 }],
    ['Signature, 10 to 20 KB', 'signature-resize', { size: '140x60', most: 20, least: 10 }],
    ['PDF under 200 KB', 'compress', { level: 'target', kb: 200 }],
    ['PDF under 1 MB', 'compress', { level: 'target', kb: 1000 }],
    ['PNG to JPG', 'photo-convert', { type: 'image/jpeg' }],
    ['JPG to PNG', 'photo-convert', { type: 'image/png' }],
    ['WebP to JPG', 'photo-convert', { type: 'image/jpeg' }],
    ['Photo to WebP', 'photo-convert', { type: 'image/webp' }],
    ['35 × 45 mm photo', 'passport-photo', { size: '35x45', sheet: 'one' }],
    ['2 × 2 inch photo', 'passport-photo', { size: '51x51', sheet: 'one' }],
    ['Passport photos on a 4 × 6 sheet', 'passport-photo', { size: '35x45', sheet: '4x6' }],
    ['White background', 'remove-background', { back: '#ffffff' }],
    ['Video under 16 MB', 'compress-video', { level: 'target', mb: 16 }]
  ];
  $('quick').innerHTML = QUICK.map(k => `<a href="#${k}" data-c="${TOOLS[k].cat}">${icon(TOOLS[k].icon)}${TOOLS[k].name}</a>`).join('');
  $('tasks').innerHTML = TASKS.map(([name, k], i) => `<a href="#${k}" data-c="${TOOLS[k].cat}" data-i="${i}">${name}</a>`).join('');
  $('tasks').onclick = e => {
    const a = e.target.closest('a');
    if (!a) return;
    const [, k, o] = TASKS[a.dataset.i];
    opts[k] = { ...Object.fromEntries(TOOLS[k].fields.map(f => [f.id, f.def])), ...o };
  };
  $('tiles').innerHTML = Object.entries(CATS).map(([c, [name, title]]) => `<nav data-c="${c}" aria-label="${title}">${SCENES[c]}<h3><a href="#${c}-tools">${name}<span>${inCat(c).length} tools</span></a></h3><ul>${inCat(c).map(([k, t]) => `<li><a href="#${k}">${t.name}</a></li>`).join('')}</ul></nav>`).join('');
  // Nothing can be pointed at on a touch screen, so there each drawing plays when it comes into view.
  if (matchMedia('(hover: none)').matches && window.IntersectionObserver) {
    const seen = new IntersectionObserver(all => all.forEach(x => x.target.classList.toggle('on', x.isIntersecting)), { rootMargin: '-28% 0px -28% 0px' });
    $('tiles').querySelectorAll('.scene').forEach(s => seen.observe(s));
  }
  $('sections').innerHTML = Object.entries(CATS).map(([c, [, title, text, d]]) =>
    `<section class="group" data-c="${c}"><div class="top">${tile(d)}<h2>${title}</h2><p>${text}</p></div><div class="cards">${inCat(c).map(([k, t]) =>
      `<a class="tool" href="#${k}" data-k="${k}">${tile(t.icon)}<div><h3>${t.name}</h3><p>${t.blurb}</p></div></a>`).join('')}</div></section>`).join('');

  function centre(bar, el) { bar.scrollLeft = el.offsetLeft - bar.offsetLeft - (bar.clientWidth - el.offsetWidth) / 2; }
  function title(t) { document.title = t ? `${t} | Jhatpat` : 'Jhatpat, free online tools'; }

  // The home page also shows one section on its own ('pdf'), or every tool without the welcome part ('all').
  function home(cat) {
    id = cat ? `${cat}-tools` : 'home';
    reset();
    $('home').hidden = false;
    $('toolpage').hidden = true;
    document.body.classList.remove('working');
    hold([]);
    const head = cat && (cat === 'all' ? 'All tools' : CATS[cat][1]);
    J.menu.at(cat === 'all' ? id : cat || 'home');
    title(head);
    $('home').classList.toggle('one', !!cat && cat !== 'all');
    $('listHead').hidden = !cat;
    $('listHead').textContent = head || '';
    $('hero').hidden = $('start').hidden = $('why').hidden = !!cat;
    $('sections').hidden = !cat;
    document.querySelectorAll('.group').forEach(g => g.hidden = !!CATS[cat] && g.dataset.c !== cat);
  }
  function pick(k) {
    id = k;
    reset();
    const t = tool(), panel = t.mode === 'panel';
    $('home').hidden = true;
    $('toolpage').hidden = false;
    J.menu.at(t.cat, k);
    title(t.name);
    $('nav').innerHTML = inCat(t.cat).map(([x, y]) => `<a href="#${x}" ${x === k ? 'aria-current="page"' : ''}>${y.tab}</a>`).join('');
    centre($('nav'), $('nav').querySelector('[aria-current]'));
    $('toolpage').dataset.c = t.cat;
    $('where').innerHTML = `<a href="#${t.cat}-tools">${CATS[t.cat][1]}</a>`;
    $('name').textContent = t.name;
    $('blurb').textContent = t.blurb;
    $('sheet').hidden = panel;
    $('panel').hidden = !panel;
    $('panel').replaceChildren();
    J.give = null;
    $('stepsBox').hidden = !t.steps;
    $('steps').innerHTML = (t.steps || []).map(x => `<li>${x}</li>`).join('');
    $('tip').textContent = t.tip;
    if (panel) {
      document.body.classList.remove('working');
      const root = h('div');
      $('panel').append(root);
      Promise.resolve().then(() => t.panel(root)).catch(e => root.replaceChildren(h('p', {}, explain(e))));
      return;
    }
    const one = { pdf: 'a PDF', image: 'a photo', video: 'a video', 'video audio': 'a video or sound file' }[t.takes], phone = matchMedia('(pointer: coarse)').matches;
    const drop = t.drop || (t.many ? 'Drop photos here' : `Drop ${one} here`);
    $('dropText').textContent = phone ? drop.replace(/^Drop (.*) here$/, 'Add $1') : drop;
    $('choose').textContent = t.many ? 'Choose files' : 'Choose file';
    $('file').accept = t.accept;
    $('file').multiple = !!t.many;
    $('go').textContent = t.go;
    $('add').hidden = !t.many;
    $('undo').hidden = !['files', 'pages'].includes(t.mode);
    $('sampleRow').hidden = t.cat === 'media';
    $('grid').hidden = ['edit', 'play'].includes(t.mode);
    $('edit').hidden = t.mode !== 'edit';
    $('play').hidden = t.mode !== 'play';
    fields();
  }
  function route() {
    const k = location.hash.slice(1) || 'home', cat = k.endsWith('-tools') && k.slice(0, -6);
    if (k === id || !(k === 'home' || cat === 'all' || CATS[cat] || TOOLS[k])) return;
    TOOLS[k] ? pick(k) : home(cat);
    scrollTo(0, 0);
    (TOOLS[k] ? $('name') : cat ? $('listHead') : null)?.focus({ preventScroll: true });
  }
  addEventListener('hashchange', route);
  addEventListener('popstate', route);

  /* ---------- home page: file first, then choose the tool ---------- */
  let held = [];
  function hold(files) {
    const all = [...files];
    held = all.filter(kindOf);
    const count = {};
    held.forEach(f => count[kindOf(f)] = (count[kindOf(f)] || 0) + 1);
    const fits = Object.entries(TOOLS).filter(([, t]) => { const n = held.filter(f => takes(t, f)).length; return n && (n === 1 || t.many); });
    $('hold').hidden = held.length > 0;
    $('held').hidden = !held.length;
    $('homeMsg').hidden = held.length === all.length;
    $('homeMsg').textContent = held.length ? 'Some files were left out, because no tool here can open them.' : 'No tool here can open that kind of file yet. Try a PDF, photo, video or sound file.';
    $('homeFile').value = '';
    if (!held.length) return;
    $('heldName').textContent = held.length === 1 ? held[0].name : Object.entries(count).map(([k, n]) => plural(n, KINDS[k][0])).join(' and ');
    $('acts').innerHTML = fits.map(([k, t]) => `<button type="button" data-c="${t.cat}" data-k="${k}">${icon(t.icon)}${Object.keys(count).length > 1 ? t.name : t.tab}</button>`).join('');
    $('heldName').focus({ preventScroll: true });
  }
  function openWith(k, files) {
    history.pushState(null, '', `#${k}`);
    pick(k);
    scrollTo(0, 0);
    if (TOOLS[k].mode === 'panel') { setTimeout(() => J.give?.(files.filter(f => takes(TOOLS[k], f))), 30); return; }
    add(files.filter(f => takes(TOOLS[k], f)));
  }
  $('homeFile').onchange = e => e.target.files.length && hold(e.target.files);
  $('homeSample').onclick = async () => { try { hold([await J.samplePhoto()]); } catch (e) { console.error(e); } };
  $('drophold').onclick = () => { hold([]); $('homeFile').focus(); };
  J.openWith = openWith;
  $('acts').onclick = e => { const b = e.target.closest('[data-k]'); if (b) openWith(b.dataset.k, held); };

  /* ---------- options ---------- */
  function fields() {
    const o = opts[id], list = (tool().fields || []).filter(f => !f.when || f.when(o));
    $('fields').innerHTML = list.map(f => {
      const at = `id="o-${f.id}" name="${f.id}"`;
      if (f.type === 'radio') return `<fieldset><legend>${f.label}</legend>${f.opts.map(([v, l, s]) => `<label><input type="radio" id="o-${f.id}-${v.replace(/\W/g, '')}" name="${f.id}" value="${v}" ${o[f.id] === v ? 'checked' : ''}><span>${l}${s ? `<small>${s}</small>` : ''}</span></label>`).join('')}</fieldset>`;
      if (f.type === 'select') return `<label class="field"><span>${f.label}</span><select ${at}>${f.opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>`;
      if (f.type === 'textarea') return `<label class="field"><span>${f.label}</span><textarea ${at} rows="2" maxlength="300"></textarea></label>`;
      if (f.type === 'check') return `<label class="tick"><input type="checkbox" ${at}><span>${f.label}</span></label>`;
      if (f.type === 'time') return `<div class="field"><label for="o-${f.id}">${f.label}: <output id="t-${f.id}"></output></label><input type="range" ${at} min="0" max="${Math.floor((S.info?.length || 0) * 10) / 10}" step="0.1"><button class="quiet" type="button" data-now="${f.id}">Use the player's position</button></div>`;
      const lim = ['min', 'max', 'maxlength', 'step'].filter(a => a in f).map(a => `${a}="${f[a]}"`).join(' ');
      return `<label class="field"><span>${f.label}${f.type === 'range' ? ` <output id="t-${f.id}"></output>` : ''}</span><input type="${f.type}" ${at} ${lim} ${f.type === 'number' ? `inputmode="decimal" ${f.opt ? '' : 'required'}` : ''} autocomplete="off">${f.hint ? `<small>${f.hint}</small>` : ''}</label>`;
    }).join('');
    if (id === 'unwatermark' && o.how === 'find' && S.found) $('fields').append(found());
    // Typed values go in as values, never as markup.
    for (const f of list) { const el = $(`o-${f.id}`); if (!el) continue; f.type === 'check' ? el.checked = o[f.id] : el.value = o[f.id]; }
    readouts();
  }
  function readouts() {
    for (const f of tool().fields || []) { const out = $(`t-${f.id}`); if (out) out.textContent = f.type === 'time' ? J.media.clock(+opts[id][f.id]) : opts[id][f.id]; }
    $('playNote').textContent = S.info && tool().note ? tool().note(S, opts[id]) : '';
  }
  // The list of things that could be the watermark, each with a small picture.
  function found() {
    const box = h('fieldset', {}, h('legend', {}, S.found.length ? 'What to remove' : 'No separate watermark found'));
    if (!S.found.length) box.append(h('p', {}, 'It may be part of the page picture. Choose "Fade it out" to try that.'));
    S.found.forEach((m, i) => box.append(h('label', {}, h('input', { type: 'checkbox', id: `m-${i}`, checked: m.on, data: { mark: i } }), m.pic, h('span', {}, m.label, h('small', {}, `On ${plural(m.pages, 'page')}`)))));
    return box;
  }
  $('opts').oninput = e => {
    const el = e.target, t = tool(), o = opts[id];
    if (el.dataset.mark) { S.found[el.dataset.mark].on = el.checked; return; }
    if (!el.name) return;
    o[el.name] = el.type === 'checkbox' ? el.checked : el.value;
    const f = t.fields.find(x => x.id === el.name), swaps = ['radio', 'select', 'check'].includes(f.type) || ['w', 'h'].includes(f.id);
    if (swaps && t.fields.some(x => x.when)) {
      const now = t.fields.filter(x => !x.when || x.when(o)).map(x => x.id).join(), shown = [...new Set([...$('fields').querySelectorAll('[name]')].map(x => x.name))].join();
      if (now !== shown || f.type === 'radio') { const at = el.id; fields(); $(at)?.focus(); }
    }
    if (t.mode === 'edit' && S.bmp) { if (f.type === 'select') t.changed?.(S, o); board(); }
    else if (f.type === 'radio' && !['play', 'edit'].includes(t.mode)) draw();
    if (f.type === 'time') { const p = $('player').querySelector('video, audio'); if (p) { p.pause(); p.currentTime = +el.value; } }
    readouts();
    if (el.name === 'range') marks();
  };
  $('fields').addEventListener('click', e => {
    const k = e.target.dataset.now, p = $('player').querySelector('video, audio');
    if (!k || !p) return;
    opts[id][k] = Math.round(p.currentTime * 10) / 10;
    $(`o-${k}`).value = opts[id][k];
    readouts();
  });
  const chosen = () => { try { return PdfTools.parseRange(opts.split.range, S.items.length); } catch { return []; } };
  function marks() {
    const on = opts.split.how === 'pick' ? chosen() : [];
    [...$('grid').children].forEach((c, i) => {
      c.classList.toggle('on', on.includes(i + 1));
      c.querySelector('.pic').setAttribute('aria-pressed', on.includes(i + 1));
    });
  }

  /* ---------- adding files ---------- */
  async function add(files) {
    files = [...files];
    const t = tool(), kind = t.takes.split(' ')[0], good = files.filter(f => takes(t, f)), bad = files.length - good.length;
    let warn = bad ? `${plural(bad, 'file')} skipped. This tool takes ${t.takes.split(' ').map(k => KINDS[k][1]).join(' or ')}.` : '';
    if (!t.many && good.length > 1) warn = `This tool takes one file at a time, so only ${good[0].name} was added.`;
    say('');
    if (!good.length) return say(warn || 'No file was chosen.');
    const mine = ++job, back = S.items.length ? 'work' : 'empty';
    show('busy'); tick(0); $('busyText').textContent = 'Opening…'; $('busyNote').textContent = '';
    try { if (t.lib) await need(t.lib); if (kind !== 'pdf' && t.lib === 'pdf') await need('pdf'); }
    catch (e) { if (mine !== job) return; show(back); return say(explain(e)); }
    const extra = [];
    let single = null;
    for (const file of t.many ? good : good.slice(0, 1)) {
      try {
        if (kind === 'pdf') {
          const bytes = new Uint8Array(await file.arrayBuffer()), doc = await PdfTools.view(bytes);
          if (t.many) {
            const pic = await PdfTools.renderPage(doc, 1, thumb(await doc.getPage(1)));
            extra.push({ file, bytes, pic, sub: `${plural(doc.numPages, 'page')}, ${kb(file.size)}` });
            doc.destroy();
          } else single = { file, bytes, doc };
        } else if (kind === 'image') {
          const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new Error('this photo could not be opened.'); });
          if (t.many) { extra.push({ file, url: urlOf(file), sub: `${bmp.width} × ${bmp.height}, ${kb(file.size)}` }); bmp.close(); }
          else single = { file, bmp };
        } else if (t.many) {
          const info = await J.media.info(file);
          extra.push({ file, info, pic: info.pic, sub: `${J.media.clock(info.length)}, ${kb(file.size)}` });
        } else single = { file };
      } catch (e) { warn = `${file.name}: ${explain(e)}`; }
      if (mine !== job) return;
      tick((extra.length + 1) / (good.length + 1));
    }
    if (single) {
      S = { ...S, ...single, past: [], items: single.doc ? Array.from({ length: single.doc.numPages }, (_, i) => ({ n: i + 1, rot: 0 })) : [{ file: single.file }] };
      if (id === 'split') opts.split.range = '1';
      if (t.open) {
        if (id === 'unwatermark') $('busyText').textContent = 'Looking for watermarks…';
        tick(0);
        try { await t.open(S, f => mine === job && tick(f), opts[id]); } catch (e) { if (mine !== job) return; const m = explain(e); reset(); return say(m); }
        if (mine !== job) return;
      }
      if (t.mode === 'play') play();
      fields();
    } else if (extra.length) {
      if (S.items.length) S.past.push([...S.items]);
      S.items = [...S.items, ...extra];
    }
    $('file').value = '';
    if (!S.items.length) { show('empty'); return say(warn); }
    show('work');
    draw();
    say(warn);
  }
  const thumb = page => { const v = page.getViewport({ scale: 1 }); return 300 / Math.max(v.width, v.height); };
  function play() {
    const v = h(S.info?.video === false ? 'audio' : 'video', { src: urlOf(S.file), controls: true, playsInline: true, preload: 'metadata' });
    v.onerror = () => { $('playNote').textContent = 'This browser cannot play this format, but the tool may still work.'; };
    $('player').replaceChildren(v);
  }

  $('file').onchange = e => e.target.files.length && add(e.target.files);
  $('add').onclick = () => $('file').click();
  const unlit = () => ['drop', 'folder'].forEach(x => $(x).classList.remove('over'));
  const holdsFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
  addEventListener('dragover', e => { if (holdsFiles(e)) { e.preventDefault(); $('drop').classList.add('over'); $('folder').classList.add('over'); } });
  addEventListener('dragleave', e => { if (!e.relatedTarget) unlit(); });
  addEventListener('drop', e => {
    unlit();
    if (!holdsFiles(e) || e.target.closest?.('#panel')) return;
    e.preventDefault();
    if (!tool()) { if (id !== 'home') location.hash = 'home'; const f = [...e.dataTransfer.files]; setTimeout(() => $('hero').hidden || hold(f), 60); return; }
    if (tool().mode === 'panel' || !$('busy').hidden) return;
    if (!$('done').hidden || !tool().many) reset();
    add(e.dataTransfer.files);
  });
  $('sample').onclick = async () => {
    try {
      if (tool().takes === 'image') return add([await J.samplePhoto()]);
      await need('pdf');
      const f = async (n, p, fn = b => b) => new File([await fn(await PdfTools.sample(n, p))], `${n}.pdf`, { type: 'application/pdf' });
      if (id === 'unwatermark') return add([await f('Sample with watermark', 3, b => PdfTools.watermark(b, { text: 'DRAFT', color: '#e23d68', opacity: 30, angle: '45' }))]);
      add(tool().many ? [await f('Sample notes', 3), await f('Sample report', 2)] : [await f('Sample report', 6)]);
    } catch (e) { say(explain(e)); }
  };

  /* ---------- the photo board ---------- */
  let scale = 1, asked = 0;
  function board() {
    cancelAnimationFrame(asked);
    asked = requestAnimationFrame(() => {
      const t = tool();
      if (t?.mode !== 'edit' || !S.bmp) return;
      const o = opts[id], c = $('board'), [W, H] = t.frame(S, o), dpr = Math.min(2, devicePixelRatio || 1), room = $('edit').clientWidth || 600;
      const k = Math.min(room / W, Math.max(260, innerHeight * .62) / H, 3), show = [W * k, H * k];
      scale = k * dpr;
      c.width = Math.round(show[0] * dpr); c.height = Math.round(show[1] * dpr);
      c.style.width = `${show[0]}px`; c.style.height = `${show[1]}px`;
      const g = c.getContext('2d', { willReadFrequently: !!t.after });
      g.setTransform(scale, 0, 0, scale, 0, 0);
      g.save(); t.draw(g, S, o); g.restore();
      g.setTransform(1, 0, 0, 1, 0, 0);
      t.after?.(g, c.width, c.height, S, o);
      g.setTransform(scale, 0, 0, scale, 0, 0);
      t.over?.(g, S, o, scale);
      c.classList.toggle('drag', !!t.drag);
      c.tabIndex = t.drag ? 0 : -1;
      $('boardNote').textContent = t.info ? t.info(S, o) : t.drag ? 'Drag to move it.' : '';
    });
  }
  function full() {
    const t = tool(), o = opts[id], [W, H] = t.frame(S, o), c = J.newCanvas(W, H), g = c.getContext('2d');
    g.save(); t.draw(g, S, o); g.restore();
    t.after?.(g, c.width, c.height, S, o);
    return c;
  }
  addEventListener('resize', board);
  let from = null;
  const spot = e => { const r = $('board').getBoundingClientRect(), dpr = $('board').width / r.width; return { x: (e.clientX - r.left) * dpr / scale, y: (e.clientY - r.top) * dpr / scale }; };
  $('board').onpointerdown = e => {
    if (!tool().drag) return;
    $('board').setPointerCapture(e.pointerId);
    from = spot(e);
    tool().drag(S, opts[id], from, null, scale);
  };
  $('board').onpointermove = e => { if (from) { tool().drag(S, opts[id], spot(e), from, scale); board(); } };
  $('board').onpointerup = $('board').onpointercancel = () => { from = null; };
  $('board').onkeydown = e => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (d && tool().nudge) { e.preventDefault(); tool().nudge(S, opts[id], ...d); board(); }
  };

  /* ---------- the grid ---------- */
  const ICON = {
    left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', turn: 'M20 12a8 8 0 1 1-2.5-5.8M20 3v5h-5', bin: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13'
  };
  const lazy = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { lazy.unobserve(e.target); e.target.paint(); } }), { rootMargin: '300px' });
  const moves = () => ['files', 'pages'].includes(tool().mode);

  function draw() {
    const t = tool(), n = S.items.length;
    $('count').textContent = S.file ? `${S.file.name}, ${S.doc ? `${plural(n, 'page')}, ` : S.bmp ? `${S.bmp.width} × ${S.bmp.height}, ` : ''}${kb(S.file.size)}` : plural(n, { image: 'photo', video: 'clip' }[t.takes] || 'file');
    $('undo').disabled = !S.past.length;
    $('go').disabled = !n;
    if (t.mode === 'edit') return board();
    if (t.mode === 'play') return;
    const g = $('grid'), top = g.scrollTop;
    lazy.disconnect();
    g.replaceChildren(...S.items.map((it, i) => {
      const li = document.createElement('li'), label = it.file ? it.file.name : `Page ${it.n}`;
      li.className = 'card';
      li.dataset.i = i;
      const pic = document.createElement(t.mode === 'pick' && opts.split.how === 'pick' ? 'button' : 'div');
      pic.className = 'pic';
      if (pic.tagName === 'BUTTON') { pic.type = 'button'; pic.setAttribute('aria-label', label); }
      if (it.url) { const im = new Image(); im.src = it.url; im.alt = ''; im.draggable = false; pic.append(im); }
      else if (it.pic) pic.append(it.pic);
      else if (S.doc) {
        const doc = S.doc;
        li.paint = async () => {
          try {
            it.pic = await PdfTools.renderPage(doc, it.n, thumb(await doc.getPage(it.n)));
            turn(it);
            if (pic.isConnected) pic.replaceChildren(it.pic);
          } catch (e) { if (doc === S.doc) console.warn(e); }
        };
        lazy.observe(li);
      }
      turn(it);
      const cap = h('div', { className: 'cap', title: label }, label, it.sub && h('small', {}, it.sub));
      li.append(pic, cap);
      if (moves()) {
        li.draggable = true;
        const bar = document.createElement('div');
        bar.className = 'tools';
        const acts = [['left', 'Move earlier', i === 0], ...(t.mode === 'pages' ? [['turn', 'Rotate']] : []), ['bin', 'Remove'], ['right', 'Move later', i === n - 1]];
        bar.innerHTML = acts.map(([a, l, off]) => `<button type="button" data-a="${a}" title="${l}" ${off ? 'disabled' : ''}>${icon(ICON[a])}</button>`).join('');
        for (const b of bar.children) b.setAttribute('aria-label', `${b.title}: ${label}`);
        li.append(bar);
      }
      return li;
    }));
    g.scrollTop = top;
    if (t.mode === 'pick') marks();
  }
  const turn = it => { if (it.pic && it.n) it.pic.style.transform = it.rot ? `rotate(${it.rot}deg) scale(${it.rot % 180 ? .72 : 1})` : ''; };
  const change = items => { S.past.push(S.items); S.items = items; say(''); draw(); };
  function shift(a, b) {
    if (a === b) return;
    const list = [...S.items];
    list.splice(b, 0, ...list.splice(a, 1));
    change(list);
  }

  $('grid').onclick = e => {
    const li = e.target.closest('.card'), b = e.target.closest('[data-a]');
    if (!li) return;
    const i = +li.dataset.i;
    if (b) {
      const a = b.dataset.a, j = a === 'left' ? i - 1 : a === 'right' ? i + 1 : i;
      if (a === 'left' || a === 'right') shift(i, j);
      if (a === 'turn') change(S.items.map((x, k) => k === i ? { ...x, rot: (x.rot + 90) % 360 } : x));
      if (a === 'bin') change(S.items.filter((_, k) => k !== i));
      const c = $('grid').children[Math.min(j, S.items.length - 1)], next = c?.querySelector(`[data-a=${a}]`);
      (next && !next.disabled ? next : c?.querySelector('[data-a=bin]') || $('undo')).focus();
    } else if (tool().mode === 'pick' && opts.split.how === 'pick' && e.target.closest('.pic')) {
      const p = chosen(), n = i + 1;
      opts.split.range = PdfTools.toRange(p.includes(n) ? p.filter(x => x !== n) : [...p, n]);
      $('o-range').value = opts.split.range;
      marks();
    }
  };
  let lift = -1;
  const clearTarget = () => document.querySelectorAll('.target').forEach(x => x.classList.remove('target'));
  const land = () => { lift = -1; clearTarget(); document.querySelectorAll('.card.drag').forEach(x => x.classList.remove('drag')); };
  $('grid').ondragstart = e => { const c = e.target.closest?.('.card'); if (!c || held1) return; lift = +c.dataset.i; c.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); };
  $('grid').ondragover = e => { if (lift < 0) return; e.preventDefault(); clearTarget(); e.target.closest('.card')?.classList.add('target'); };
  $('grid').ondrop = e => { const c = e.target.closest('.card'); if (lift < 0) return; e.preventDefault(); if (c) shift(lift, +c.dataset.i); };
  $('grid').ondragend = land;

  // Touch: hold a card for a moment, then drag it. A quick swipe still scrolls.
  let held1 = null;
  const drop1 = () => { clearTimeout(held1?.wait); held1 = null; };
  $('grid').addEventListener('touchstart', e => {
    drop1();
    const c = e.target.closest('.card'), p = e.touches[0];
    if (!c || !moves() || e.touches.length > 1 || e.target.closest('[data-a]')) return;
    held1 = { x: p.clientX, y: p.clientY, on: false, wait: setTimeout(() => { if (!held1) return; held1.on = true; lift = +c.dataset.i; c.classList.add('drag'); navigator.vibrate?.(15); }, 320) };
  }, { passive: true });
  $('grid').addEventListener('touchmove', e => {
    if (!held1) return;
    const p = e.touches[0];
    if (!held1.on) { if (Math.hypot(p.clientX - held1.x, p.clientY - held1.y) > 9) drop1(); return; }
    e.preventDefault();
    const g = $('grid'), r = g.getBoundingClientRect();
    if (p.clientY > r.bottom - 40) g.scrollTop += 10; else if (p.clientY < r.top + 40) g.scrollTop -= 10;
    clearTarget();
    document.elementFromPoint(p.clientX, p.clientY)?.closest('.card')?.classList.add('target');
  }, { passive: false });
  $('grid').addEventListener('touchend', e => {
    if (held1?.on) { e.preventDefault(); const c = document.querySelector('.card.target'), a = lift; land(); if (c) shift(a, +c.dataset.i); }
    drop1();
  });
  $('grid').addEventListener('touchcancel', () => { drop1(); land(); });
  $('grid').addEventListener('contextmenu', e => { if (held1 || lift >= 0) e.preventDefault(); });

  $('undo').onclick = () => { if (S.past.length) { S.items = S.past.pop(); S.items.forEach(turn); draw(); } };
  $('clear').onclick = reset;

  /* ---------- run and save ---------- */
  $('opts').onsubmit = async e => {
    e.preventDefault();
    const t = tool();
    say('');
    if (S.items.length < (t.min || 1)) return say(t.need || 'Add a file first.');
    const mine = ++job, state = S;
    show('busy'); tick(0); $('busyText').textContent = 'Working on it…'; $('busyNote').textContent = t.busy || '';
    $('busy').scrollIntoView({ block: 'nearest' });
    await breathe();
    try {
      const r = await t.run(state, { ...opts[id] }, f => mine === job && tick(f), full, m => { if (mine === job) $('busyText').textContent = m; });
      if (mine !== job) return;
      result = r;
      $('doneName').textContent = r.name;
      $('doneNote').textContent = r.plain ? r.note : [r.note, `${kb(r.blob.size)}.`].filter(Boolean).join(' ');
      $('save').textContent = 'Save file';
      const file = new File([r.blob], r.name, { type: r.blob.type }), kind = kindOf(file);
      let peek = r.peek;
      if (!peek && kind === 'image') peek = h('img', { src: urlOf(r.blob), alt: 'Your finished picture' });
      if (!peek && (kind === 'video' || kind === 'audio')) peek = h(kind, { src: urlOf(r.blob), controls: true, playsInline: true });
      $('peek').replaceChildren(...(peek ? [peek] : []));
      const next = kind ? Object.entries(TOOLS).filter(([k, x]) => takes(x, file) && (k !== id || x.again)) : [];
      $('chain').hidden = !next.length;
      $('chainTools').innerHTML = next.map(([k, x]) => `<button class="quiet" type="button" data-k="${k}">${x.tab}</button>`).join('');
      show('done');
      $('sheet').scrollIntoView({ block: 'nearest' });
      $('save').focus({ preventScroll: true });
    } catch (err) {
      if (mine !== job) return;
      show('work');
      if (t.mode === 'edit') board();
      say(explain(err));
    }
  };
  $('stop').onclick = () => {
    job++;
    try { Promise.resolve(S.cancel?.()).catch(() => {}); } catch {}
    if (!S.items.length) return reset();
    show('work');
    draw();
  };
  $('back').onclick = () => { say(''); show('work'); if (tool().mode === 'edit') board(); };
  $('again').onclick = reset;
  // Carry the finished file straight into another tool.
  $('chainTools').onclick = e => {
    const k = e.target.dataset.k;
    if (k) openWith(k, [new File([result.blob], result.name, { type: result.blob.type })]);
  };
  $('save').onclick = async () => {
    say('');
    const problem = await J.save(result.name, result.blob);
    if (problem) say(problem); else $('save').textContent = 'Saved. Save again';
  };

  /* ---------- start ---------- */
  const start = d => {
    for (const k in d.opts || {}) if (opts[k]) Object.assign(opts[k], d.opts[k]);
    const k = location.hash.slice(1) || d.id || 'home', cat = k.endsWith('-tools') && k.slice(0, -6);
    TOOLS[k] ? pick(k) : home(CATS[cat] || cat === 'all' ? cat : '');
  };
  const hot = self.claude?.hot;
  hot?.snapshot?.(() => ({ id, opts }));
  hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
}
