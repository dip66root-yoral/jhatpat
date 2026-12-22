/* Video from a link: fetches a video file that a link points straight to, then saves or converts it. */
{
  const { h, kb, tools, ui } = J;
  const { field, input, button, stack, row, saver } = ui;

  const PAGES = /(^|\.)(youtube\.com|youtu\.be|instagram\.com|facebook\.com|fb\.watch|tiktok\.com|x\.com|twitter\.com|snapchat\.com|vimeo\.com|dailymotion\.com|netflix\.com|hotstar\.com|jiohotstar\.com|primevideo\.com|reddit\.com|linkedin\.com|pinterest\.com|threads\.net|threads\.com|twitch\.tv)$/;
  const SAY = {
    empty: 'Paste a link first.',
    bad: 'That does not look like a link. It should start with https://',
    site: 'This link opens a page on a video site, not a video file, so it cannot be fetched here. If the video is yours, download it from your own account there, then add the file to any tool on Jhatpat.',
    drive: 'Google Drive does not let other sites read its files. Open the link, download the video to your device, then add it to any tool on Jhatpat.',
    page: 'This link opens a web page, not a video file. Look for a link that ends in .mp4, .webm or .mov.',
    stream: 'This link is a live stream list, not one video file, so it cannot be saved here.',
    missing: 'There is no file at this link any more. Check it and try again.',
    refused: 'That site refused to give the file. It may be private, or the link may have expired.',
    blocked: 'The file could not be fetched. Most often that means the site does not let other sites read its files. Open the link, save the video to your device, then add it to any tool on Jhatpat.',
    kind: 'The file at this link is not a video or a sound file.',
    empty2: 'The file at this link is empty.'
  };
  const EXT = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'video/x-matroska': 'mkv', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/wav': 'wav', 'audio/ogg': 'ogg' };
  const TYPE = { mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mkv: 'video/x-matroska', mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg', flac: 'audio/flac', aac: 'audio/aac', opus: 'audio/ogg' };

  // Gives back a web address, or a reason it cannot work.
  function read(text) {
    text = text.trim();
    if (!text) return { problem: 'empty' };
    let u;
    try { u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`); } catch { return { problem: 'bad' }; }
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.') || /\s/.test(text)) return { problem: 'bad' };
    u.protocol = 'https:';
    if (PAGES.test(u.hostname)) return { problem: 'site' };
    if (/(^|\.)(drive|docs)\.google\.com$/.test(u.hostname)) return { problem: 'drive' };
    // Dropbox share links open a page. The same file is also served directly.
    if (/^(www\.)?dropbox\.com$/.test(u.hostname)) { u.hostname = 'dl.dropboxusercontent.com'; u.searchParams.delete('dl'); }
    return { url: u.href };
  }

  function fileFrom(blob, url) {
    let name = 'video';
    try { name = decodeURIComponent(new URL(url).pathname.split('/').pop()) || name; } catch {}
    name = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').slice(-90);
    let ext = (name.match(/\.([a-z0-9]{2,4})$/i) || [])[1]?.toLowerCase();
    if (!TYPE[ext]) { ext = EXT[blob.type]; if (!ext) return null; name += `.${ext}`; }
    return new File([blob], name, { type: /^(video|audio)\//.test(blob.type) ? blob.type : TYPE[ext] });
  }

  tools['video-link'] = {
    cat: 'media', mode: 'panel', icon: 'M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700l-1.200 1.200M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700l1.200-1.200'.replace(/(\.\d)00/g, '$1'),
    words: 'url link download online converter convertor fetch save web mp4 mp3 gif',
    tab: 'From a link', name: 'Video from a link', blurb: 'Paste a link to a video file, then save it or convert it.',
    steps: ['Paste a link that goes straight to a video file.', 'Press Get video and wait for it to arrive.', 'Save it, or turn it into an MP4, MP3 or GIF.'],
    tip: 'Use it for your own videos, or ones you have permission to save. It works with direct links to a file, often ending in .mp4, when the site holding the file allows it. Links to YouTube, Instagram and similar pages do not work.',
    panel(root) {
      const link = input({ type: 'url', inputMode: 'url', placeholder: 'https://example.com/my-video.mp4', enterKeyHint: 'go' });
      const get = h('button', { className: 'go' }, 'Get video');
      const msg = h('p', { className: 'result bad', hidden: true });
      msg.setAttribute('role', 'alert');
      const fill = h('i'), text = h('p', { className: 'soft' }), out = h('div', { className: 'stack' });
      const wait = stack(text, h('div', { className: 'track' }, fill), row(button('Cancel', () => stop())));
      wait.hidden = true;
      let worker = null, src = '';
      const say = k => { msg.textContent = SAY[k] || k || ''; msg.hidden = !k; };
      const stop = () => { worker?.terminate(); worker = null; wait.hidden = true; get.disabled = false; };
      const bar = (label, part) => { text.textContent = label; fill.style.width = `${Math.round((part || 0) * 100)}%`; };

      function done(blob, url) {
        const file = blob.size && fileFrom(blob, url);
        if (!file) return say(blob.size ? 'kind' : 'empty2');
        const film = file.type.startsWith('video/');
        URL.revokeObjectURL(src);
        src = URL.createObjectURL(file);
        const more = film ? [['video-to-mp3', 'Make MP3'], ['video-to-gif', 'Make GIF'], ['trim-video', 'Trim'], ['compress-video', 'Compress'], ['mute-video', 'Mute']] : [['video-to-mp3', 'Make MP3'], ['trim-video', 'Trim']];
        const note = h('p', { className: 'soft' });
        const asMp4 = film && !/\.(mp4|m4v)$/i.test(file.name) && saver('Save as MP4', async () => {
          note.textContent = 'Making the MP4…';
          try {
            const r = await J.media.toMp4(file, p => { note.textContent = `Making the MP4… ${Math.round(p * 100)}%`; });
            note.textContent = r.silent ? 'The sound could not be kept on this device.' : '';
            return [file.name.replace(/\.[^.]+$/, '') + '.mp4', r.blob];
          } catch (e) { note.textContent = e.message; throw new Error('Did not work'); }
        });
        out.replaceChildren(
          h(film ? 'video' : 'audio', { src, controls: true, playsInline: true, className: 'got' }),
          h('p', {}, h('strong', {}, file.name), ` (${kb(file.size)})`),
          row(asMp4, saver(asMp4 ? 'Save as it is' : film ? 'Save video' : 'Save sound', () => [file.name, file], asMp4 ? 'quiet' : 'go')), note,
          h('h3', {}, 'Change it first'),
          row(...more.map(([k, label]) => button(label, () => J.openWith(k, [file]))))
        );
      }

      const form = h('form', { className: 'stack still', noValidate: true, onsubmit: e => {
        e.preventDefault();
        stop();
        out.replaceChildren();
        const r = read(link.value);
        say(r.problem);
        if (r.problem) return;
        get.disabled = true;
        wait.hidden = false;
        bar('Asking for the video…');
        try { worker = new Worker('js/link-worker.js'); } catch { stop(); return say('blocked'); }
        worker.onerror = () => { stop(); say('blocked'); };
        worker.onmessage = ({ data: d }) => {
          if (!root.isConnected) return stop();
          if (d.got) return bar(d.total ? `${kb(d.got)} of ${kb(d.total)}` : `${kb(d.got)} so far`, d.total ? Math.min(1, d.got / d.total) : 0);
          stop();
          if (d.problem) say(d.problem); else done(d.blob, d.url || r.url);
        };
        worker.postMessage(r.url);
      } }, field('Link to a video file', link), get);
      root.append(stack(form, wait, msg, out));
    }
  };
}
