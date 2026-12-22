/* Writing for the presentation maker: asks an AI for an outline and for finished cards, and turns plain notes into cards without one.
   The AI can be Claude (when the page is open inside claude.ai), your own server (set J.writer.server to its address),
   or any AI chat the visitor already uses, by copying the instructions there and pasting the answer back. */
J.writer = (() => {
  const { clamp } = J, { ICONS } = J.cards;
  const LOOKS = { boxes: 'Boxes with icons', columns: 'Columns with icons', icons: 'Icon list', plain: 'Plain boxes', numbers: 'Numbered boxes', steps: 'Steps', timeline: 'Timeline', stats: 'Big numbers' };
  const AMOUNTS = { short: ['Short', 'very few words: each text at most 8 words, points at most 6 words'], medium: ['Medium', 'short sentences: each text 10 to 18 words'], long: ['Detailed', 'fuller explanations: each text 20 to 35 words, good for reading without a speaker'] };
  const LANGS = ['English', 'Hindi', 'Hinglish', 'Bengali', 'Marathi', 'Tamil', 'Telugu', 'Gujarati', 'Kannada', 'Malayalam', 'Punjabi', 'Odia', 'Urdu'];
  const api = { LOOKS, AMOUNTS, LANGS, server: '' };

  /* ---------- who does the writing ---------- */
  const claude = self.claude?.use ? self.claude.use('sample').catch(() => null) : Promise.resolve(null);
  // True when this page can write by itself. On claude.ai the answer can take a moment.
  api.ready = async () => !!api.server || !!await Promise.race([claude, new Promise(ok => setTimeout(() => ok(null), 8000))]);
  async function ask(prompt, { onText = () => {}, signal } = {}) {
    if (api.server) {
      const r = await fetch(api.server, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt }), signal });
      if (!r.ok) throw new Error(r.status === 429 ? 'The free AI limit for today is used up. You can still use your own AI chat below.' : 'The AI could not answer just now. Please try again.');
      const rd = r.body.pipeThrough(new TextDecoderStream()).getReader();
      let text = '';
      for (; ;) { const { done, value } = await rd.read(); if (done) return text; text += value; onText(text); }
    }
    const sample = await claude;
    if (!sample) throw new Error('AI writing is not available here.');
    try { const r = await sample(prompt, { signal, onText: ({ text }) => onText(text) }); return r.text; }
    catch (e) {
      if (e.name === 'AbortError' || signal?.aborted) throw new Error('Stopped.');
      throw new Error({ not_granted: 'You did not allow AI writing, so nothing was made. Press the button again to allow it.', rate_limited: 'The AI is busy, or your limit is used up. Wait a little and try again.' }[e.code] || 'The AI could not answer just now. Please try again.');
    }
  }

  /* ---------- reading the answer ---------- */
  // The AI sends one JSON object on each line, so cards can appear one by one while it is still writing.
  function objects(text, finished) {
    const lines = text.split('\n');
    if (!finished) lines.pop();
    const out = [];
    for (const l of lines) {
      const s = l.trim().replace(/^```\w*|```$/g, '').replace(/^\[(?=\{)/, '').replace(/,$|(?<=\})\]$/g, '').trim();
      if (!s.startsWith('{')) continue;
      try { out.push(JSON.parse(s)); } catch { /* a broken line is left out */ }
    }
    if (!out.length && finished) { // Some chats spread the JSON over many lines.
      const m = text.match(/\[[\s\S]*\]|\{[\s\S]*\}/);
      if (m) try { const v = JSON.parse(m[0]); return Array.isArray(v) ? v : v.cards || [v]; } catch { /* not JSON */ }
    }
    return out;
  }
  const str = (v, n = 600) => typeof v === 'string' || typeof v === 'number' ? String(v).replace(/\*\*|__/g, '').replace(/\r/g, '').trim().slice(0, n) : Array.isArray(v) ? v.map(x => str(x, n)).join('\n') : '';
  function tidyBlock(b) {
    if (!b || typeof b !== 'object') return null;
    const type = b.type, items = (Array.isArray(b.items) ? b.items : []).slice(0, 8);
    if (['title', 'h', 'p'].includes(type)) return str(b.text) ? { type, text: str(b.text) } : null;
    if (type === 'list') { const text = str(b.text ?? b.items, 1500); return text ? { type, text } : null; }
    if (type === 'quote') return str(b.text) ? { type, text: str(b.text), by: str(b.by, 120) } : null;
    if (type === 'grid') { const list = items.map(q => ({ icon: ICONS[q?.icon] ? q.icon : iconFor(`${str(q?.title)} ${str(q?.text)}`), title: str(q?.title, 120), text: str(q?.text) })).filter(q => q.title || q.text); return list.length ? { type, look: LOOKS[b.look] ? b.look : 'boxes', items: list } : null; }
    if (type === 'chart') { const list = items.map(q => ({ title: str(q?.title, 80), value: str(q?.value, 24) })).filter(q => q.title && /\d/.test(q.value)); return list.length > 1 ? { type, look: b.look === 'columns' ? 'columns' : 'bars', items: list } : null; }
    if (type === 'table') { const rows = (Array.isArray(b.rows) ? b.rows : []).filter(Array.isArray).slice(0, 12).map(r => r.slice(0, 6).map(c => str(c, 160))); return rows.length > 1 ? { type, rows } : null; }
    return null;
  }
  const seed = () => 1 + Math.floor(Math.random() * 90000);
  function tidyCard(raw, art = 'art') {
    const blocks = (Array.isArray(raw?.blocks) ? raw.blocks : []).map(tidyBlock).filter(Boolean);
    if (!blocks.length) return null;
    const place = ['left', 'right', 'top', 'back'].includes(raw.art) ? raw.art : 'none';
    return { art: art === 'none' ? 'none' : place, seed: art === 'photo' ? null : seed(), pic: '', tone: raw.tone === 'cover' ? 'cover' : 'plain', big: raw.big === true, note: str(raw.note, 1500), blocks };
  }

  /* ---------- the instructions ---------- */
  const wishes = o => `Language: ${o.lang}${o.lang === 'Hinglish' ? ' (Hindi written in English letters, mixed with English)' : ''}. Keep names and technical words correct.\n${o.style?.trim() ? `Audience and style asked for: ${o.style.trim()}\n` : ''}`;
  const source = o => o.notes?.trim() ? `Use these notes as the only source, and keep all their important facts:\n<notes>\n${o.notes.trim().slice(0, 24000)}\n</notes>` : `The request, in the person's own words:\n<request>\n${o.topic.trim().slice(0, 4000)}\n</request>`;
  const honest = 'Be accurate. Never invent statistics, quotations, prices, dates or sources. If the person gave no figures, use a chart or big numbers only for facts you are sure of. Use everyday words, no filler and no hype.';
  const FORMAT = `Reply with ONLY JSON, one card per line, each line a complete object with no line breaks inside it. No code fence and no other words.
Each card: {"art":"none|left|right|top|back","tone":"plain|cover","big":false,"blocks":[...],"note":"what the speaker says, 2 or 3 sentences"}
"art" is where a picture goes. "tone":"cover" fills the card with the theme's strong colour. "big":true makes the title huge, for the first card and for statement cards.
Blocks:
{"type":"title","text":""} once, first in every card
{"type":"p","text":""} one short paragraph
{"type":"h","text":""} a small heading
{"type":"list","text":"first point\\nsecond point"}
{"type":"grid","look":"${Object.keys(LOOKS).join('|')}","items":[{"icon":"","title":"","text":""}]} with 2 to 6 items. For "stats", title is the number, such as "75%". For "timeline", title is the date or stage. "plain" suits comparing two things, and its text can hold several lines split by \\n.
{"type":"chart","look":"bars|columns","items":[{"title":"","value":"42%"}]}
{"type":"table","rows":[["heading","heading"],["cell","cell"]]}
{"type":"quote","text":"","by":""}
Icons to choose from: ${Object.keys(ICONS).join(', ')}.
Design rules: the first card is a cover with "big":true, a title, one "p" line, and art right. Give each card one idea: a title, then one or two blocks. Choose the block that fits the content: steps for a process, timeline for history, stats for numbers, plain for a comparison, table for details side by side. Do not use the same look on two cards in a row. Put art left, right or top on about half the cards, and never beside a table or a grid of more than 4 items. The last card is a short closing with "tone":"cover" and "big":true.`;

  api.outline = async (o, opts = {}) => {
    const prompt = `You plan presentations. ${source(o)}\n\nPlan exactly ${o.count} cards.\n${wishes(o)}${honest}\nThe first card is the title card and the last one closes the talk.\nReply with ONLY JSON lines and no other words. First line: {"name":"short name for the presentation"}. Then one line per card: {"title":"","points":["","",""]} with 2 to 5 short points on what the card covers.`;
    const read = (text, done) => { const all = objects(text, done), cards = all.filter(x => x.title !== undefined).map(x => ({ title: str(x.title, 200), points: str(x.points, 1200) })); return { name: str(all.find(x => x.name)?.name, 80), cards }; };
    const text = await ask(prompt, { signal: opts.signal, onText: x => opts.onPart?.(read(x, false)) });
    const got = read(text, true);
    if (!got.cards.length) throw new Error('The AI gave an answer that could not be used. Please try again.');
    return got;
  };
  api.cards = async (outline, o, opts = {}) => {
    const plan = outline.map((c, i) => `${i + 1}. ${c.title}\n${c.points.split('\n').filter(Boolean).map(p => `   - ${p}`).join('\n')}`).join('\n');
    const prompt = `You write and design presentations. ${source(o)}\n\nWrite these ${outline.length} cards, in this order, one card for each number:\n<outline>\n${plan}\n</outline>\nAmount of text: ${AMOUNTS[o.amount][1]}.\n${wishes(o)}${honest}\n\n${FORMAT}`;
    const read = (text, done) => objects(text, done).map(x => tidyCard(x, o.art)).filter(Boolean);
    let sent = 0;
    const text = await ask(prompt, { signal: opts.signal, onText: x => { const n = objects(x, false).length; if (n > sent) { sent = n; opts.onPart?.(sent); opts.onCards?.(read(x, false)); } } });
    const got = read(text, true);
    if (!got.length) throw new Error('The AI gave an answer that could not be used. Please try again.');
    return got;
  };
  api.change = async (card, wish, deckName, opts = {}) => {
    const { blocks, art, tone, big, note } = card, bare = { art, tone, big, blocks: blocks.map(({ pic, free, ...b }) => b), note };
    const text = await ask(`You edit one card of a presentation called "${deckName}". The card now:\n${JSON.stringify(bare)}\n\nWhat the person wants changed: ${wish.trim().slice(0, 1000)}\n\nChange only what is needed, and keep the card's language unless they ask for another one. ${honest}\n\n${FORMAT.replace('one card per line, each line', 'just the one changed card, as').replace(/Design rules:[\s\S]*/, '')}`, opts);
    const next = tidyCard(objects(text, true)[0]);
    if (!next) throw new Error('The AI gave an answer that could not be used. Please try again.');
    return { ...next, pic: card.pic, seed: card.seed ?? null, note: next.note || card.note };
  };
  // For visitors without AI on this page: one message to paste into any AI chat.
  api.forChat = o => `You write and design presentations. ${source(o)}\n\nMake exactly ${o.count} cards.\nAmount of text: ${AMOUNTS[o.amount][1]}.\n${wishes(o)}${honest}\n\n${FORMAT.replace('No code fence and no other words.', 'Put all the lines in one code block, with no other words.')}`;

  /* ---------- without an AI ---------- */
  const HINTS = { money: 'money cost price budget fund revenue sale profit fee pay ₹', growth: 'grow increase rise improve progress future', people: 'people team customer user student community family group public', person: 'person teacher farmer patient owner', clock: 'time hour fast quick slow wait', calendar: 'date day week month year plan schedule', leaf: 'plant green nature environment tree eco climate farm', sun: 'solar sun heat light summer', water: 'water rain river sea ocean', bolt: 'energy power electric battery charge', gear: 'system process machine work method automatic', shield: 'safe secure protect risk trust', lock: 'privacy password private', book: 'book read study learn history research', school: 'school college class education exam', health: 'health doctor medicine hospital disease', food: 'food eat meal kitchen restaurant', home: 'home house village rural', building: 'office company business city government', truck: 'delivery transport travel road vehicle', cart: 'shop buy market store order', phone: 'phone mobile app call', computer: 'computer software laptop digital website online', code: 'code program data algorithm', chat: 'talk message feedback question discuss', globe: 'world global country internet india', bulb: 'idea solution think creative innovation', target: 'goal aim target objective', trophy: 'win success achievement award best', warning: 'problem danger limit issue challenge error wrong', search: 'find search explore look discover', chart: 'data result report number analysis test', recycle: 'waste recycle reuse', heart: 'love care like support', tool: 'tool build repair make' };
  const hints = Object.entries(HINTS).map(([k, w]) => [k, w.split(' ')]);
  function iconFor(s) { const words = s.toLowerCase().split(/[^\p{L}₹]+/u); let best = 'check', top = 0; for (const [k, list] of hints) { const n = words.filter(w => list.some(x => w === x || (x.length > 3 && w.startsWith(x)))).length; if (n > top) { top = n; best = k; } } return best; }
  // Chooses a layout for each card from the shape of its points.
  api.design = (outline, art = 'art') => {
    let last = '';
    const sides = ['right', 'left', 'top'];
    let side = 0;
    return outline.map(({ title, points }, i) => {
      const list = points.split('\n').map(p => p.trim()).filter(Boolean), first = !i, end = i === outline.length - 1 && i > 0 && list.length < 2;
      const card = { art: 'none', seed: art === 'photo' ? null : seed(), pic: '', tone: 'plain', big: false, note: '', blocks: [{ type: 'title', text: title }] };
      if (first || end || !list.length) {
        if (list.length) card.blocks.push({ type: 'p', text: list.join('\n') });
        Object.assign(card, { big: true, tone: 'cover', art: first && art !== 'none' ? 'right' : 'none' });
        return card;
      }
      const pairs = list.map(p => p.match(/^(.{2,48}?)\s*(?::|\s[–—-]\s)\s*(.+)$/)), split = pairs.every(Boolean), n = list.length;
      const items = list.map((p, j) => split ? { icon: iconFor(p), title: pairs[j][1], text: pairs[j][2] } : { icon: iconFor(p), title: p, text: '' });
      const values = split && pairs.every(m => /^[₹$€£]?\s?\d[\d,.]*\s?\S{0,8}$/.test(m[2]));
      let look = '';
      if (values && n > 1) card.blocks.push({ type: 'chart', look: last === 'chart' ? 'columns' : 'bars', items: items.map(q => ({ title: q.title, value: q.text })) });
      else if (split && pairs.every(m => /\b(1[5-9]|20)\d\d\b/.test(m[1]))) look = 'timeline';
      else if (split && pairs.every(m => /^\W?\d/.test(m[1]))) look = 'stats';
      else if (/\b(steps?|how it works|how to|process|method|procedure|stages)\b/i.test(title) && n > 1 && n < 7) look = 'steps';
      else if (split && n === 2) look = 'plain';
      else if (split && n < 7) look = ['boxes', 'columns', 'icons', 'numbers'].filter(x => x !== last)[i % 3];
      else if (!split && n > 1 && n < 7 && list.every(p => p.length < 34) && last !== 'icons') look = 'icons';
      if (look) card.blocks.push({ type: 'grid', look, items });
      else if (!values) card.blocks.push({ type: 'list', text: list.join('\n') });
      last = look || (values ? 'chart' : 'list');
      if (art !== 'none' && (last === 'list' || last === 'icons' || (last === 'plain' && i % 2))) card.art = sides[side++ % 3];
      return card;
    });
  };
  api.fromNotes = raw => {
    const clean = l => l.replace(/^\s*(#{1,6}|[-•*]|\d+[.)])\s+/, '').replace(/^slide\s*\d+\s*[:.\-–]\s*/i, '').replace(/\*\*|__/g, '').trim();
    const isHead = l => /^\s*#{1,6}\s/.test(l) || /^\s*\**slide\s*\d+/i.test(l), lines = raw.replace(/\r/g, '').split('\n'), marked = lines.some(isHead), groups = [];
    let now = null;
    for (const l of lines) {
      if (!l.trim() || /^\s*-{3,}\s*$/.test(l)) { if (!marked) now = null; continue; }
      if (!now || (marked && isHead(l))) groups.push(now = []);
      const c = clean(l);
      if (c) now.push(c);
    }
    return groups.filter(g => g.length).flatMap(([title, ...rest]) => {
      // One long paragraph has no heading of its own, so its sentences become the points.
      if (!rest.length && title.length > 90) { const s = title.match(/[^.!?।]+[.!?।]*/g).map(x => x.trim()).filter(Boolean); title = s[0].length > 70 ? `${s[0].slice(0, 66).replace(/\s+\S*$/, '')}…` : s[0].replace(/[.।]$/, ''); rest = s.length > 1 ? s.slice(s[0].length > 70 ? 0 : 1) : s; }
      const parts = [];
      for (let k = 0; !k || k < rest.length; k += 7) parts.push({ title: k ? `${title} (continued)` : title, points: rest.slice(k, k + 7).join('\n') });
      return parts;
    });
  };
  // An answer pasted back from another AI chat: finished cards if it followed the instructions, otherwise plain notes.
  api.fromChat = (raw, art) => { const cards = objects(raw, true).map(x => tidyCard(x, art)).filter(Boolean); return cards.length ? cards : api.design(api.fromNotes(raw.replace(/```\w*/g, '')), art); };
  api.seed = seed;
  api.iconFor = iconFor;
  api.limit = n => clamp(Math.round(+n) || 8, 3, 20);
  return api;
})();
