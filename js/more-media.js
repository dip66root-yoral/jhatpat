/* Screen recorder and subtitles. */
{
  const { h, kb, base, tools, ui } = J;
  const { field, input, area, select, button, stack, row, check, saver, drop, alertBox } = ui;
  const clock = t => { t = Math.max(0, Math.floor(t)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

  tools['screen-recorder'] = {
    cat: 'media', mode: 'panel', icon: 'M3 5h18v12H3zM8 21h8M12 17v4M12 8.500a2.500 2.500 0 1 0 .01 0'.replaceAll('.500', '.5'), words: 'capture record screen tab window lecture demo mic voice',
    tab: 'Record screen', name: 'Screen recorder', blurb: 'Record your screen, a window or a tab, with your voice.',
    steps: ['Choose if you want your voice.', 'Press Start and pick what to record.', 'Press Stop, watch it back and save.'],
    tip: 'This works on computers only, because phone browsers do not let websites record the screen. On a phone, use the recorder in its quick settings. To record sound from a tab, turn on "Share tab audio" when the browser asks.',
    panel(root) {
      const msg = alertBox(), work = stack();
      if (!navigator.mediaDevices?.getDisplayMedia || !window.MediaRecorder) {
        root.append(h('p', { className: 'result' }, 'Your browser cannot record the screen. This tool needs Chrome, Edge, Firefox or Safari on a computer. On a phone, use the screen recorder in its quick settings.'));
        return;
      }
      const mic = check('Record my voice too', false);
      let url = '';
      function ready() { work.replaceChildren(mic.el, row(button('Start recording', start, 'go')), msg); }
      async function start() {
        msg.say('');
        let screen, voice, ctx;
        const off = () => { [screen, voice].forEach(s => s?.getTracks().forEach(t => t.stop())); ctx?.close(); };
        try { screen = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: true }); }
        catch (e) { return msg.say(e.name === 'NotAllowedError' ? 'Nothing was recorded. Press Start again and choose a screen, window or tab. If the browser did not ask, it blocks recording on this page.' : 'The browser could not start recording.'); }
        if (mic.box.checked) try { voice = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { off(); return msg.say('The microphone was not allowed. Allow it in the browser, or turn off "Record my voice too".'); }
        const tracks = [...screen.getVideoTracks()], sounds = [screen, voice].filter(s => s?.getAudioTracks().length);
        if (sounds.length) { ctx = new AudioContext(); const to = ctx.createMediaStreamDestination(); sounds.forEach(s => ctx.createMediaStreamSource(s).connect(to)); tracks.push(...to.stream.getAudioTracks()); }
        const type = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find(t => MediaRecorder.isTypeSupported(t));
        let rec;
        try { rec = new MediaRecorder(new MediaStream(tracks), { mimeType: type, videoBitsPerSecond: 5e6 }); } catch { off(); return msg.say('The browser could not start recording.'); }
        const parts = [], time = h('strong', { className: 'timer' }, '0:00');
        let ran = 0, mark = performance.now();
        const seconds = () => ran + (rec.state === 'recording' ? (performance.now() - mark) / 1000 : 0);
        const tick = setInterval(() => { time.textContent = clock(seconds()); if (!root.isConnected) stop(); }, 500);
        const stop = () => rec.state !== 'inactive' && rec.stop();
        const pause = button('Pause', () => { if (rec.state === 'recording') { ran = seconds(); rec.pause(); pause.textContent = 'Carry on'; } else { mark = performance.now(); rec.resume(); pause.textContent = 'Pause'; } });
        rec.ondataavailable = e => e.data.size && parts.push(e.data);
        rec.onstop = () => { clearInterval(tick); off(); if (root.isConnected) finish(new Blob(parts, { type: type.split(';')[0] })); };
        screen.getVideoTracks()[0].onended = stop;
        rec.start(1000);
        work.replaceChildren(h('p', { className: 'result', role: 'status' }, h('i', { className: 'live' }), 'Recording ', time), row(button('Stop', stop, 'go'), pause));
      }
      function finish(blob) {
        if (!blob.size) { ready(); return msg.say('Nothing was recorded.'); }
        URL.revokeObjectURL(url);
        const day = new Date(), stamp = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`, ext = blob.type.split('/')[1], state = h('p', { className: 'soft', hidden: true });
        const file = new File([blob], `screen-${stamp}.${ext}`, { type: blob.type });
        work.replaceChildren(h('video', { src: url = URL.createObjectURL(blob), controls: true, playsInline: true, className: 'plate' }), h('p', { className: 'soft' }, `${kb(blob.size)}. It is only in this tab until you save it.`),
          row(saver('Save as MP4', async () => { state.hidden = false; try { const r = await J.media.toMp4(file, p => { state.textContent = `Making the MP4, ${Math.round(p * 100)}%`; }); return [`screen-${stamp}.mp4`, r.blob]; } finally { state.hidden = true; } }), saver(`Save as it is, ${ext.toUpperCase()}`, async () => [file.name, blob], 'quiet'), button('Trim it', () => J.openWith('trim-video', [file])), button('Record again', ready)), state, msg);
      }
      root.append(work);
      ready();
    }
  };

  /* ---------- subtitles ---------- */

  const stamp = (t, dot = ',') => { const ms = Math.max(0, Math.round(t * 1000)), p = (n, l = 2) => String(n).padStart(l, '0'); return `${p(Math.floor(ms / 36e5))}:${p(Math.floor(ms / 6e4) % 60)}:${p(Math.floor(ms / 1000) % 60)}${dot}${p(ms % 1000, 3)}`; };
  const secs = t => { const p = String(t).trim().replace(',', '.').split(':').map(Number); return p.some(Number.isNaN) || !String(t).trim() ? NaN : p.reduce((a, b) => a * 60 + b, 0); };
  const short = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
  function readSrt(text) {
    return text.replace(/\r/g, '').split(/\n\s*\n/).map(block => {
      const list = block.split('\n'), at = list.findIndex(l => l.includes('-->'));
      if (at < 0) return null;
      const [a, b] = list[at].split('-->').map(x => secs(x.trim().split(/\s/)[0]));
      const say = list.slice(at + 1).join('\n').replace(/<[^>]+>|\{\\[^}]*\}/g, '').trim();
      return say && b > a ? { a, b, say } : null;
    }).filter(Boolean);
  }
  function drawLine(g, W, H, text, o) {
    const size = Math.round(Math.min(W, H) * o.size / 100), max = W * .9, lines = [];
    g.font = `600 ${size}px Figtree, "Baloo 2", "Baloo Da 2", "Noto Sans Devanagari", "Noto Sans Bengali", sans-serif`;
    for (const para of text.split('\n')) {
      let line = '';
      for (const w of para.split(/\s+/)) { const next = line ? `${line} ${w}` : w; if (line && g.measureText(next).width > max) { lines.push(line); line = w; } else line = next; }
      lines.push(line);
    }
    const step = size * 1.32, top = o.place === 'top' ? H * .05 : o.place === 'middle' ? (H - step * lines.length) / 2 : H * .94 - step * lines.length;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    lines.forEach((l, i) => {
      const y = top + step * (i + .5);
      if (o.look === 'box') { const w = g.measureText(l).width + size * .7; g.fillStyle = 'rgba(0,0,0,.72)'; g.fillRect((W - w) / 2, y - step / 2, w, step + 1); }
      else { g.strokeStyle = '#000'; g.lineWidth = size * .18; g.strokeText(l, W / 2, y); }
      g.fillStyle = o.look === 'yellow' ? '#ffe14d' : '#fff';
      g.fillText(l, W / 2, y);
    });
  }
  tools['video-subtitles'] = {
    cat: 'media', mode: 'panel', takes: 'video', icon: 'M3 5h18v14H3zM6 12h5M13 12h5M6 15.500h8M16 15.500h2'.replaceAll('.500', '.5'), words: 'caption text srt words on video burn translate',
    tab: 'Subtitles', name: 'Add subtitles', blurb: 'Write lines on a video, or use an SRT file you have.',
    steps: ['Add a video.', 'Pause where someone speaks and press Add a line here, or add an SRT file.', 'Choose the look and save the video.'],
    tip: 'You type the words yourself. This tool does not listen to the video and write them for you. Lines can be in Hindi, Bengali or any other language.',
    panel(root) {
      const msg = alertBox(), work = stack(), state = h('p', { className: 'soft', hidden: true }), o = { size: 6, place: 'bottom', look: 'outline' };
      let file, url = '', lines = [], job = null;
      state.setAttribute('role', 'status');
      const player = h('video', { controls: true, playsInline: true, className: 'plate' }), over = h('canvas', { className: 'over' }), list = h('div', { className: 'stack subs' });
      const paint = () => {
        const W = over.width = Math.round(player.clientWidth * 2), H = over.height = Math.round(player.clientHeight * 2), g = over.getContext('2d'), t = player.currentTime;
        g.clearRect(0, 0, W, H);
        const l = lines.find(x => t >= x.a && t < x.b);
        if (l?.say.trim()) drawLine(g, W, H, l.say, o);
      };
      const loop = () => { if (!root.isConnected) return player.pause(); paint(); if (!player.paused) requestAnimationFrame(loop); };
      player.onplay = loop;
      player.onseeked = player.onloadeddata = player.onpause = paint;
      new ResizeObserver(paint).observe(player);
      player.onerror = () => msg.say('This browser cannot play this video. Try an MP4, MOV or WebM file.');
      function rows() {
        lines.sort((x, y) => x.a - y.a);
        list.replaceChildren(...lines.map(l => {
          const time = (key, label) => { const i = input({ value: short(l[key]), inputmode: 'decimal' }); i.setAttribute('aria-label', label); i.onchange = () => { const v = secs(i.value); if (v >= 0) l[key] = v; if (l.b <= l.a) l.b = l.a + 2; rows(); paint(); }; return i; };
          const say = area({ rows: 2, value: l.say, spellcheck: true, placeholder: 'What is said', oninput: () => { l.say = say.value; paint(); } });
          say.setAttribute('aria-label', 'Words'); l.el = say;
          return h('div', { className: 'entry cue' }, h('div', { className: 'row' }, time('a', 'Starts at'), h('span', {}, 'to'), time('b', 'Ends at'), button('Show', () => { player.pause(); player.currentTime = l.a + .01; }), button('Remove', () => { lines = lines.filter(x => x !== l); rows(); paint(); })), say);
        }));
      }
      function add() {
        player.pause();
        const a = player.currentTime, next = lines.find(l => l.a > a), l = { a, b: Math.min(a + 3, next?.a ?? Infinity, player.duration > a + .5 ? player.duration : Infinity), say: '' }, before = lines.find(x => x.a < a && x.b > a);
        if (before) before.b = a;
        lines.push(l); rows(); l.el.focus();
      }
      const said = () => { const l = lines.filter(x => x.say.trim()); if (!l.length) throw new Error('Write a line first'); return l; };
      const srt = () => said().map((l, i) => `${i + 1}\n${stamp(l.a)} --> ${stamp(l.b)}\n${l.say.trim()}\n`).join('\n');
      function take([f]) {
        file = f; msg.say(''); lines = [];
        URL.revokeObjectURL(url);
        player.src = url = URL.createObjectURL(f);
        const pick = (key, opts) => { const s = select(opts, String(o[key])); s.onchange = () => { o[key] = s.value; paint(); }; return s; };
        const old = drop('Or add an SRT file', '.srt,.vtt,text/plain', false, async ([t]) => { const got = readSrt(await t.text()); if (!got.length) return msg.say('No subtitles were found in that file.'); msg.say(''); lines = got; rows(); paint(); }, 'Choose SRT');
        old.classList.add('thin');
        J.give = take;
        const stop = button('Stop', () => job?.cancel?.());
        stop.hidden = true;
        const make = saver('Save video', async () => {
          const use = said().map(x => ({ ...x }));
          player.pause(); msg.say(''); state.hidden = stop.hidden = false; state.textContent = 'Getting ready…';
          job = { file };
          const watch = setInterval(() => root.isConnected || job?.cancel?.(), 1000);
          try {
            await document.fonts.load('600 40px Figtree');
            const r = await J.media.redraw(job, (g, W, H, t) => { const l = use.find(x => t >= x.a && t < x.b); if (l) drawLine(g, W, H, l.say, o); }, p => { state.textContent = `Making your video, ${Math.round(p * 100)}%`; });
            if (r.silent) msg.say('The sound in this video could not be kept.');
            return [`${base(file)}-subtitles.mp4`, r.blob];
          } catch (e) { console.warn(e); throw new Error(/cancel/i.test(`${e.name} ${e.message}`) ? 'Stopped' : e.message); }
          finally { clearInterval(watch); state.hidden = stop.hidden = true; job = null; }
        });
        work.replaceChildren(h('div', { className: 'cols wide' }, stack(h('div', { className: 'screen' }, player, over), row(button('Add a line here', add, 'go'), button('Another video', start))),
          stack(list, old, h('div', { className: 'pair' }, field('Look', pick('look', [['outline', 'White, dark outline'], ['yellow', 'Yellow, dark outline'], ['box', 'White on a dark strip']])), field('Place', pick('place', [['bottom', 'Bottom'], ['middle', 'Middle'], ['top', 'Top']]))),
            field('Text size', pick('size', [['4.5', 'Small'], ['6', 'Medium'], ['8', 'Large'], ['11', 'Very large']])), row(make, saver('Save SRT file', async () => [`${base(file)}.srt`, new Blob([srt()], { type: 'text/plain;charset=utf-8' })], 'quiet'), stop), state, msg)));
        rows();
      }
      function start() { player.pause(); work.replaceChildren(drop('Drop a video here', 'video/*,.mp4,.mov,.m4v,.webm,.mkv', false, take), msg); }
      root.append(work);
      start();
    }
  };
}
