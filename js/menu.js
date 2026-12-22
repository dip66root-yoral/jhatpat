/* The menu at the side (a drawer on phones) and the quick search box.
   app.js calls J.menu.start(sections, tools) once, then J.menu.at(section, tool) each time the page changes. */
{
  const { $, h, keep } = J;
  const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const CHEVRON = 'M9 6l6 6-6 6';
  const wide = matchMedia('(min-width: 1080px)');
  let CATS, TOOLS, here = '', section = '';

  // Tool ids only, kept in this browser.
  const read = k => { const v = keep.get(k); return Array.isArray(v) ? v.filter(x => typeof x === 'string' && TOOLS[x]) : []; };
  let recent = [], stars = [];

  /* ---------- side menu ---------- */
  const opened = new Set();
  const link = k => `<li><a href="#${k}" data-k="${k}"${k === here ? ' aria-current="page"' : ''}>${TOOLS[k].name}</a></li>`;
  const badged = k => `<li data-c="${TOOLS[k].cat}"><a href="#${k}" data-k="${k}">${icon(TOOLS[k].icon)}${TOOLS[k].name}</a></li>`;

  function group(key, name, d, list, none) {
    return `<li><button class="line" type="button" data-open="${key}" aria-expanded="${opened.has(key)}" aria-controls="in-${key}">${icon(d)}<span>${name}</span><small>${list.length || ''}</small><i class="turn">${icon(CHEVRON)}</i></button>
      <ul class="inner mine" id="in-${key}" ${opened.has(key) ? '' : 'hidden'}>${list.length ? list.map(badged).join('') : `<li class="none">${none}</li>`}</ul></li>`;
  }
  function draw() {
    $('mine').innerHTML = `<li><a class="line" href="#home"${here === 'home' ? ' aria-current="page"' : ''}>${icon('M4 11l8-7 8 7v9h-5v-6H9v6H4z')}<span>Home</span></a></li>`
      + group('recent', 'Recent', 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z', recent, 'Tools you open will show here.')
      + group('stars', 'Favourites', 'M12 4l2.5 5.1 5.5.8-4 3.9 1 5.6-5-2.7-5 2.7 1-5.6-4-3.9 5.5-.8z', stars, 'Open a tool and press the star to keep it here.');
    $('secs').innerHTML = Object.entries(CATS).map(([c, [name, title, , d]]) => {
      const list = Object.keys(TOOLS).filter(k => TOOLS[k].cat === c), open = opened.has(c);
      return `<li data-c="${c}"><div class="line${c === section ? ' now' : ''}"><a href="#${c}-tools"${here === `${c}-tools` ? ' aria-current="page"' : ''}><i class="badge">${icon(d)}</i><span>${name}</span><small>${list.length}<span class="hide"> tools</span></small></a>
        <button class="turn" type="button" data-open="${c}" aria-expanded="${open}" aria-controls="in-${c}" aria-label="Show ${title}">${icon(CHEVRON)}</button></div>
        <ul class="inner" id="in-${c}" ${open ? '' : 'hidden'}>${list.map(link).join('')}</ul></li>`;
    }).join('');
  }
  function flip(e) {
    const b = e.target.closest('[data-open]');
    if (!b) return;
    const key = b.dataset.open, on = !opened.has(key);
    on ? opened.add(key) : opened.delete(key);
    b.setAttribute('aria-expanded', on);
    $(`in-${key}`).hidden = !on;
  }

  /* ---------- drawer on phones ---------- */
  const rest = () => document.querySelectorAll('body > :is(header, main, footer)');
  function drawer(on) {
    if (on === document.body.classList.contains('drawer')) return;
    document.body.classList.toggle('drawer', on);
    $('shade').hidden = !on;
    rest().forEach(x => x.inert = on);
    $('openMenu').setAttribute('aria-expanded', on);
    (on ? $('closeMenu') : $('openMenu')).focus({ preventScroll: true });
  }

  /* ---------- star on the tool page ---------- */
  function star() {
    const on = stars.includes(here);
    $('star').setAttribute('aria-pressed', on);
    $('star').title = on ? 'Remove from favourites' : 'Add to favourites';
  }

  /* ---------- quick search ---------- */
  const SMALL = ['a', 'the', 'to', 'my', 'of', 'in'];
  let spot = 0;
  function find(text) {
    const words = text.toLowerCase().split(/\s+/).filter(x => x && !SMALL.includes(x));
    if (!words.length) return null;
    return Object.entries(TOOLS).map(([k, t]) => {
      const name = ` ${t.name.toLowerCase()}`, all = `${name} ${t.blurb} ${t.words} ${CATS[t.cat][1]}`.toLowerCase();
      return [k, words.every(w => all.includes(w)) ? words.reduce((n, w) => n + (name.includes(` ${w}`) ? 3 : name.includes(w) ? 2 : 1), 0) : 0];
    }).filter(x => x[1]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  }
  function hits() {
    const found = find($('q').value), used = new Set();
    const part = (title, list) => {
      list = list.filter(k => !used.has(k));
      list.forEach(k => used.add(k));
      return list.length ? `${title ? `<p role="presentation">${title}</p>` : ''}${list.map(k =>
        `<div role="option" id="hit-${k}" data-k="${k}" data-c="${TOOLS[k].cat}"><i class="badge">${icon(TOOLS[k].icon)}</i><span>${TOOLS[k].name}</span><small>${CATS[TOOLS[k].cat][0]}</small></div>`).join('')}` : '';
    };
    $('hits').innerHTML = found ? part('', found) : part('Recent', recent) + part('Favourites', stars) + part('All tools', Object.keys(TOOLS));
    $('none').hidden = !found || found.length > 0;
    $('hits').hidden = !$('none').hidden;
    $('hits').scrollTop = 0;
    go(0);
  }
  function go(n) {
    const all = [...$('hits').querySelectorAll('[role=option]')];
    spot = all.length ? (n + all.length) % all.length : 0;
    all.forEach((x, i) => x.setAttribute('aria-selected', i === spot));
    all[spot] ? $('q').setAttribute('aria-activedescendant', all[spot].id) : $('q').removeAttribute('aria-activedescendant');
    if (n) all[spot]?.scrollIntoView({ block: 'nearest' });
  }
  function open(k) {
    $('finder').close();
    if (k) location.hash = k;
  }
  function search() {
    if ($('finder').open || document.querySelector('.show')) return;
    drawer(false);
    $('q').value = '';
    $('finder').showModal();
    hits();
    $('q').focus();
  }

  J.menu = {
    search,
    start(cats, tools) {
      CATS = cats;
      TOOLS = tools;
      recent = read('recent');
      stars = read('stars');
      const n = Object.keys(TOOLS).length;
      $('allTools').textContent = `All ${n} tools`;
      $('findNote').textContent = `${n} free tools, all on your device`;
      if (/Mac|iPhone|iPad/.test(navigator.platform)) document.querySelectorAll('.combo').forEach(x => x.textContent = '⌘ K');
      $('side').onclick = e => { flip(e); if (e.target.closest('a')) drawer(false); };
      $('openMenu').onclick = () => drawer(true);
      $('closeMenu').onclick = $('shade').onclick = () => drawer(false);
      wide.onchange = () => { if (wide.matches) drawer(false); };
      document.querySelectorAll('.finder').forEach(b => b.onclick = search);
      $('skip').onclick = () => { const x = here === 'home' ? $('hero').querySelector('h1') : TOOLS[here] ? $('name') : $('listHead'); x.tabIndex = -1; x.focus(); };
      $('star').onclick = () => {
        stars = stars.includes(here) ? stars.filter(k => k !== here) : [here, ...stars];
        keep.set('stars', stars);
        if (stars.includes(here)) opened.add('stars');
        draw();
        star();
      };
      $('q').oninput = hits;
      $('q').onkeydown = e => {
        const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
        if (step) { e.preventDefault(); go(spot + step); }
        if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); const x = $('hits').querySelector('[aria-selected=true]'); if (x && !$('hits').hidden) open(x.dataset.k); }
      };
      $('hits').onclick = e => { const x = e.target.closest('[data-k]'); if (x) open(x.dataset.k); };
      $('shut').onclick = () => open();
      $('finder').onclick = e => { if (e.target === $('finder')) open(); };
      addEventListener('keydown', e => {
        if (e.key === 'Escape' && document.body.classList.contains('drawer')) drawer(false);
        const typing = e.target.closest?.('input, textarea, select, [contenteditable]');
        if ((e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) || (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey)) { e.preventDefault(); search(); }
      });
    },
    at(cat, k) {
      if (section) opened.delete(section);
      section = CATS[cat] ? cat : '';
      if (section) opened.add(section);
      here = k || (section ? `${section}-tools` : cat);
      if (k) {
        recent = [k, ...recent.filter(x => x !== k)].slice(0, 6);
        keep.set('recent', recent);
        star();
      }
      draw();
      // Bring the open tool into view inside the menu, without moving the page.
      const now = $('secs').querySelector('[aria-current]'), box = $('sideList');
      if (now) {
        const a = now.getBoundingClientRect(), b = box.getBoundingClientRect();
        if (a.top < b.top || a.bottom > b.bottom) box.scrollTop += a.top - b.top - b.height / 2;
      }
    }
  };
}
