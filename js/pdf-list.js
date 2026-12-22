/* The PDF tools. The PDF work itself is in pdf-tools.js, which loads when it is first needed.
   mode: 'files' = a list of files to reorder, 'pages' = pages to reorder and rotate,
   'pick' = click pages to choose them, 'look' = preview only */
{
  const { plural, base, kb, pdfBlob, zipOr } = J;
  const PDF = 'application/pdf,.pdf';

  // A picture of one page of a finished PDF, to check before saving.
  async function look(bytes, n) {
    const doc = await PdfTools.view(bytes);
    try { return await PdfTools.renderPage(doc, n, 1); } finally { doc.destroy(); }
  }

  Object.assign(J.tools, {
    merge: {
      cat: 'pdf', takes: 'pdf', lib: 'pdf', icon: 'M8 4v5a4 4 0 0 0 4 4v7M16 4v5a4 4 0 0 1-4 4M9 17l3 3 3-3', words: 'join combine together add',
      steps: ["Add two or more PDFs.", "Drag them into order, or use the arrows.", "Press Merge PDFs and save the new file."],
      tip: "Pages keep their own size and direction, so you can mix A4 notes with landscape slides. Fillable boxes may stop working after merging.",
      tab: 'Merge', name: 'Merge PDF', blurb: 'Join several PDFs into one, in the order you choose.', go: 'Merge PDFs',
      mode: 'files', accept: PDF, many: true, drop: 'Drop PDFs here', min: 2, need: 'Add at least one more PDF to merge.',
      async run(s, o, tick) { return { name: 'merged.pdf', blob: pdfBlob(await PdfTools.merge(s.items.map(i => i.bytes), tick)) }; }
    },
    split: {
      cat: 'pdf', takes: 'pdf', lib: 'pdf', icon: 'M12 4v6a5 5 0 0 0-5 5v5M12 10a5 5 0 0 1 5 5v5M4 17l3 3 3-3M14 17l3 3 3-3', words: 'separate extract cut take out pages',
      steps: ["Add one PDF.", "Click the pages you want, or type a range such as 1-3, 5.", "Press Split PDF. Several files are saved together as one ZIP."],
      tip: "To send only one certificate from a long scan, choose its page and leave \"One PDF from chosen pages\" on.",
      tab: 'Split', name: 'Split PDF', blurb: 'Take out the pages you need, or break a file into parts.', go: 'Split PDF',
      mode: 'pick', accept: PDF, drop: 'Drop a PDF here',
      fields: [
        { id: 'how', type: 'radio', label: 'Make', def: 'pick', opts: [['pick', 'One PDF from chosen pages'], ['each', 'A PDF for every page'], ['every', 'A PDF for every few pages']] },
        { id: 'range', type: 'text', label: 'Pages', def: '1', hint: 'Click pages, or type like 1-3, 5', when: o => o.how === 'pick' },
        { id: 'size', type: 'number', label: 'Pages in each PDF', def: 2, min: 1, max: 999, when: o => o.how === 'every' }
      ],
      async run(s, o, tick) {
        const total = s.items.length, all = s.items.map(i => i.n), b = base(s.file);
        if (o.how === 'pick') {
          const p = PdfTools.parseRange(o.range, total);
          if (!p.length) throw new Error('Choose at least one page.');
          return { name: `${b}-pages.pdf`, blob: pdfBlob((await PdfTools.extract(s.bytes, [p], tick))[0]), note: `${plural(p.length, 'page')} taken out.` };
        }
        const step = o.how === 'each' ? 1 : +o.size, groups = [];
        for (let i = 0; i < total; i += step) groups.push(all.slice(i, i + step));
        const out = await PdfTools.extract(s.bytes, groups, tick);
        return zipOr(out.map((x, i) => ({ name: `${b}-${PdfTools.toRange(groups[i])}.pdf`, blob: pdfBlob(x) })), `${b}-split`);
      }
    },
    compress: {
      cat: 'pdf', takes: 'pdf', lib: 'pdf', icon: 'M12 3v6M9 6l3 3 3-3M12 21v-6M9 18l3-3 3 3M4 12h16', words: 'smaller reduce size shrink kb limit',
      steps: ["Add one PDF.", "Pick a level, or choose \"Under a size limit\" and type the KB a form asks for.", "Check the new size, then save."],
      tip: "Light and Medium shrink only the photos, so text stays sharp and selectable. Strong and very low limits may turn pages into pictures, and the result tells you if that happened. A PDF with only text has little to shrink.",
      tab: 'Compress', name: 'Compress PDF', blurb: 'Make a PDF smaller, or get it under the limit a form asks for.', go: 'Compress PDF',
      mode: 'look', accept: PDF, drop: 'Drop a PDF here',
      fields: [
        { id: 'level', type: 'radio', label: 'How small?', def: 'medium', opts: [['light', 'Light', 'Photos stay clear'], ['medium', 'Medium', 'Good for email and WhatsApp'], ['strong', 'Strong', 'Pages may become pictures'], ['target', 'Under a size limit', 'For online forms']] },
        { id: 'kb', type: 'number', label: 'Limit in KB', def: 200, min: 5, max: 100000, when: o => o.level === 'target' }
      ],
      async run(s, o, tick) {
        const r = await PdfTools.compress(s.bytes, { level: o.level, kb: +o.kb }, tick), was = s.bytes.length, now = r.bytes.length;
        let note = now < was ? `${kb(was)} is now ${kb(now)}, ${Math.round((1 - now / was) * 100)}% smaller.` : `This file is ${kb(was)} and could not be made smaller at this setting.`;
        if (o.level === 'target' && now === was && !r.missed) note = `Your file is already ${kb(was)}, under the limit.`;
        if (r.missed) note += ` That is still over ${o.kb} KB. Try splitting out fewer pages first.`;
        if (r.flat) note += ' Pages became pictures, so check that small text is readable.';
        return { name: `${base(s.file)}-compressed.pdf`, blob: pdfBlob(r.bytes), note, plain: true };
      }
    },
    organise: {
      cat: 'pdf', takes: 'pdf', lib: 'pdf', icon: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z', words: 'reorder rotate delete remove arrange turn pages',
      steps: ["Add one PDF.", "Rotate, remove or move any page. Undo brings back your last change.", "Press Make new PDF and save it."],
      tip: "Rotating here is permanent in the new file, so a sideways scan opens the right way up for everyone.",
      tab: 'Organise', name: 'Organise pages', blurb: 'Reorder, rotate or delete pages.', go: 'Make new PDF',
      mode: 'pages', accept: PDF, drop: 'Drop a PDF here',
      async run(s) { return { name: `${base(s.file)}-organised.pdf`, blob: pdfBlob(await PdfTools.arrange(s.bytes, s.items)), note: `${plural(s.items.length, 'page')}.` }; }
    },
    'images-to-pdf': {
      cat: 'pdf', takes: 'image', lib: 'pdf', icon: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15.5 9h.01', words: 'photo picture jpg png scan convert',
      steps: ["Add JPG, PNG or WebP images.", "Put them in page order and choose the page size.", "Press Make PDF and save it."],
      tip: "For assignments, photograph pages in daylight from straight above. If the PDF is too heavy afterwards, send it on to Compress.",
      tab: 'Images to PDF', name: 'Images to PDF', blurb: 'Turn photos or scans into one PDF.', go: 'Make PDF',
      mode: 'files', accept: 'image/jpeg,image/png,image/webp', many: true, drop: 'Drop JPG, PNG or WebP images here',
      fields: [
        { id: 'size', type: 'select', label: 'Page size', def: 'a4', opts: [['a4', 'A4'], ['letter', 'US Letter'], ['fit', 'Same shape as the image']] },
        { id: 'margin', type: 'select', label: 'Margin', def: '20', opts: [['0', 'None'], ['20', 'Small'], ['48', 'Wide']] }
      ],
      async run(s, o, tick) { return { name: 'images.pdf', blob: pdfBlob(await PdfTools.fromImages(s.items.map(i => i.file), o, tick)), note: `${plural(s.items.length, 'page')}.` }; }
    },
    'pdf-to-images': {
      cat: 'pdf', takes: 'pdf', lib: 'pdf', icon: 'M14 3H6v18h12V7zM14 3v4h4M9 17l2.5-3 1.5 1.5 1-1 1.5 2.5', words: 'photo picture jpg png convert export',
      steps: ["Add one PDF.", "Choose JPG or PNG and the quality.", "Press Make images. Several pages are saved as one ZIP."],
      tip: "Use JPG for sharing and PNG when small text must stay crisp. Print quality makes much larger files.",
      tab: 'PDF to images', name: 'PDF to images', blurb: 'Save every page as a picture.', go: 'Make images',
      mode: 'look', accept: PDF, drop: 'Drop a PDF here',
      fields: [
        { id: 'type', type: 'select', label: 'Format', def: 'jpg', opts: [['jpg', 'JPG, smaller files'], ['png', 'PNG, sharpest text']] },
        { id: 'dpi', type: 'select', label: 'Quality', def: '150', opts: [['96', 'Screen'], ['150', 'Good'], ['300', 'Print']] }
      ],
      async run(s, o, tick) {
        const out = await PdfTools.toImages(s.bytes, { type: o.type, dpi: +o.dpi }, tick), b = base(s.file);
        return zipOr(out.map((x, i) => ({ name: `${b}-${i + 1}.${o.type}`, blob: new Blob([x], { type: o.type === 'png' ? 'image/png' : 'image/jpeg' }) })), `${b}-images`);
      }
    },
    numbers: {
      cat: 'pdf', takes: 'pdf', lib: 'pdf', icon: 'M10 4 8 20M16 4l-2 16M5 9h15M4 15h15', words: 'page numbers numbering',
      steps: ["Add one PDF.", "Choose the position, style and first number.", "Press Add numbers and save."],
      tip: "If your report has a cover, split it off first, number the rest, then merge the cover back on.",
      tab: 'Page numbers', name: 'Add page numbers', blurb: 'Number the pages of a report or project file.', go: 'Add numbers',
      mode: 'look', accept: PDF, drop: 'Drop a PDF here',
      fields: [
        { id: 'place', type: 'select', label: 'Position', def: 'bottom-centre', opts: [['bottom-centre', 'Bottom centre'], ['bottom-right', 'Bottom right'], ['bottom-left', 'Bottom left'], ['top-centre', 'Top centre'], ['top-right', 'Top right'], ['top-left', 'Top left']] },
        { id: 'style', type: 'select', label: 'Style', def: 'n', opts: [['n', '1'], ['page', 'Page 1'], ['of', '1 of 10']] },
        { id: 'start', type: 'number', label: 'Start from', def: 1, min: 0, max: 99999 }
      ],
      async run(s, o) { return { name: `${base(s.file)}-numbered.pdf`, blob: pdfBlob(await PdfTools.number(s.bytes, o)) }; }
    },
    watermark: {
      cat: 'pdf', takes: 'pdf', lib: 'pdf', icon: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z', words: 'stamp text name draft copy protect',
      steps: ["Add one PDF.", "Type the text, then choose its colour and strength.", "Press Add watermark and save."],
      tip: "Write the purpose on copies of ID papers, such as \"For college admission only\". It makes a leaked copy harder to misuse, though a watermark can still be edited out.",
      tab: 'Add watermark', name: 'Add a watermark', blurb: 'Put your name or a notice across every page, in any language.', go: 'Add watermark',
      mode: 'look', accept: PDF, drop: 'Drop a PDF here',
      fields: [
        { id: 'text', type: 'text', label: 'Text', def: 'DRAFT', maxlength: 60 },
        { id: 'color', type: 'color', label: 'Colour', def: '#e23d68' },
        { id: 'opacity', type: 'range', label: 'Strength', def: 25, min: 5, max: 100 },
        { id: 'angle', type: 'select', label: 'Direction', def: '45', opts: [['45', 'Diagonal'], ['0', 'Straight across']] }
      ],
      async run(s, o) {
        if (!o.text.trim()) throw new Error('Type the watermark text first.');
        return { name: `${base(s.file)}-watermark.pdf`, blob: pdfBlob(await PdfTools.watermark(s.bytes, { ...o, text: o.text.trim() })) };
      }
    },
    unwatermark: {
      cat: 'pdf', takes: 'pdf', lib: 'pdf', icon: 'M8.5 8C7 10 6 12.2 6 14a6 6 0 0 0 10.5 4M10.2 5.5 12 3s6 6.5 6 11M4 4l16 16', words: 'remover erase delete clean stamp logo text take off unwatermark',
      steps: ["Add one PDF.", "Tick what to remove. Likely watermarks are already ticked.", "Press Remove watermark, check the page shown, then save."],
      tip: "Use this only on your own files, or ones you have permission to change. If the watermark is part of a scan, choose \"Fade it out\". That works on light marks over dark text, not on dark marks or photos.",
      tab: 'Remove watermark', name: 'Remove a watermark', blurb: 'Take a watermark off your own PDF.', go: 'Remove watermark',
      mode: 'look', accept: PDF, drop: 'Drop a PDF here',
      fields: [
        { id: 'how', type: 'radio', label: 'How?', def: 'find', opts: [['find', 'Find and remove it', 'Text stays sharp'], ['fade', 'Fade it out', 'For scans. Pages become pictures']] },
        { id: 'strength', type: 'range', label: 'Strength', def: 50, min: 10, max: 100, hint: 'Higher clears darker marks, but can thin the text', when: o => o.how === 'fade' }
      ],
      async open(s, tick, o) { o.how = 'find'; s.found = (await PdfTools.findMarks(s.bytes, tick)).map(m => ({ ...m, on: m.likely })); },
      async run(s, o, tick) {
        const name = `${base(s.file)}-clean.pdf`;
        if (o.how === 'fade') {
          const b = await PdfTools.fadeMarks(s.bytes, +o.strength, tick);
          return { name, blob: pdfBlob(b), peek: await look(b, 1), note: 'Pages became pictures, so check that the text is still readable.' };
        }
        const keys = s.found.filter(m => m.on).map(m => m.key);
        if (!keys.length) throw new Error(s.found.length ? 'Tick at least one thing to remove.' : 'No separate watermark was found. Choose "Fade it out" instead.');
        const r = await PdfTools.removeMarks(s.bytes, keys, tick);
        return { name, blob: pdfBlob(r.bytes), peek: await look(r.bytes, r.first + 1), note: `Removed from ${plural(r.pages, 'page')}.` };
      }
    }
  });
}
