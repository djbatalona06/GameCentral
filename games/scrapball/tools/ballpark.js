// Paints the pop-up-book ballpark. Uses the same camera numbers as the game (src/data/field.json),
// so painted bases sit exactly where the rules think they are. One painting per camera view.
function makePark(name) {
  const LEFT = -240, TOP = -120, WIDE = 1760, TALL = 960, DETAIL = name === 'wide' ? 1.45 : 1.2, NEAR = 5;
  const cam = DATA.field.views[name], fence = DATA.field.fence;
  const out = cam.toward > 0; // looking out at the field, or back in at home plate
  const deep = (y) => cam.back + cam.toward * y;
  // A point remembers where it is on the field, so shapes that pass behind the camera can be cut off cleanly.
  const P = (x, y, z = 0) => { const s = cam.focal / Math.max(NEAR, deep(y)); return Object.assign([cam.center_x + cam.toward * (x - cam.across) * s, cam.horizon + s * (cam.height - z)], { at: [x, y, z] }); };
  const cut = (pts) => {
    if (!pts.some((p) => p.at && deep(p.at[1]) < NEAR)) return pts;
    const kept = [];
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length], a = deep(p.at[1]) - NEAR, b = deep(q.at[1]) - NEAR;
      if (a >= 0) kept.push(p);
      if (a >= 0 !== b >= 0) { const t = a / (a - b); kept.push(P(...p.at.map((v, k) => v + (q.at[k] - v) * t))); }
    });
    return kept;
  };
  const rand = seeded(11);
  const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.round(w * DETAIL), height: Math.round(h * DETAIL) });
  const park = canvas(WIDE, TALL);
  const g = park.getContext('2d');
  g.scale(DETAIL, DETAIL); g.translate(-LEFT, -TOP);
  const TURF = '#4B6E4B', SKY = '#A9C7C4';
  const poly = (pts, fill, stroke, w = 4) => { g.beginPath(); cut(pts).forEach((p) => g.lineTo(...p)); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.lineWidth = w; g.lineJoin = 'round'; g.strokeStyle = stroke; g.stroke(); } };
  const dots = (x0, y0, x1, y1, step, size, colour, clip) => {
    g.save(); if (clip) { g.beginPath(); clip(); g.clip(); }
    g.fillStyle = colour;
    for (let r = 0, y = y0; y < y1; y += step * 0.5, r++) for (let x = x0 + (r % 2) * step * 0.5; x < x1; x += step) { const s = size(x, y); if (s > 0.25) { g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); } }
    g.restore();
  };

  // Sky with a printed sunburst and a halftone haze. Scenery is painted for the wide view and slid up or down for the others.
  g.fillStyle = '#C4D9CF'; g.fillRect(LEFT, TOP, WIDE, TALL);
  g.save(); g.translate(0, cam.lift);
  g.save(); g.translate(640, 230); g.fillStyle = '#B6D0C9';
  for (let i = -12; i < 12; i++) { g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(-Math.PI / 2 + i * 0.16) * 1400, Math.sin(-Math.PI / 2 + i * 0.16) * 1400); g.lineTo(Math.cos(-Math.PI / 2 + (i + 0.5) * 0.16) * 1400, Math.sin(-Math.PI / 2 + (i + 0.5) * 0.16) * 1400); g.fill(); }
  g.restore();
  dots(LEFT, TOP - Math.max(0, cam.lift), LEFT + WIDE, 160, 11, (x, y) => 3.4 * Math.max(0, 1 - (y - TOP) / 230), SKY);

  // Cardboard clouds.
  const cloud = (x, y, s) => { const lumps = [[-46, 6, 22], [-22, -10, 28], [10, -16, 32], [40, -4, 24], [62, 8, 16]]; for (const [grow, c, dx] of [[4, INK, 0], [4, INK, 3], [0, PAPER, 0]]) { g.fillStyle = c; for (const [a, b, r] of lumps) { g.beginPath(); g.arc(x + (a + dx) * s, y + (b + dx) * s, r * s + grow, 0, 7); g.fill(); } g.fillRect(x + (-50 + dx) * s - grow, y + (6 + dx) * s, 122 * s + grow * 2, 20 * s + grow); } };
  cloud(120, 22, 0.75); cloud(1130, 8, 0.9); cloud(-130, -30, 0.8); cloud(1420, -52, 0.8); cloud(560, -72, 0.9);

  // Far hills and a small working town.
  poly([[LEFT, 150], [LEFT, 88], [-120, 60], [20, 96], [170, 58], [330, 98], [470, 74], [650, 104], [820, 70], [980, 98], [1130, 54], [1290, 94], [1420, 62], [1520, 90], [1520, 150]], '#7FA08D', INK, 3);
  dots(LEFT, 50, LEFT + WIDE, 150, 9, (x, y) => (y - 50) / 34, '#6C8E7C', () => { [[LEFT, 150], [LEFT, 88], [-120, 60], [20, 96], [170, 58], [330, 98], [470, 74], [650, 104], [820, 70], [980, 98], [1130, 54], [1290, 94], [1420, 62], [1520, 90], [1520, 150]].forEach((p) => g.lineTo(...p)); });
  const block = (x, y, w, h, c) => poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], c, INK, 3);
  block(208, 26, 15, 100, CLAY); block(236, 40, 15, 90, CLAY); block(196, 82, 74, 50, '#8A4B26');
  for (const [x, y] of [[215, 12], [208, -2], [218, -16], [244, 28], [238, 14]]) { g.beginPath(); g.arc(x, y, 9, 0, 7); g.fillStyle = PAPER; g.fill(); g.lineWidth = 3; g.strokeStyle = INK; g.stroke(); }
  for (const x of [1012, 1036, 1060]) line2(g, [[x, 60], [x + (x - 1036) * 0.35, 130]], 3.5, INK);
  poly([[1004, 26], [1068, 26], [1068, 62], [1004, 62]], PAPER, INK, 3.5); poly([[998, 27], [1036, 4], [1074, 27]], STAMP, INK, 3.5);
  g.fillStyle = INK; g.font = '15px Slab'; g.textAlign = 'center'; g.fillText('SCRAP', 1036, 50);

  poly([[LEFT, 148], [LEFT + WIDE, 148], [LEFT + WIDE, 330], [LEFT, 330]], '#3F5F42', INK, 3);
  g.restore();

  // Bleachers curve round behind the wall.
  const wallAt = (a) => { const r = fence.corner + (fence.center - fence.corner) * Math.max(0, Math.cos(2 * a)); return [Math.sin(a) * r, Math.cos(a) * r]; };
  const arc = (from, to, back, z) => { const pts = []; for (let i = 0; i <= 48; i++) { const [x, y] = wallAt(from + (to - from) * i / 48); const k = 1 + back / Math.hypot(x, y); pts.push(P(x * k, y * k, z)); } return pts; };
  const A = Math.PI / 4;
  const side = (s) => [[s * 212, 212], [s * 262, 120], [s * 262, -40]];
  const RAKE = [[2, 13], [14, 21], [26, 29], [38, 37], [50, 45]];
  const home = [[-262, 130], [-150, 10], [-70, -44], [70, -44], [150, 10], [262, 130]]; // the wall behind the plate
  const stand = (back, z) => home.map(([x, y]) => P(x * (1 + back / 190), y - back, z));
  const wing = (s, back, z) => side(s).map(([x, y]) => P(x + s * back, y + back * 0.2, z));
  if (out) {
  for (const s of [-1, 1]) poly([...wing(s, 0, 0), ...wing(s, 55, 52).reverse()], '#8A6B47', INK, 3);
  poly([...arc(-A, A, 0, 0), ...arc(-A, A, 55, 52).reverse()], '#8A6B47', INK, 3);
  for (const [back, z] of RAKE) { const l = arc(-A, A, back, z); g.lineWidth = 3; g.strokeStyle = '#5E4630'; g.beginPath(); l.forEach((p) => g.lineTo(...p)); g.stroke(); for (const s of [-1, 1]) { g.beginPath(); wing(s, back, z).forEach((p) => g.lineTo(...p)); g.stroke(); } }
  const flags = arc(-A, A, 56, 54);
  for (let i = 0; i < flags.length; i += 6) { const [x, y] = flags[i]; line2(g, [[x, y], [x, y - 24]], 2.5, INK); poly([[x, y - 24], [x + 19, y - 18], [x, y - 11]], [STAMP, MUSTARD, PAPER][(i / 6) % 3], INK, 2); }
  } else {
    poly([...stand(0, 0), ...stand(58, 50).reverse()], '#8A6B47', INK, 3);
    for (const [back, z] of RAKE) { g.lineWidth = 3; g.strokeStyle = '#5E4630'; g.beginPath(); cut(stand(back, z)).forEach((p) => g.lineTo(...p)); g.stroke(); }
    const [l] = P(-64, -102), [r] = P(64, -102), roof = P(0, -102, 82)[1], sill = P(0, -102, 50)[1], x0 = Math.min(l, r), wide = Math.abs(r - l);
    block(x0, roof, wide, sill - roof, PAPER); block(x0 - 16, roof - 14, wide + 32, 18, STAMP);
    for (let i = 0; i < 5; i++) block(x0 + 14 + i * (wide - 28) / 5 + 4, roof + 20, (wide - 28) / 5 - 8, (sill - roof) * 0.45, '#2C5E4A');
    g.fillStyle = INK; g.font = '22px Slab'; g.textAlign = 'center'; g.fillText('SCRAP PARK', x0 + wide / 2, sill - 12);
  }

  // The crowd is two loose sheets the game can bob up and down.
  const crowds = [0, 1].map(() => { const c = canvas(WIDE, 240); const k = c.getContext('2d'); k.scale(DETAIL, DETAIL); k.translate(-LEFT, -60 - cam.lift); return [c, k]; });
  const SKINS = ['#D9A074', '#8E5A3A', '#E6B58C', '#6E4329', '#C98B5F'], SHIRTS = [STAMP, MUSTARD, PAPER, '#2C7E8F', '#7a3550', '#28586a', '#D9B48A', '#C4D9CF'];
  let n = 0;
  const fan = ([x, y], s) => {
    if (rand() < 0.2) return;
    const k = crowds[n++ % 2][1];
    x += (rand() - 0.5) * 4 * s;
    const shirt = SHIRTS[Math.floor(rand() * 8)], skin = SKINS[Math.floor(rand() * 5)];
    k.lineWidth = 1.6 * s; k.strokeStyle = INK;
    k.beginPath(); k.roundRect(x - 5 * s, y - 9 * s, 10 * s, 12 * s, 3 * s); k.fillStyle = shirt; k.fill(); k.stroke();
    k.beginPath(); k.arc(x, y - 13 * s, 4.4 * s, 0, 7); k.fillStyle = skin; k.fill(); k.stroke();
    if (rand() < 0.6) { k.beginPath(); k.arc(x, y - 14 * s, 4.6 * s, Math.PI, 0); k.fillStyle = SHIRTS[Math.floor(rand() * 8)]; k.fill(); k.stroke(); }
    if (rand() < 0.07) { k.beginPath(); k.moveTo(x + 5 * s, y - 8 * s); k.lineTo(x + 8 * s, y - 24 * s); k.stroke(); k.beginPath(); k.rect(x + 2 * s, y - 31 * s, 13 * s, 9 * s); k.fillStyle = PAPER; k.fill(); k.stroke(); }
  };
  if (!out) for (const [back, z] of [...RAKE].reverse()) {
    const seats = stand(back, z).map((p) => p.at);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 24; j++) { const [x, y] = [0, 1].map((k) => seats[i][k] + (seats[i + 1][k] - seats[i][k]) * j / 24); if (deep(y) > 40) fan(P(x, y, z), cam.focal / deep(y) / 3.4); }
  }
  if (out) for (const [back, z] of [...RAKE].reverse()) {
    const l = [];
    for (let i = 0; i <= 90; i++) { const [x, y] = wallAt(-A + 2 * A * i / 90); const k = 1 + back / Math.hypot(x, y); l.push([P(x * k, y * k, z), cam.focal / (y * k + cam.back)]); }
    for (const [p, s] of l) fan(p, s / 2.6);
    for (const s of [-1, 1]) for (let i = 1; i < 34; i++) { const t = i / 34, y = 212 - 252 * t, x = s * (212 + 50 * Math.min(1, t * 2.7)); if (y > -20) fan(P(x + s * back, y + back * 0.2, z), cam.focal / (y + cam.back) / 2.6); }
  }

  // Grass, mown in stripes, with print dots getting bigger near the camera.
  const ground = out ? cut([...arc(-A, A, 0, 0), ...side(1).map(([x, y]) => P(x, y)), P(262, -110), P(-262, -110), ...side(-1).reverse().map(([x, y]) => P(x, y))]) : [...stand(0, 0), P(262, 100), P(-262, 100)];
  poly(ground, TURF, INK, 5);
  g.save(); g.beginPath(); ground.forEach((p) => g.lineTo(...p)); g.clip();
  for (let i = -9; i < 9; i++) if (i % 2) poly([P(i * 32, 360), P((i + 1) * 32, 360), P((i + 1) * 32, -100), P(i * 32, -100)], '#547A52');
  for (let y = -80; y < 360; y += 60) poly([P(-300, y), P(300, y), P(300, y + 30), P(-300, y + 30)], 'rgba(27,33,28,.05)');
  dots(LEFT, 180 + Math.min(0, cam.lift), LEFT + WIDE, TOP + TALL, 13, (x, y) => (y - 180) / 330, 'rgba(27,33,28,.10)');
  // Warning track.
  const track = [...arc(-A, A, 0, 0), ...arc(-A, A, -14, 0).reverse()];
  poly(track, '#B98A5C');

  // Infield dirt: a big round patch, then the grass square cut back in.
  const round = (cx, cy, r, from = 0, to = 7) => { const pts = []; for (let i = 0; i <= 60; i++) { const a = from + (to - from) * i / 60; pts.push(P(cx + Math.cos(a) * r, cy + Math.sin(a) * r)); } return pts; };
  const dirt = () => {
    cut([...round(0, 60.5, 95, 0.02, Math.PI - 0.02), ...[[-79, 56], [-12, -4], [12, -4], [79, 56]].map((p) => P(...p))]).forEach((p) => g.lineTo(...p));
  };
  g.beginPath(); dirt(); g.closePath(); g.lineWidth = 7; g.strokeStyle = '#8F4427'; g.stroke(); g.fillStyle = CLAY; g.fill();
  poly(round(0, 0, 14), CLAY, '#8F4427', 5);
  dots(100, 240, 1180, 720, 10, (x, y) => 0.6 + (y - 240) / 240, 'rgba(143,68,39,.35)', () => { dirt(); g.closePath(); });
  poly([P(0, 9), P(56, 63.6), P(0, 119), P(-56, 63.6)], '#5C8458', '#3D5C3E', 4);
  g.save(); g.beginPath(); cut([P(0, 9), P(56, 63.6), P(0, 119), P(-56, 63.6)]).forEach((p) => g.lineTo(...p)); g.clip();
  for (let i = -4; i < 4; i++) if (i % 2) poly([P(i * 14, 130), P((i + 1) * 14, 130), P((i + 1) * 14, 0), P(i * 14, 0)], '#668F60');
  g.restore();
  poly(round(0, 0, 13), CLAY, '#8F4427', 4);
  poly(round(0, 60.5, 9.5), CLAY, '#8F4427', 4);
  poly(round(0, 61.5, 6), shade(CLAY, 0.12));
  poly([P(-1.4, 60.2), P(1.4, 60.2), P(1.4, 61), P(-1.4, 61)], PAPER, INK, 2);
  // Foul lines, batter's boxes, bases and home.
  for (const s of [-1, 1]) {
    const [cx, cy] = wallAt(s * A);
    poly([P(s * 3, 3), P(s * 3.7, 3), P(cx, cy), P(cx - s * 1.2, cy)], PAPER);
    const box = [P(s * 1.8, 3.4), P(s * 6.2, 3.4), P(s * 6.2, -3.6), P(s * 1.8, -3.6)];
    poly(box, null, PAPER, 4);
  }
  for (const b of DATA.field.bases.slice(1, 4)) { const [x, y] = b; const pad = [P(x, y - 3.6), P(x + 2.6, y), P(x, y + 3.6), P(x - 2.6, y)]; poly(pad.map(([a, c]) => [a, c + 4]), INK, INK, 3); poly(pad, PAPER, INK, 2.5); }
  poly([P(-1.3, 1.5), P(1.3, 1.5), P(1.3, 0), P(0, -1.5), P(-1.3, 0)], PAPER, INK, 2.5);
  g.restore();

  // The outfield wall and its hand-painted ads.
  const H = fence.height;
  const COLOURS = ['#4B6E4B', STAMP, '#2C5E4A', MUSTARD, '#4B6E4B', CLAY, '#2C5E4A', STAMP, '#4B6E4B'];
  const ADS = ["LOU'S MUFFLERS", 'HOT PIE 25¢', 'BAIT & TAXES', 'HIT ME WIN SOUP', "DOT'S DINER", 'GRAVEL: ASK DALE', 'FREE ADVICE', 'USED TEETH', 'BOILER BAY ICE'];
  const wallText = (from, to, text, colour) => {
    const m = (from + to) / 2, [x, y] = wallAt(m), a = P(x, y, 0), b = P(x, y, H), l = P(...wallAt(from), 0), r = P(...wallAt(to), 0);
    g.save(); g.translate(...P(x, y, H * 0.29)); g.transform(1, (r[1] - l[1]) / (r[0] - l[0]), 0, 1, 0, 0);
    let size = (a[1] - b[1]) * 0.66; g.font = `${size}px Slab`;
    const room = (r[0] - l[0]) * 0.86; const w = g.measureText(text).width; if (w > room) g.scale(room / w, 1);
    g.fillStyle = colour; g.textAlign = 'center'; g.fillText(text, 0, 0); g.restore();
  };
  if (out) for (let i = 0; i < 9; i++) {
    const from = -A + 2 * A * i / 9, to = -A + 2 * A * (i + 1) / 9, pts = [];
    for (let k = 0; k <= 6; k++) pts.push(P(...wallAt(from + (to - from) * k / 6), 0));
    for (let k = 6; k >= 0; k--) pts.push(P(...wallAt(from + (to - from) * k / 6), H));
    poly(pts, COLOURS[i], INK, 3.5);
    wallText(from, to, ADS[i], COLOURS[i] === MUSTARD ? INK : PAPER);
  }
  if (!out) { // the padded wall and the net that keeps fouls out of the soup
    const low = home.map(([x, y]) => P(x, y)), top = home.map(([x, y]) => P(x, y, H * 0.62)), net = home.map(([x, y]) => P(x, y, 44));
    for (let i = 0; i < 5; i++) poly([low[i], low[i + 1], top[i + 1], top[i]], i % 2 ? '#3F5F42' : '#4B6E4B', INK, 3.5);
    g.save(); g.globalAlpha = 0.3;
    for (let i = 1; i < 4; i++) for (let j = 0; j <= 12; j++) { const mix = (a, b) => a.map((v, k) => v + (b[k] - v) * j / 12); line2(g, [mix(top[i], top[i + 1]), mix(net[i], net[i + 1])], 1.5, INK); }
    for (let z = H; z < 44; z += 6) line2(g, home.slice(1, 5).map(([x, y]) => P(x, y, z)), 1.5, INK);
    g.restore();
    for (const i of [1, 2, 3, 4]) { line2(g, [low[i], net[i]], 8, INK); line2(g, [low[i], net[i]], 3.5, MUSTARD); }
    g.fillStyle = PAPER; g.textAlign = 'center'; g.font = '28px Slab';
    for (const [ft, ad] of [[-46, 'BAIT & TAXES'], [46, "LOU'S MUFFLERS"]]) { const [x, y] = P(ft, -44, H * 0.16); g.fillText(ad, x, y); }
  }
  if (out) for (const s of [-1, 1]) {
    const w = side(s);
    for (let i = 0; i < 2; i++) for (let k = 0; k < 4; k++) { const at = (t) => [w[i][0] + (w[i + 1][0] - w[i][0]) * t, w[i][1] + (w[i + 1][1] - w[i][1]) * t]; const a = at(k / 4), b = at((k + 1) / 4); poly([P(...a, 0), P(...b, 0), P(...b, H * 0.62), P(...a, H * 0.62)], (k + i) % 2 ? '#3F5F42' : '#4B6E4B', INK, 3.5); }
    const [x, y] = wallAt(s * A);
    line2(g, [P(x, y, 0), P(x, y, 46)], 9, INK); line2(g, [P(x, y, 0), P(x, y, 46)], 4.5, MUSTARD);
  }
  // Light towers.
  g.save(); g.translate(0, cam.lift);
  if (out) for (const x of [-60, 372, 908, 1340]) { line2(g, [[x, 160], [x, -38]], 8, INK); line2(g, [[x, 160], [x, -38]], 3, '#8A6B47'); block(x - 34, -70, 68, 36, PAPER); for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(x - 22 + (i % 3) * 22, -60 + Math.floor(i / 3) * 16, 5.5, 0, 7); g.fillStyle = MUSTARD; g.fill(); g.lineWidth = 2.5; g.strokeStyle = INK; g.stroke(); } }
  g.restore();

  // Paper grain over everything.
  const img = g.getImageData(0, 0, park.width, park.height);
  for (let i = 0; i < img.data.length; i += 4) { const v = (rand() - 0.5) * 12; img.data[i] += v; img.data[i + 1] += v; img.data[i + 2] += v; }
  g.putImageData(img, 0, 0);
  console.log(`${name} ${park.width}x${park.height}`);
  const webp = (c) => c.toDataURL('image/webp', 0.88);
  return { [`park/${name}.webp`]: webp(park), [`park/${name}_a.webp`]: webp(crowds[0][0]), [`park/${name}_b.webp`]: webp(crowds[1][0]) };
}
