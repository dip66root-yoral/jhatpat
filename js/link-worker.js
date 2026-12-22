/* Fetches one video file from the link a visitor pastes. It runs on its own, away from the page, so that only this
   small file may contact other sites. vercel.json gives it that permission and keeps the rest of the site closed. */
onmessage = async ({ data: url }) => {
  try {
    const r = await fetch(url, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!r.ok) return postMessage({ problem: r.status === 404 || r.status === 410 ? 'missing' : 'refused' });
    const type = (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase(), total = +r.headers.get('content-length') || 0;
    if (/^text\/|json|xml/.test(type)) return postMessage({ problem: 'page' });
    if (/mpegurl|dash/.test(type)) return postMessage({ problem: 'stream' });
    const parts = [], reader = r.body.getReader();
    let got = 0, told = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      got += value.length;
      if (Date.now() - told > 150) { told = Date.now(); postMessage({ got, total }); }
    }
    postMessage({ blob: new Blob(parts, { type }), url: r.url });
  } catch (e) {
    postMessage({ problem: 'blocked' });
  }
};
