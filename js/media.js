/* Video and audio tools. The work is done by the phone or laptop's own video hardware, through Mediabunny. */
{
  const { base, kb, plural, newCanvas, tools } = J;
  const VIDEO = 'video/mp4,video/quicktime,video/webm,video/x-matroska,.mp4,.mov,.m4v,.webm,.mkv';
  const AUDIO = 'audio/*,.mp3,.m4a,.wav,.ogg,.flac,.aac,.opus';
  let M;
  const lib = async () => {
    if (!('VideoEncoder' in self) || !('AudioDecoder' in self)) throw new Error('This browser is too old for the video tools. Update it, or use the newest Chrome, Edge or Safari.');
    try { return M ||= await import('./vendor/mediabunny.js'); }
    catch { throw new Error('This tool could not load. Check your internet connection and try again.'); }
  };
  const openFile = file => new M.Input({ source: new M.BlobSource(file), formats: M.ALL_FORMATS });
  const clock = t => { const m = Math.floor(t / 60), s = (t % 60).toFixed(1).padStart(4, '0'); return `${m}:${s}`; };
  const cannotRead = () => new Error('This device cannot open the format inside this file. Try Chrome on a laptop, or save the video as MP4 first.');

  async function info(file) {
    await lib();
    const input = openFile(file);
    try {
      if (!await input.canRead()) throw new Error('This file could not be read. It may be damaged or in a format that is not supported.');
      const v = await input.getPrimaryVideoTrack(), a = await input.getPrimaryAudioTrack();
      const d = { length: await input.computeDuration(), video: !!v, audio: !!a };
      if (v) {
        Object.assign(d, { w: await v.getDisplayWidth(), h: await v.getDisplayHeight() });
        if (await v.canDecode()) {
          const f = await new M.CanvasSink(v, { width: 300 }).getCanvas(Math.min(1, d.length / 3)).catch(() => null);
          if (f) { d.pic = newCanvas(f.canvas.width, f.canvas.height); d.pic.getContext('2d').drawImage(f.canvas, 0, 0); }
        }
      }
      return d;
    } finally { input.dispose(); }
  }

  async function mp3Ready() {
    if (await M.canEncodeAudio('mp3')) return;
    (await import('./vendor/mp3-encoder.js')).registerMp3Encoder();
  }
  // Every phone and player can play AAC sound in an MP4, but some browsers cannot make it without help.
  async function aacReady() {
    if (await M.canEncodeAudio('aac')) return;
    try { (await import('./vendor/aac-encoder.js')).registerAacEncoder(); } catch (e) { console.warn(e); }
  }
  const newOutput = format => new M.Output({ format, target: new M.BufferTarget() });

  // One file in, one file out.
  async function convert(s, format, opts, tick) {
    const input = openFile(s.file), output = newOutput(format);
    try {
      const c = await M.Conversion.init({ input, output, tracks: 'primary', showWarnings: false, ...opts });
      const lost = c.discardedTracks.filter(t => t.reason !== 'discarded_by_user' && !t.reason.startsWith('max_track'));
      if (!c.isValid || lost.some(t => t.track.isVideoTrack())) throw cannotRead();
      c.onProgress = p => tick(p);
      s.cancel = () => c.cancel();
      await c.execute();
      return { blob: new Blob([output.target.buffer], { type: format.mimeType }), silent: lost.length > 0 };
    } finally { s.cancel = null; input.dispose(); }
  }
  const mp4 = () => new M.Mp4OutputFormat({ fastStart: 'in-memory' });
  const mp3 = async () => { await mp3Ready(); return new M.Mp3OutputFormat(); };
  // Any video as an MP4 that phones and players open. The picture is copied when it already fits.
  async function toMp4(file, tick) {
    const s = { file };
    s.info = await info(file);
    if (!s.info.video) throw new Error('This file has no video in it.');
    await aacReady();
    const codec = await M.getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9', 'av1'], { width: s.info.w, height: s.info.h }), sound = await M.getFirstEncodableAudioCodec(['aac', 'opus']);
    return convert(s, mp4(), { video: { codec: codec ?? undefined }, audio: { codec: sound ?? undefined } }, tick);
  }
  // Paints every frame through draw(context, width, height, seconds), and keeps the sound.
  async function redraw(s, draw, tick) {
    s.info = await info(s.file);
    if (!s.info.video) throw new Error('This file has no video in it.');
    await aacReady();
    const f = Math.min(1, 1920 / Math.max(s.info.w, s.info.h)), w = Math.round(s.info.w * f / 2) * 2, height = Math.round(s.info.h * f / 2) * 2;
    const codec = await M.getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9', 'av1'], { width: w, height });
    if (!codec) throw new Error('This browser cannot make videos. Try the newest Chrome, Edge or Safari.');
    const c = newCanvas(w, height), g = c.getContext('2d'), sound = await M.getFirstEncodableAudioCodec(['aac', 'opus']);
    return convert(s, mp4(), {
      video: { codec, bitrate: Math.round(Math.max(1.5e6, w * height * 4.5)), forceTranscode: true, processedWidth: w, processedHeight: height, process: frame => { frame.draw(g, 0, 0, w, height); draw(g, w, height, frame.timestamp); return c; } },
      audio: { codec: sound ?? undefined }
    }, tick);
  }
  const lostSound = r => r.silent ? ' The sound could not be kept on this device.' : '';

  const common = { cat: 'media', mode: 'play', busy: 'Keep this page open. Long videos take a while, especially on a phone.' };
  const loadInfo = async s => { s.info = await info(s.file); };
  const wantVideo = s => { if (!s.info.video) throw new Error('This file has no video in it.'); };

  tools['trim-video'] = {
    ...common, takes: 'video audio', accept: `${VIDEO},${AUDIO}`, icon: 'M6 6a2 2 0 1 0 0 .01M6 18a2 2 0 1 0 0 .01M8 7l12 9M8 17 20 8', words: 'cut shorten clip status song ringtone audio',
    tab: 'Trim', name: 'Trim video or audio', blurb: 'Keep only the part you want.', go: 'Trim',
    steps: ['Add a video or a sound file.', 'Slide Start and End. The player jumps to that moment.', 'Press Trim and save.'],
    tip: 'WhatsApp status and similar apps limit how long a clip can be, so check the length shown under the player. Sound files are saved as MP3, which is handy for ringtones.',
    fields: [{ id: 'from', type: 'time', label: 'Start', def: 0 }, { id: 'to', type: 'time', label: 'End', def: 0 }],
    async open(s, tick, o) { await loadInfo(s); o.from = 0; o.to = Math.floor(s.info.length * 10) / 10; },
    note: (s, o) => `New length ${clock(Math.max(0, o.to - o.from))}`,
    async run(s, o, tick) {
      const start = +o.from, end = +o.to;
      if (end - start < .1) throw new Error('End must come after Start.');
      const r = await convert(s, s.info.video ? mp4() : await mp3(), { trim: { start, end }, ...s.info.video ? {} : { audio: { codec: 'mp3', bitrate: 192000 } } }, tick);
      return { name: `${base(s.file)}-trimmed.${s.info.video ? 'mp4' : 'mp3'}`, blob: r.blob, note: `${clock(end - start)} long.${lostSound(r)}` };
    }
  };

  tools['mute-video'] = {
    ...common, takes: 'video', accept: VIDEO, icon: 'M4 9v6h4l5 4V5L8 9zM17 9.5l4 5M21 9.5l-4 5', words: 'remove sound silent audio off',
    tab: 'Mute', name: 'Mute video', blurb: 'Take the sound out of a video.', go: 'Remove sound',
    steps: ['Add a video.', 'Press Remove sound.', 'Play it to check, then save.'],
    tip: 'The picture is copied as it is, so quality stays the same and it finishes quickly.',
    open: loadInfo,
    async run(s, o, tick) {
      wantVideo(s);
      if (!s.info.audio) throw new Error('This video already has no sound.');
      const r = await convert(s, mp4(), { audio: { discard: true } }, tick);
      return { name: `${base(s.file)}-muted.mp4`, blob: r.blob };
    }
  };

  const LEVEL = { light: [1080, 4e6], medium: [720, 1.8e6], strong: [480, .75e6] };
  tools['compress-video'] = {
    ...common, takes: 'video', accept: VIDEO, icon: 'M4 5h16v14H4zM9 9l2.5 2.5M15 15l-2.5-2.5M9 11.5h2.5V9M15 12.5h-2.5V15', words: 'smaller reduce size mb whatsapp shrink limit',
    tab: 'Compress', name: 'Compress video', blurb: 'Make a video small enough to send or upload.', go: 'Compress video',
    steps: ['Add a video.', 'Pick a level, or type the size you need in MB.', 'Press Compress video, play it to check, then save.'],
    tip: 'Trimming a long video first saves the most space. On a phone, keep the screen on while it works.',
    fields: [
      { id: 'level', type: 'radio', label: 'How small?', def: 'medium', opts: [['light', 'Light', 'Up to 1080p'], ['medium', 'Medium', '720p, good for WhatsApp'], ['strong', 'Strong', '480p, smallest'], ['target', 'Under a size limit', 'For uploads']] },
      { id: 'mb', type: 'number', label: 'Limit in MB', def: 16, min: .5, max: 2000, step: 'any', when: o => o.level === 'target' }
    ],
    open: loadInfo,
    async run(s, o, tick) {
      wantVideo(s);
      const { w, h, length, audio } = s.info, was = s.file.size;
      const attempt = async squeeze => {
        let side, rate;
        if (o.level === 'target') {
          if (was <= o.mb * 1e6) return null;
          rate = (o.mb * 1e6 * 8 * .93 * squeeze) / length - (audio ? 72000 : 0);
          if (rate < 60000) throw new Error('That limit is too small for a video this long. Trim it first, or allow more MB.');
          side = rate > 3e6 ? 1080 : rate > 1.2e6 ? 720 : rate > 5e5 ? 480 : 360;
        } else [side, rate] = LEVEL[o.level];
        rate = Math.min(rate, was * 8 / length * .85);
        const f = Math.min(1, side / Math.min(w, h)), even = v => Math.max(2, Math.round(v * f / 2) * 2), size = { width: even(w), height: even(h) };
        const codec = await M.getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9', 'av1'], { ...size, bitrate: rate });
        if (!codec) throw new Error('This browser cannot make videos. Try the newest Chrome, Edge or Safari.');
        await aacReady();
        const r = await convert(s, mp4(), { video: { ...size, fit: 'fill', codec, bitrate: Math.round(rate), forceTranscode: true }, audio: { codec: await M.getFirstEncodableAudioCodec(['aac', 'opus']) ?? undefined, bitrate: 64000, forceTranscode: true } }, tick);
        return { ...r, ...size };
      };
      let r = await attempt(1);
      if (r && o.level === 'target' && r.blob.size > o.mb * 1e6) r = await attempt(.93 * o.mb * 1e6 / r.blob.size);
      if (!r || r.blob.size >= was) return { name: s.file.name, blob: s.file, plain: true, note: `This video is already small at ${kb(was)}, so it was left as it is.` };
      const over = o.level === 'target' && r.blob.size > o.mb * 1e6;
      return { name: `${base(s.file)}-small.mp4`, blob: r.blob, plain: true, note: `${kb(was)} is now ${kb(r.blob.size)}, ${Math.round((1 - r.blob.size / was) * 100)}% smaller, at ${r.width} × ${r.height}.${over ? ' That is still over your limit. Trim the video and try again.' : ''}${lostSound(r)}` };
    }
  };

  tools['video-to-gif'] = {
    ...common, takes: 'video', accept: VIDEO, icon: 'M4 5h16v14H4zM10 10.5A2 2 0 1 0 10 13.5V12H9M13 10v4M16 14v-4h2M16 12h1.5', words: 'animation meme sticker loop',
    tab: 'Video to GIF', name: 'Video to GIF', blurb: 'Turn a short moment into a looping GIF.', go: 'Make GIF',
    steps: ['Add a video.', 'Choose where the GIF starts and how long it runs.', 'Press Make GIF and save.'],
    tip: 'GIF files get big quickly. For a smaller one, use fewer seconds, a smaller width or fewer frames.',
    fields: [
      { id: 'from', type: 'time', label: 'Start', def: 0 },
      { id: 'secs', type: 'range', label: 'Length in seconds', def: 3, min: 1, max: 15 },
      { id: 'width', type: 'select', label: 'Width', def: '360', opts: [['240', 'Small, 240'], ['360', 'Medium, 360'], ['480', 'Large, 480']] },
      { id: 'fps', type: 'select', label: 'Smoothness', def: '10', opts: [['6', '6 frames a second'], ['10', '10 frames a second'], ['15', '15 frames a second']] }
    ],
    async open(s, tick, o) { await loadInfo(s); o.from = 0; },
    async run(s, o, tick) {
      wantVideo(s);
      const G = await import('./vendor/gifenc.js'), input = openFile(s.file);
      let on = true;
      s.cancel = () => { on = false; };
      try {
        const v = await input.getPrimaryVideoTrack();
        if (!await v.canDecode()) throw cannotRead();
        const w = Math.min(+o.width, s.info.w), h = Math.round(w * s.info.h / s.info.w), len = Math.min(+o.secs, s.info.length - o.from), n = Math.max(1, Math.floor(len * o.fps));
        const first = await v.getFirstTimestamp(), times = Array.from({ length: n }, (_, i) => first + +o.from + i / o.fps);
        const gif = G.GIFEncoder(), c = newCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true });
        let i = 0;
        for await (const f of new M.CanvasSink(v, { width: w, height: h, fit: 'fill', poolSize: 2 }).canvasesAtTimestamps(times)) {
          if (!on) throw new Error('Stopped.');
          tick(i++ / n);
          if (!f) continue;
          g.drawImage(f.canvas, 0, 0);
          const px = g.getImageData(0, 0, w, h).data, palette = G.quantize(px, 256);
          gif.writeFrame(G.applyPalette(px, palette), w, h, { palette, delay: Math.round(1000 / o.fps) });
          await new Promise(r => setTimeout(r));
        }
        gif.finish();
        return { name: `${base(s.file)}.gif`, blob: new Blob([gif.bytes()], { type: 'image/gif' }), note: `${w} × ${h}, ${plural(n, 'frame')}.` };
      } finally { s.cancel = null; input.dispose(); }
    }
  };

  tools['video-to-mp3'] = {
    ...common, takes: 'video audio', accept: `${VIDEO},${AUDIO}`, icon: 'M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0', words: 'extract audio song music sound convert wav m4a',
    tab: 'To MP3', name: 'Video or audio to MP3', blurb: 'Save the sound of a video, or change any sound file to MP3.', go: 'Make MP3',
    steps: ['Add a video or a sound file.', 'Choose the quality.', 'Press Make MP3 and save.'],
    tip: 'For lectures and voice notes, 96 kbps is plenty and keeps the file small.',
    fields: [{ id: 'rate', type: 'select', label: 'Quality', def: '192', opts: [['96', '96 kbps, for speech'], ['192', '192 kbps, for music'], ['320', '320 kbps, best']] }],
    open: loadInfo,
    async run(s, o, tick) {
      if (!s.info.audio) throw new Error('This file has no sound in it.');
      const r = await convert(s, await mp3(), { video: { discard: true }, audio: { codec: 'mp3', bitrate: o.rate * 1000, forceTranscode: true } }, tick);
      if (r.silent) throw cannotRead();
      return { name: `${base(s.file)}.mp3`, blob: r.blob, note: `${clock(s.info.length)} long.` };
    }
  };

  tools['merge-videos'] = {
    ...common, mode: 'files', many: true, takes: 'video', accept: VIDEO, icon: 'M3 6h8v12H3zM13 6h8v12h-8zM6 12h2M16 12h2', words: 'join combine clips together add',
    tab: 'Merge clips', name: 'Merge video clips', blurb: 'Join clips into one video, in the order you choose.', go: 'Merge clips', min: 2, need: 'Add at least one more clip to merge.', drop: 'Drop videos here',
    steps: ['Add two or more clips.', 'Put them in order with the arrows, or hold and drag.', 'Press Merge clips, play it to check, then save.'],
    tip: 'Clips with a different shape get black bars, so nothing is cut off. Trim each clip first if you only need part of it.',
    fields: [{ id: 'shape', type: 'select', label: 'Video shape', def: 'first', opts: [['first', 'Same as the first clip'], ['1280x720', 'Wide, 1280 × 720'], ['720x1280', 'Tall, 720 × 1280'], ['720x720', 'Square, 720 × 720']] }],
    async run(s, o, tick) {
      await lib();
      const list = s.items.map(i => i.info), total = list.reduce((n, c) => n + c.length, 0);
      if (list.some(c => !c.video)) throw new Error('One of these files has no video in it.');
      let [w, h] = o.shape === 'first' ? [list[0].w, list[0].h] : o.shape.split('x').map(Number);
      const f = Math.min(1, 1920 / Math.max(w, h));
      w = Math.round(w * f / 2) * 2; h = Math.round(h * f / 2) * 2;
      await aacReady();
      const codec = await M.getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9', 'av1'], { width: w, height: h }), sound = list.some(c => c.audio) && await M.getFirstEncodableAudioCodec(['aac', 'opus'], { numberOfChannels: 2, sampleRate: 48000 });
      if (!codec) throw new Error('This browser cannot make videos. Try the newest Chrome, Edge or Safari.');
      const out = newOutput(mp4()), c = newCanvas(w, h), g = c.getContext('2d'), video = new M.CanvasSource(c, { codec, bitrate: Math.round(w * h * 4.5) });
      out.addVideoTrack(video);
      const audio = sound && new M.AudioBufferSource({ codec: sound, bitrate: 128000 });
      if (audio) out.addAudioTrack(audio);
      let on = true;
      s.cancel = () => { on = false; };
      const inputs = s.items.map(i => openFile(i.file)), stop = () => { if (!on) throw new Error('Stopped.'); };
      try {
        await out.start();
        const pictures = async () => {
          let at = 0;
          for (const [i, input] of inputs.entries()) {
            const v = await input.getPrimaryVideoTrack();
            if (!await v.canDecode()) throw cannotRead();
            const zero = await input.getFirstTimestamp(), long = list[i].length - zero;
            for await (const p of new M.CanvasSink(v, { width: w, height: h, fit: 'contain', poolSize: 2 }).canvases()) {
              stop();
              const t = Math.max(0, p.timestamp - zero);
              if (t >= long) break;
              g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
              g.drawImage(p.canvas, 0, 0);
              await video.add(at + t, Math.min(p.duration || 1 / 30, long - t));
              tick((at + t) / total);
            }
            at += long;
          }
          video.close();
        };
        const sounds = async () => {
          if (!audio) return;
          const RATE = 48000, STEP = 10;
          let done = 0, at = 0;
          for (const [i, input] of inputs.entries()) {
            const a = await input.getPrimaryAudioTrack(), zero = await input.getFirstTimestamp(), long = list[i].length - zero;
            at += long;
            const sink = a && await a.canDecode() ? new M.AudioBufferSink(a) : null, frames = Math.round(at * RATE) - done;
            // Ten seconds at a time, so long clips do not fill the phone's memory.
            for (let from = 0; from < frames; from += STEP * RATE) {
              stop();
              const n = Math.min(STEP * RATE, frames - from), t0 = from / RATE, mix = new OfflineAudioContext(2, n, RATE);
              if (sink) for await (const b of sink.buffers(zero + t0, zero + t0 + n / RATE)) {
                const node = mix.createBufferSource(), when = b.timestamp - zero - t0;
                node.buffer = b.buffer;
                node.connect(mix.destination);
                node.start(Math.max(0, when), Math.max(0, -when));
              }
              await audio.add(await mix.startRendering());
            }
            done += frames;
          }
          audio.close();
        };
        await Promise.all([pictures(), sounds()]);
        await out.finalize();
        return { name: 'merged-video.mp4', blob: new Blob([out.target.buffer], { type: 'video/mp4' }), note: `${plural(list.length, 'clip')}, ${clock(total)} long, ${w} × ${h}.` };
      } catch (e) { on = false; await out.cancel().catch(() => {}); throw e; }
      finally { s.cancel = null; inputs.forEach(x => x.dispose()); }
    }
  };

  J.media = { toMp4, redraw, info, clock };
}
