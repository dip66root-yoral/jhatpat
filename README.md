# Jhatpat

Free tools for PDFs, photos, videos, study and everyday work. Everything runs in the visitor's browser, so files are never uploaded.

## Try it on your computer
The tools need a web address, so opening index.html by double-click is not enough. In this folder run `python -m http.server 8000`, then open http://localhost:8000.

## Put it online
There is no build step. Upload the whole folder to Vercel, Netlify or GitHub Pages as it is. `vercel.json` sets the security headers on Vercel.

## Where things are
- `index.html`, `css/style.css`: the page and its look
- `js/menu.js`: side menu, favourites and quick search
- `js/look.js`: light and dark switch
- `js/app.js`: home page, adding files, running a tool, saving
- `js/pdf-list.js`, `js/pdf-tools.js`: PDF tools
- `js/photo.js`: photo tools
- `js/media.js`: video and audio tools
- `js/link.js`, `js/link-worker.js`: video from a link. Only the worker may contact other sites (see `vercel.json`)
- `js/panels.js`: study, everyday and developer tools
- `js/scan.js`, `js/more-pdf.js`, `js/more-photo.js`, `js/more-media.js`, `js/more-panels.js`: scan, sign, password, signature, text from pictures, collage, blur, recorder, subtitles, EMI and GST, attendance, invoice
- `js/slides.js`, `js/cards.js`, `js/writer.js`: presentation maker (screens, drawing and files, writing)
- `js/util.js`, `js/ui.js`: small shared helpers
- `js/vendor/`: open-source parts (nothing is fetched from other sites except the fonts), with their licences in LICENSES.txt
- `404.html`, `share.png`, `robots.txt`: missing page, picture for shared links, search engines

To add a tool, add an entry to the matching list. The menu, search and home page pick it up.
