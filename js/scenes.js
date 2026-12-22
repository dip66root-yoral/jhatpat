// A small drawing for each section of the home page. Each one shows a job before it is done;
// css/style.css moves the parts to "after" when the panel is pointed at, or scrolled into view on a phone.
(() => {
  const lines = (x, y, widths) => widths.map((w, i) => `<rect class="pen" x="${x}" y="${y + i * 11}" width="${w}" height="4" rx="2"/>`).join('');
  const sheet = (n, inside) => `<g class="move sheet${n}"><rect class="paper" x="-42" y="-56" width="84" height="112" rx="7"/>${inside}</g>`;
  const label = (x, y, w, text, cls) => `<g class="move ${cls}"><rect class="tag" x="${x}" y="${y}" width="${w}" height="30" rx="15"/><text x="${x + w / 2}" y="${y + 20.5}" text-anchor="middle">${text}</text></g>`;
  const swap = (x, y, w, before, after) => label(x, y, w, before, 'before') + label(x, y, w, after, 'after');

  // A QR-like pattern, the same on every visit. The three corner squares are drawn separately.
  let seed = 7;
  const dots = [];
  for (let y = 0; y < 13; y++) for (let x = 0; x < 13; x++) {
    seed = (seed * 73 + 41) % 1009;
    const corner = (x < 5 && y < 5) || (x > 7 && y < 5) || (x < 5 && y > 7);
    if (!corner && seed % 2) dots.push(`<rect class="move dot d${(x + y) % 6}" x="${x * 9}" y="${y * 9}" width="8" height="8" rx="2"/>`);
  }
  const eye = (x, y) => `<path class="eye" d="M${x + 3.5} ${y + 3.5}h29v29h-29z"/><rect class="ink" x="${x + 12}" y="${y + 12}" width="12" height="12" rx="2"/>`;
  const wave = [8, 16, 26, 14, 30, 20, 10, 24, 34, 18, 12, 28, 22, 9, 19, 31, 15, 25, 11, 21, 33, 17, 13, 27, 19, 9, 23, 14, 29, 12];
  const frame = (x, i) => `<g transform="translate(${x} 34)"><rect class="shot" width="62" height="54" rx="4"/><circle class="orb" cx="${16 + i * 7}" cy="${30 - i * 3}" r="6"/><path class="hill" d="M0 50V42l18-13 14 11 12-8 18 14v4a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4z"/></g>`;

  window.SCENES = Object.fromEntries(Object.entries({
    pdf: `<g transform="translate(200 84)">
      ${sheet(1, lines(-29, -38, [44, 58, 52, 58, 36]))}
      ${sheet(3, `<rect class="tone" x="-29" y="-40" width="58" height="36" rx="4"/>${lines(-29, 8, [58, 48, 54])}`)}
      ${sheet(2, `${lines(-29, -38, [36, 58, 58, 50])}<path class="sign" d="M-27 32c8-18 13-15 9-3s7 4 11-4 7 0 6 4 9 1 13-4 6 5 14 2"/>`)}
    </g>${swap(293, 126, 88, '3 files', '1 file')}`,
    photo: `<g transform="translate(92 20)"><clipPath id="sc-photo"><rect width="216" height="130" rx="8"/></clipPath><g clip-path="url(#sc-photo)"><rect class="shot" width="216" height="130"/><circle class="orb" cx="150" cy="42" r="15"/><path class="hill far" d="M0 104l56-46 44 36 38-24 78 50v20H0z"/><path class="hill" d="M0 130v-14l70-34 52 30 40-18 54 26v10z"/></g>
      <path class="veil" fill-rule="evenodd" d="M0 0h216v130H0zM62 12h106v106H62z"/>
      <g class="move crop"><path class="grip" vector-effect="non-scaling-stroke" d="M62 34V12h22M146 12h22v22M168 96v22h-22M84 118H62V96"/></g></g>${swap(293, 126, 88, '2.4 MB', '48 KB')}`,
    media: `<rect class="reel" x="22" y="24" width="356" height="74" rx="9"/>${[0, 1, 2, 3, 4].map(i => frame(33 + i * 68, i)).join('')}
      ${wave.map((h, i) => `<rect class="bar" x="${35 + i * 11.2}" y="${130 - h / 2}" width="5" height="${h}" rx="2.5"/>`).join('')}
      <rect class="move cut left" x="22" y="24" width="84" height="126" rx="9"/><rect class="move cut right" x="294" y="24" width="84" height="126" rx="9"/>
      <g class="move from"><rect class="tone" x="103" y="18" width="10" height="138" rx="5"/></g><g class="move to"><rect class="tone" x="287" y="18" width="10" height="138" rx="5"/></g>
      <path class="move play" d="M136 18v138"/>`,
    student: `<g transform="translate(200 85)"><rect class="paper back" x="-96" y="-68" width="192" height="116" rx="8"/><rect class="paper" x="-112" y="-56" width="224" height="126" rx="8"/>
      <rect class="ink" x="-94" y="-38" width="82" height="9" rx="4.500"/>${lines(-94, -16, [68, 74, 60, 70, 44])}
      ${[34, 52, 44, 78].map((h, i) => `<rect class="move grow ${i === 3 ? 'tone' : 'pen'} g${i}" x="${14 + i * 22}" y="${52 - h}" width="15" height="${h}" rx="3"/>`).join('')}
      <path class="axis" d="M8 55h92"/></g>`.replace('4.500', '4.5'),
    everyday: `<rect class="paper" x="46" y="18" width="134" height="134" rx="12"/><g transform="translate(54.500 26.500)">${dots.join('')}${eye(0, 0)}${eye(81, 0)}${eye(0, 81)}</g>
      <rect class="field" x="206" y="28" width="150" height="42" rx="10"/>${[0, 1, 2, 3, 4, 5, 6].map(i => `<circle class="move key k${i}" cx="${226 + i * 18}" cy="49" r="5"/>`).join('')}
      <rect class="field" x="206" y="86" width="150" height="56" rx="10"/><text class="big move before" x="281" y="121" text-anchor="middle">1 inch</text><text class="big move after" x="281" y="121" text-anchor="middle">2.54 cm</text>`.replaceAll('.500', '.5'),
    code: `<rect class="field" x="60" y="16" width="280" height="138" rx="12"/><path class="axis" d="M60 42h280"/><circle class="pen" cx="78" cy="29" r="4"/><circle class="pen" cx="92" cy="29" r="4"/><circle class="pen" cx="106" cy="29" r="4"/>
      <g class="mono"><text x="80" y="66">{</text>
      <text class="move in" x="80" y="87"><tspan class="hot">"tool"</tspan>: "Jhatpat",</text>
      <text class="move in" x="80" y="108"><tspan class="hot">"free"</tspan>: true,</text>
      <text class="move in" x="80" y="129"><tspan class="hot">"uploads"</tspan>: 0</text><text x="80" y="147">}</text></g>`
  }).map(([k, art]) => [k, `<svg class="scene" viewBox="0 0 400 170" aria-hidden="true" focusable="false">${art}</svg>`]));
})();
