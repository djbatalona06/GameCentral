// The skylines behind the bleachers. Every one is made up from famous shapes and drawn here, never traced.
// One picture works for all the cameras: the game slides it up or down by the view's `lift`.
// The press box hides the middle from behind the pitcher, so the landmarks stand at the sides.
const CITY = { x: -240, y: -240, w: 1760, h: 412 };

function makeCity(id) {
  const D = 1.2, canvas = Object.assign(document.createElement('canvas'), { width: Math.round(CITY.w * D), height: Math.round(CITY.h * D) });
  const g = canvas.getContext('2d'), rand = seeded(29), R = CITY.x + CITY.w;
  g.scale(D, D); g.translate(-CITY.x, -CITY.y);
  const poly = (pts, fill, w = 3) => shape(g, (c) => { pts.forEach((p) => c.lineTo(...p)); c.closePath(); }, fill, w / 2);
  const box = (x, y, w, c) => poly([[x, y], [x + w, y], [x + w, 180], [x, 180]], c);
  const disc = (x, y, r, c, w = 3) => shape(g, (k) => k.arc(x, y, r, 0, 7), c, w / 2);
  const windows = (x, y, w, h, c, dx = 9, dy = 12) => { g.fillStyle = c; for (let b = y + 8; b < y + h - 6; b += dy) for (let a = x + 6; a < x + w - 6; a += dx) if (rand() < 0.75) g.fillRect(a, b, 4, 6); };
  const tower = (x, y, w, c, lit) => { box(x, y, w, c); windows(x, y, w, 170 - y, lit); };
  // A street of ordinary buildings, tall at the sides and low in the middle.
  const street = (colours, lit, low, high) => { for (let x = CITY.x - 10; x < R;) { const w = 34 + rand() * 42, side = Math.min(1, Math.abs(x + w / 2 - 640) / 560), top = 88 - (low + (high - low) * side) * (0.35 + rand() * 0.65); tower(x, top, w, colours[Math.floor(rand() * colours.length)], lit); x += w - 2; } };
  const sky = (top, ray, haze) => {
    g.fillStyle = top; g.fillRect(CITY.x, CITY.y, CITY.w, CITY.h);
    g.save(); g.translate(640, 230); g.fillStyle = ray;
    for (let i = -14; i < 14; i++) { g.beginPath(); g.moveTo(0, 0); for (const k of [0, 0.5]) { const a = -Math.PI / 2 + (i + k) * 0.14; g.lineTo(Math.cos(a) * 1500, Math.sin(a) * 1500); } g.fill(); }
    g.restore(); g.fillStyle = haze;
    for (let y = CITY.y, r = 0; y < 60; y += 5.5, r++) for (let x = CITY.x + (r % 2) * 5.5; x < R; x += 11) { const s = 3.2 * Math.max(0, 1 - (y - CITY.y) / 300); if (s > 0.3) { g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); } }
  };
  const cloud = (x, y, s, c = PAPER) => { for (const [grow, k] of [[4, INK], [0, c]]) { g.fillStyle = k; for (const [a, b, r] of [[-46, 6, 22], [-22, -10, 28], [10, -16, 32], [40, -4, 24], [62, 8, 16]]) { g.beginPath(); g.arc(x + a * s, y + b * s, r * s + grow, 0, 7); g.fill(); } g.fillRect(x - 50 * s - grow, y + 6 * s, 122 * s + grow * 2, 20 * s + grow); } };
  const clouds = (c) => { cloud(470, -60, 0.8, c); cloud(860, -92, 0.9, c); cloud(-150, -100, 0.8, c); cloud(1440, -110, 0.8, c); };
  const hills = (c) => poly([[CITY.x, 180], [CITY.x, 84], [-90, 58], [60, 92], [230, 54], [420, 88], [640, 70], [860, 92], [1060, 52], [1240, 90], [1400, 58], [R, 88], [R, 180]], c);

  ({
    // The game's own small working town.
    scrap() {
      sky('#C4D9CF', '#B6D0C9', '#A9C7C4'); clouds(PAPER); hills('#7FA08D');
      box(208, 26, 15, CLAY); box(236, 40, 15, CLAY); box(196, 82, 74, '#8A4B26');
      for (const [x, y] of [[215, 12], [208, -2], [218, -16], [244, 28], [238, 14]]) disc(x, y, 9, PAPER);
      for (const x of [1072, 1096, 1120]) line2(g, [[x, 60], [x + (x - 1096) * 0.35, 130]], 3.5, INK);
      poly([[1064, 26], [1128, 26], [1128, 62], [1064, 62]], PAPER); poly([[1058, 27], [1096, 4], [1134, 27]], STAMP);
      g.fillStyle = INK; g.font = '15px Slab'; g.textAlign = 'center'; g.fillText('SCRAP', 1096, 50);
    },
    // Stepped towers with a needle, and a green lady with a torch out in the harbour.
    new_york() {
      sky('#BFD8DC', '#AFCDD3', '#93BAC4'); clouds(PAPER);
      street(['#7F97A0', '#8E8574', '#A7694A', '#6F8791'], '#F5E6C4', 40, 120);
      const cx = 250; box(cx - 44, 20, 88, '#C9BD9F'); windows(cx - 44, 20, 88, 140, '#5B5A63'); box(cx - 32, -30, 64, '#D6CBAE'); windows(cx - 32, -30, 64, 60, '#5B5A63'); box(cx - 20, -62, 40, '#D6CBAE'); poly([[cx - 12, -62], [cx - 5, -88], [cx + 5, -88], [cx + 12, -62]], '#A9B7B4'); line2(g, [[cx, -88], [cx, -128]], 5, INK);
      const c2 = 345; box(c2 - 27, 6, 54, '#A9B7B4'); windows(c2 - 27, 6, 54, 150, '#3F5560'); for (let i = 0; i < 4; i++) poly([[c2 - 25 + i * 6, 6 - i * 17], [c2, -28 - i * 17], [c2 + 25 - i * 6, 6 - i * 17]], '#D5E0DC'); line2(g, [[c2, -78], [c2, -104]], 4, INK);
      const L = 1130; box(L - 34, 66, 68, '#C9A982'); box(L - 24, 40, 48, '#D9BD94');
      poly([[L - 18, 40], [L - 12, -26], [L - 16, -44], [L + 12, -44], [L + 12, -20], [L + 20, 40]], '#7FB5A0'); for (const x of [-8, 0, 8]) line2(g, [[L + x, -20], [L + x * 1.5, 36]], 2, '#4E8773');
      line2(g, [[L + 9, -40], [L + 24, -86]], 13, INK); line2(g, [[L + 9, -40], [L + 24, -86]], 8, '#7FB5A0'); poly([[L + 18, -88], [L + 32, -88], [L + 28, -78], [L + 21, -78]], '#C08A1E'); poly([[L + 18, -88], [L + 25, -112], [L + 32, -88]], MUSTARD);
      disc(L - 1, -57, 12, '#7FB5A0'); for (let i = -3; i <= 3; i++) line2(g, [[L - 1 + i * 3.5, -66], [L - 1 + i * 8, -80 + Math.abs(i) * 3]], 3.5, '#4E8773'); poly([[L - 25, -20], [L - 9, -26], [L - 5, 0], [L - 21, 6]], '#A6D0BE');
    },
    // Black boxes with twin masts, a leaning lattice tower, a wheel on the pier, and the lake at sunset.
    chicago() {
      sky('#F0C9A0', '#EBBB8B', '#E0A574'); disc(560, 40, 60, '#F5E6C4', 0); clouds('#F8DFC0');
      street(['#6E5B63', '#8A5B4A', '#5D6877', '#A3714F'], '#F6D58A', 40, 110);
      const W = 300; for (const [x, y, w] of [[-52, 36, 35], [17, 12, 35], [-35, -22, 35], [0, -52, 35]]) { box(W + x, y, w, '#33383D'); windows(W + x, y, w, 160 - y, '#F6D58A', 8, 13); } box(W - 18, -78, 36, '#33383D'); for (const x of [-9, 9]) { line2(g, [[W + x, -78], [W + x, -132]], 5, INK); line2(g, [[W + x, -98], [W + x, -124]], 2.5, PAPER); }
      const H = 190; poly([[H - 38, 180], [H - 24, -26], [H + 24, -26], [H + 38, 180]], '#4B4247'); for (let i = 0; i < 4; i++) { const y = -26 + i * 46, a = 24 + i * 3.2, b = a + 3.2; line2(g, [[H - a, y], [H + b, y + 46]], 3, '#C98F6E'); line2(g, [[H + a, y], [H - b, y + 46]], 3, '#C98F6E'); } for (const x of [-10, 10]) line2(g, [[H + x, -26], [H + x, -70]], 4, INK);
      const F = 1170, fy = 22; for (const s of [-1, 1]) line2(g, [[F, fy], [F + s * 40, 140]], 7, INK); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; line2(g, [[F, fy], [F + Math.cos(a) * 66, fy + Math.sin(a) * 66]], 2.5, INK); } circle(g, F, fy, 66, 9, INK); circle(g, F, fy, 66, 4, PAPER); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; disc(F + Math.cos(a) * 66, fy + Math.sin(a) * 66, 8, i % 2 ? STAMP : MUSTARD); } disc(F, fy, 9, PAPER);
    },
    // The orange bridge in the fog, painted houses on the hill, and a pointed tower.
    san_francisco() {
      sky('#CFDDDD', '#C0D2D4', '#AFC6CB'); hills('#8AA38C');
      const deck = 74, T = [80, 330], O = '#C8472B';
      for (const [x0, x1, y0, y1] of [[-200, T[0], 74, -92], [T[0], T[1], -92, -92], [T[1], 560, -92, 74]]) { const pts = []; for (let i = 0; i <= 24; i++) { const t = i / 24, sag = y0 === y1 ? 142 * 4 * t * (1 - t) : 46 * 4 * t * (1 - t) * 0.6; pts.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + sag]); } line2(g, pts, 8, INK); line2(g, pts, 4, O); pts.forEach(([x, y], i) => { if (i % 2) line2(g, [[x, y], [x, deck]], 1.8, O); }); }
      for (const x of T) { for (const s of [-1, 1]) poly([[x + s * 15 - 6, 180], [x + s * 13 - 5, -104], [x + s * 13 + 5, -104], [x + s * 15 + 6, 180]], O); for (const y of [-92, -48, -4, 40]) poly([[x - 19, y], [x + 19, y], [x + 19, y + 9], [x - 19, y + 9]], O); }
      poly([[-240, deck], [580, deck], [580, deck + 12], [-240, deck + 12]], O);
      cloud(-60, 100, 1.4, '#E9EFEC'); cloud(205, 104, 1.5, '#E9EFEC'); cloud(450, 108, 1.5, '#E9EFEC'); clouds('#E9EFEC');
      street2(); function street2() { for (let x = 880; x < R; x += 46) { const y = 70 - Math.sin((x - 880) / 640 * Math.PI) * 54, c = ['#E59A8C', '#8FC6CC', MUSTARD, '#A9C78D', '#D9B48A', '#C9A6C4'][Math.floor((x - 880) / 46) % 6]; box(x, y, 46, c); poly([[x - 2, y], [x + 23, y - 24], [x + 48, y]], shade(c, -0.25)); poly([[x + 7, y + 10], [x + 23, y + 10], [x + 23, y + 30], [x + 7, y + 30]], PAPER, 2.5); disc(x + 23, y - 8, 4, PAPER, 2); } }
      const P = 1130; poly([[P - 34, 180], [P, -146], [P + 34, 180]], '#EDE4CC'); for (let y = -80; y < 60; y += 12) line2(g, [[P - (y + 146) * 0.085, y], [P + (y + 146) * 0.085, y]], 2, '#5B5A63'); for (const s of [-1, 1]) poly([[P + s * 12, 20], [P + s * 15, -46], [P + s * 23, 60]], '#D9CDB0', 2);
    },
    // A clock tower, a big wheel by the river, a bridge with two gates, and rain on the way.
    london() {
      sky('#C9CEC9', '#BDC4C1', '#A9B3B3'); clouds('#E4E3D8');
      street(['#8E8574', '#A7694A', '#767C7E', '#9C8A6A'], '#F5E6C4', 26, 60);
      const B = 220; box(B - 23, -40, 46, '#D9BD84'); for (const x of [-12, 0, 12]) line2(g, [[B + x, -4], [B + x, 100]], 2.5, '#8A6B47'); poly([[B - 28, -54], [B + 28, -54], [B + 28, -4], [B - 28, -4]], '#E3CB98'); disc(B, -29, 19, PAPER); line2(g, [[B, -29], [B, -43]], 3, INK); line2(g, [[B, -29], [B + 9, -24]], 3, INK); poly([[B - 26, -54], [B - 16, -80], [B + 16, -80], [B + 26, -54]], '#4F6B62'); poly([[B - 14, -80], [B, -126], [B + 14, -80]], '#4F6B62'); line2(g, [[B, -124], [B, -142]], 3.5, INK);
      box(B + 24, 50, 170, '#D9BD84'); for (let x = B + 32; x < B + 190; x += 14) { line2(g, [[x, 60], [x, 100]], 3, '#8A6B47'); poly([[x - 4, 50], [x, 36], [x + 4, 50]], '#D9BD84', 2); }
      const E = -20, ey = 0; for (const s of [-1, 1]) line2(g, [[E, ey], [E + s * 32, 150]], 6, INK); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; line2(g, [[E, ey], [E + Math.cos(a) * 88, ey + Math.sin(a) * 88]], 1.6, '#5B6B70'); } circle(g, E, ey, 88, 8, INK); circle(g, E, ey, 88, 3.5, '#EFF3EE'); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8 + 0.1; disc(E + Math.cos(a) * 95, ey + Math.sin(a) * 95, 7, '#D5E6E8', 2.5); }
      const T = [1090, 1230]; poly([[960, 72], [1370, 72], [1370, 84], [960, 84]], '#6FA3B0'); poly([[T[0], -14], [T[1], -14], [T[1], 2], [T[0], 2]], '#6FA3B0'); for (const x of T) { box(x - 21, -30, 42, '#CDBB94'); for (const y of [-14, 18, 50]) poly([[x - 9, y], [x + 9, y], [x + 9, y + 18], [x - 9, y + 18]], '#5B5A63', 2); for (const s of [-1, 1]) poly([[x + s * 18 - 5, -30], [x + s * 18, -54], [x + s * 18 + 5, -30]], '#4F6B7A', 2.5); poly([[x - 14, -30], [x, -78], [x + 14, -30]], '#4F6B7A'); } for (const [a, b, s] of [[T[0] - 20, 960, 1], [T[1] + 20, 1370, 1]]) { const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push([a + (b - a) * t, -10 + 82 * Math.pow(t, 0.6)]); } line2(g, pts, 7, INK); line2(g, pts, 3.5, '#8FC6CC'); }
    },
    // A red tower, a snowy mountain, a pagoda and shop signs after dark.
    tokyo() {
      sky('#4A4C74', '#545782', '#3B3D63'); disc(520, -70, 34, '#F5E6C4', 0); for (let i = 0; i < 90; i++) { g.fillStyle = PAPER; g.beginPath(); g.arc(CITY.x + rand() * CITY.w, CITY.y + rand() * 240, 0.8 + rand() * 1.6, 0, 7); g.fill(); }
      const M = 1230; poly([[M - 330, 180], [M - 60, -84], [M - 20, -90], [M + 20, -88], [M + 62, -80], [M + 330, 180]], '#7A83AE'); poly([[M - 100, -45], [M - 60, -84], [M - 20, -90], [M + 20, -88], [M + 62, -80], [M + 102, -42], [M + 66, -50], [M + 40, -26], [M + 8, -48], [M - 26, -22], [M - 58, -48]], '#F2F0EA');
      street(['#2F3357', '#3A3F69', '#4B3A5E', '#283A56'], '#F6D58A', 34, 84);
      const T = 220, O = '#E4572E', w = (y) => 9 + Math.pow((y + 110) / 220, 2) * 62;
      for (const s of [-1, 1]) { const leg = []; for (let y = -110; y <= 130; y += 12) leg.push([T + s * w(y), y]); line2(g, leg, 11, INK); line2(g, leg, 6, O); }
      for (let y = -98; y < 110; y += 26) { line2(g, [[T - w(y), y], [T + w(y + 26), y + 26]], 3.5, PAPER); line2(g, [[T + w(y), y], [T - w(y + 26), y + 26]], 3.5, PAPER); line2(g, [[T - w(y), y], [T + w(y), y]], 4, O); }
      poly([[T - 40, 14], [T + 40, 14], [T + 34, 32], [T - 34, 32]], PAPER); poly([[T - 18, -72], [T + 18, -72], [T + 15, -60], [T - 15, -60]], PAPER); line2(g, [[T, -108], [T, -158]], 9, INK); line2(g, [[T, -108], [T, -154]], 5, O);
      const G = 1100; for (let i = 0; i < 4; i++) { const y = 74 - i * 36, h = 54 - i * 8; poly([[G - h * 0.55, y], [G + h * 0.55, y], [G + h * 0.55, y + 24], [G - h * 0.55, y + 24]], '#B43C22'); poly([[G - h - 8, y + 3], [G - h * 0.6, y - 12], [G + h * 0.6, y - 12], [G + h + 8, y + 3], [G + h * 0.8, y + 5], [G - h * 0.8, y + 5]], '#2C5E5A'); } line2(g, [[G, -46], [G, -82]], 5, MUSTARD);
      for (const [x, y, c, a] of [[345, 30, '#F25C8A', '★'], [402, 46, '#46C2CB', '●'], [36, 28, MUSTARD, '▲'], [-40, 40, '#46C2CB', '★'], [1370, 40, '#F25C8A', '●'], [1440, 26, MUSTARD, '★']]) { poly([[x, y], [x + 24, y], [x + 24, y + 58], [x, y + 58]], c); g.fillStyle = INK; g.font = '18px sans-serif'; g.textAlign = 'center'; for (let i = 0; i < 3; i++) g.fillText(a, x + 12, y + 18 + i * 18); }
    },
  })[id]();

  const img = g.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < img.data.length; i += 4) { const v = (rand() - 0.5) * 10; for (const k of [0, 1, 2]) img.data[i + k] += v; }
  g.putImageData(img, 0, 0);
  return canvas.toDataURL('image/webp', 0.86);
}
const CITIES = ['new_york', 'chicago', 'san_francisco', 'london', 'tokyo', 'scrap'];
