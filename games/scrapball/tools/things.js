// Everything small that is not a person: buttons, icons, rings, dust, crests, app icons.
const SCALE = 2.5; // atlas pixels per unit for people

function makeAtlas() {
  const W = 2560, PAD = 6;
  const items = [];
  const add = (name, w, h, draw, extra = {}) => items.push({ name, w, h, draw, extra });

  // Shirts and caps are printed in pure magenta. The game's jersey shader swaps it for the club's colour,
  // so one set of people dresses every club.
  const KEY = '#ff00ff';
  {
    for (const pose of Object.keys(POSES)) {
      const wide = pose === 'swing' ? 440 : pose === 'follow' ? 400 : pose === 'stance' ? 300 : 260;
      const tall = pose === 'cheer' || pose === 'catch' || pose === 'stance' || pose === 'follow' ? 320 : 250;
      add(`people/${pose}`, wide, tall, (g) => {
        g.translate(wide / 2, tall - 16);
        g.scale(SCALE, SCALE);
        drawPose(g, pose, KEY);
      }, { head: POSES[pose].head.map((v) => v * SCALE), view: POSES[pose].view });
    }
    for (const view of ['front', 'side', 'back']) FACES.forEach((_, i) => add(`people/head${i}/${view}`, 116, 116, (g) => {
      g.translate(58 - (view === 'side' ? 6 : 0), 64);
      g.scale(SCALE, SCALE);
      drawHead(g, i, KEY, view);
    }, { dx: view === 'side' ? 6 : 0 }));
    for (const what of ['shades', 'eyeblack', 'chain']) for (const view of ['front', 'side']) add(`wear/${what}/${view}`, 116, 116, (g) => {
      g.translate(58 - (view === 'side' ? 6 : 0), what === 'chain' ? 40 : 64);
      g.scale(SCALE, SCALE);
      wear(g, what, view);
    }, { dx: view === 'side' ? 6 : 0, dy: what === 'chain' ? 24 : 0 });
  }
  for (const [id, club] of Object.entries(DATA.clubs)) add(`${id}/crest`, 260, 260, (g) => crest(g, id, club.color));

  // Printed-paper panels. Each is stretched from its middle, so the edges stay sharp.
  const rand = seeded(7);
  const wobble = (g, x, y, w, h, r) => {
    const j = () => (rand() - 0.5) * 1.6;
    g.beginPath();
    g.moveTo(x + r + j(), y + j());
    g.lineTo(x + w - r + j(), y + j()); g.quadraticCurveTo(x + w, y, x + w + j(), y + r);
    g.lineTo(x + w + j(), y + h - r + j()); g.quadraticCurveTo(x + w, y + h, x + w - r + j(), y + h + j());
    g.lineTo(x + r + j(), y + h + j()); g.quadraticCurveTo(x, y + h, x + j(), y + h - r);
    g.lineTo(x + j(), y + r + j()); g.quadraticCurveTo(x, y, x + r, y + j());
    g.closePath();
  };
  const panel = (name, fill, { size = 96, drop = 7, border = 5, down = 0, r = 9 } = {}) => add(name, size, size, (g) => {
    const m = 4, w = size - m * 2 - drop, h = size - m * 2 - drop;
    if (drop > down) { wobble(g, m + drop, m + drop, w, h, r); g.fillStyle = INK; g.fill(); }
    wobble(g, m + down, m + down, w, h, r);
    g.fillStyle = fill; g.fill();
    g.lineWidth = border; g.strokeStyle = INK; g.stroke();
  });
  panel('ui/paper', PAPER); panel('ui/paper_down', shade(PAPER, -0.08), { down: 5 });
  panel('ui/mustard', MUSTARD); panel('ui/mustard_down', shade(MUSTARD, -0.1), { down: 5 });
  panel('ui/stamp', STAMP); panel('ui/stamp_down', shade(STAMP, -0.15), { down: 5 });
  panel('ui/off', '#C9BD9F', { drop: 0, border: 4 });
  panel('ui/card', PAPER, { size: 160, drop: 12, border: 6, r: 12 });
  panel('ui/tag', PAPER, { size: 64, drop: 4, border: 3.5, r: 5 });
  panel('ui/tag_on', MUSTARD, { size: 64, drop: 5, border: 5, r: 5 });
  panel('ui/chip', INK, { size: 48, drop: 0, border: 0, r: 8 });
  panel('ui/slot', '#DCCDA6', { size: 48, drop: 0, border: 3.5, r: 5 });
  add('ui/dot', 40, 40, (g) => ring(g, 20, 20, 15, 4, PAPER));
  add('ui/dot_on', 40, 40, (g) => { ring(g, 20, 20, 15, 4, INK); g.strokeStyle = PAPER; g.lineWidth = 3; g.beginPath(); g.moveTo(14, 26); g.lineTo(26, 14); g.stroke(); });
  add('ui/pip', 72, 72, (g) => ring(g, 36, 36, 28, 6, '#DCCDA6'));
  add('ui/pip_you', 72, 72, (g) => { ring(g, 36, 36, 28, 6, MUSTARD); tick(g, 36, 37, 15, INK, 8); });
  add('ui/pip_them', 72, 72, (g) => { ring(g, 36, 36, 28, 6, '#2C7E8F'); tick(g, 36, 37, 15, PAPER, 8); });
  add('ui/pip_miss', 72, 72, (g) => { ring(g, 36, 36, 28, 6, '#A99C7C'); cross(g, 36, 36, 12, INK, 8); });
  add('ui/base', 44, 44, (g) => diamond(g, 22, 22, 15, PAPER, 4));
  add('ui/base_on', 44, 44, (g) => { diamond(g, 22, 22, 17, MUSTARD, 4.5); g.fillStyle = INK; g.beginPath(); g.arc(22, 17.5, 4, 0, 7); g.fill(); g.beginPath(); g.moveTo(15.5, 30); g.quadraticCurveTo(22, 17, 28.5, 30); g.fill(); });
  add('ui/hatch', 64, 40, (g) => { g.fillStyle = STAMP; g.fillRect(0, 0, 64, 40); g.strokeStyle = shade(STAMP, -0.3); g.lineWidth = 7; for (let x = -48; x < 96; x += 21.33) { g.beginPath(); g.moveTo(x, 42); g.lineTo(x + 44, -2); g.stroke(); } });
  add('ui/check', 56, 56, (g) => tick(g, 28, 30, 16, INK, 9));
  add('ui/chevron', 48, 36, (g) => { g.beginPath(); g.moveTo(4, 5); g.lineTo(44, 5); g.lineTo(24, 32); g.closePath(); g.fillStyle = MUSTARD; g.fill(); g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = INK; g.stroke(); });
  add('ui/arrow', 40, 36, (g) => { g.beginPath(); g.moveTo(4, 32); g.lineTo(36, 32); g.lineTo(20, 4); g.closePath(); g.fillStyle = INK; g.fill(); });

  // Pitch, sign and trick pictures.
  const icon = (name, draw) => add(`icon/${name}`, 128, 128, (g) => { g.lineCap = g.lineJoin = 'round'; draw(g); });
  const flight = (pts) => (g) => { g.lineWidth = 9; g.strokeStyle = INK; g.setLineDash([2, 17]); g.beginPath(); g.moveTo(...pts[0]); g.bezierCurveTo(...pts[1], ...pts[2], ...pts[3]); g.stroke(); g.setLineDash([]); stitched(g, ...pts[3], 21); };
  icon('heat', flight([[14, 34], [40, 46], [60, 56], [98, 76]]));
  icon('hook', flight([[16, 40], [50, 4], [104, 22], [92, 96]]));
  icon('change', flight([[14, 30], [60, 30], [84, 46], [94, 94]]));
  icon('jar', (g) => { shape(g, (c) => c.roundRect(34, 40, 60, 74, 12), '#A9C7C4', 4); shape(g, (c) => c.roundRect(38, 66, 52, 44, 8), MUSTARD, 0); shape(g, (c) => c.roundRect(30, 20, 68, 22, 5), PAPER, 4); line2(g, [[46, 82], [58, 90], [70, 80], [82, 90]], 5, INK); });
  icon('elbow', (g) => { line2(g, [[22, 30], [84, 58], [44, 108]], 34, INK); line2(g, [[22, 30], [84, 58], [44, 108]], 24, PAPER); shape(g, (c) => c.ellipse(86, 58, 22, 26, 0.3, 0, 7), MUSTARD, 4); });
  icon('spike', (g) => { shape(g, (c) => { c.moveTo(16, 60); c.quadraticCurveTo(40, 40, 58, 28); c.quadraticCurveTo(76, 58, 114, 70); c.quadraticCurveTo(120, 86, 104, 86); c.lineTo(20, 86); c.closePath(); }, PAPER, 4); for (const x of [32, 56, 84]) shape(g, (c) => { c.moveTo(x - 8, 90); c.lineTo(x + 8, 90); c.lineTo(x, 110); c.closePath(); }, INK, 1); line2(g, [[60, 50], [72, 42]], 5, INK); line2(g, [[70, 60], [82, 52]], 5, INK); });
  // Catcher's signs: one finger, two fingers, fist, open hand. Four different outlines.
  // Fingers point down, the way a catcher really flashes them.
  const fingers = (list, thumb) => (g) => {
    g.translate(128, 128); g.rotate(Math.PI);
    const draw = (grow, colour) => { for (const [x, len, tilt] of list) line2(g, [[x, 78], [x + tilt, 78 - len]], 17 + grow, colour); if (thumb) line2(g, [[40, 92], [14, 70]], 17 + grow, colour); g.beginPath(); g.roundRect(32 - grow / 2, 66 - grow / 2, 64 + grow, 50 + grow, 16); g.fillStyle = colour; g.fill(); };
    draw(10, INK); draw(0, '#D9A074');
  };
  icon('sign0', fingers([[44, 58, -4]]));
  icon('sign1', fingers([[52, 58, -9], [76, 58, 9]]));
  icon('sign2', (g) => { fingers([])(g); for (const x of [48, 64, 80]) line2(g, [[x, 68], [x, 84]], 4, INK); });
  icon('sign3', fingers([[42, 48, -9], [57, 60, -3], [72, 60, 3], [87, 48, 9]], true));
  icon('phones', (g) => { for (const [x, a] of [[34, -0.2], [94, 0.2]]) { g.save(); g.translate(x, 70); g.rotate(a); shape(g, (c) => c.roundRect(-20, -36, 40, 72, 8), PAPER, 5); shape(g, (c) => c.rect(-13, -26, 26, 48), '#4B6E4B', 0); g.restore(); } for (const r of [12, 24]) { g.beginPath(); g.arc(64, 34, r, Math.PI * 1.2, Math.PI * 1.8); g.lineWidth = 7; g.strokeStyle = MUSTARD; g.stroke(); } });
  icon('turn', (g) => { g.save(); g.translate(64, 66); g.rotate(-0.5); shape(g, (c) => c.roundRect(-22, -40, 44, 80, 8), PAPER, 5); g.restore(); g.beginPath(); g.arc(64, 66, 56, -1.1, 0.4); g.lineWidth = 8; g.strokeStyle = MUSTARD; g.stroke(); });

  // On the field.
  add('fx/ball', 64, 64, (g) => stitched(g, 32, 32, 26));
  add('fx/bigcap', 230, 150, (g) => {
    shape(g, (c) => { c.moveTo(24, 118); c.quadraticCurveTo(16, 18, 104, 16); c.quadraticCurveTo(182, 20, 178, 112); c.closePath(); }, STAMP, 6);
    shape(g, (c) => { c.moveTo(120, 108); c.quadraticCurveTo(190, 92, 220, 122); c.quadraticCurveTo(200, 138, 112, 126); c.closePath(); }, shade(STAMP, -0.3), 6);
    line2(g, [[104, 20], [116, 108]], 4, INK); line2(g, [[60, 34], [52, 114]], 4, INK);
    shape(g, (c) => c.arc(104, 16, 8, 0, 7), PAPER, 4);
  });
  add('fx/mitt', 260, 220, (g) => { g.translate(130, 118); shape(g, (c) => { c.moveTo(-92, 100); c.quadraticCurveTo(-112, -30, -58, -76); c.quadraticCurveTo(0, -112, 58, -76); c.quadraticCurveTo(112, -30, 92, 100); c.closePath(); }, LEATHER, 5); shape(g, (c) => c.ellipse(0, 6, 56, 52, 0, 0, 7), shade(LEATHER, -0.35), 3); for (let i = -2; i <= 2; i++) line2(g, [[i * 26, -86 + Math.abs(i) * 9], [i * 23, -52 + Math.abs(i) * 8]], 5, shade(LEATHER, -0.4)); });
  add('fx/shadow', 128, 48, (g) => { const r = g.createRadialGradient(64, 64, 8, 64, 64, 62); r.addColorStop(0, 'rgba(27,33,28,.55)'); r.addColorStop(0.7, 'rgba(27,33,28,.42)'); r.addColorStop(1, 'rgba(27,33,28,0)'); g.scale(1, 0.375); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  add('fx/ring', 256, 256, (g) => { circle(g, 128, 128, 116, 16, INK); circle(g, 128, 128, 116, 8, PAPER); });
  add('fx/band', 256, 256, (g) => { circle(g, 128, 128, 100, 40, INK); circle(g, 128, 128, 100, 31, '#2C7E8F'); circle(g, 128, 128, 100, 13, '#8FC6CC'); });
  add('fx/target', 96, 96, (g) => { circle(g, 48, 48, 30, 13, INK); circle(g, 48, 48, 30, 6, MUSTARD); g.fillStyle = INK; g.beginPath(); g.arc(48, 48, 9, 0, 7); g.fill(); g.fillStyle = MUSTARD; g.beginPath(); g.arc(48, 48, 5, 0, 7); g.fill(); });
  add('fx/reticle', 160, 160, (g) => { for (const [w, c] of [[14, INK], [7, MUSTARD]]) { g.lineWidth = w; g.strokeStyle = c; g.lineCap = 'butt'; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(80, 80, 60, i * Math.PI / 2 + 0.35 - (w > 8 ? 0.05 : 0), (i + 1) * Math.PI / 2 - 0.35 + (w > 8 ? 0.05 : 0)); g.stroke(); } } g.fillStyle = INK; g.beginPath(); g.arc(80, 80, 8, 0, 7); g.fill(); g.fillStyle = MUSTARD; g.beginPath(); g.arc(80, 80, 4.5, 0, 7); g.fill(); });
  add('fx/feet', 200, 80, (g) => { g.scale(1, 0.4); for (const [w, c] of [[22, INK], [12, MUSTARD]]) { circle(g, 100, 100, 78, w, c); } for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; line2(g, [[100 + Math.cos(a) * 80, 100 + Math.sin(a) * 80], [100 + Math.cos(a) * 94, 100 + Math.sin(a) * 94]], 12, MUSTARD); } });
  add('fx/dust', 96, 96, (g) => { const r = seeded(3); for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#D9B48A' : '#C99B6E'; g.beginPath(); g.arc(48 + (r() - 0.5) * 48, 48 + (r() - 0.5) * 44, 10 + r() * 13, 0, 7); g.fill(); } });
  add('fx/burst', 220, 220, (g) => { g.translate(110, 110); const spikes = (r1, r2, c) => { g.beginPath(); for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, r = i % 2 ? r2 : r1 * (i % 4 ? 0.8 : 1); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fillStyle = c; g.fill(); }; spikes(108, 54, INK); spikes(98, 48, MUSTARD); spikes(66, 32, PAPER); });
  add('fx/cap', 72, 56, (g) => { shape(g, (c) => { c.moveTo(8, 38); c.quadraticCurveTo(10, 8, 32, 8); c.quadraticCurveTo(52, 8, 52, 38); c.closePath(); }, PAPER, 3); shape(g, (c) => { c.moveTo(44, 34); c.quadraticCurveTo(64, 34, 68, 42); c.lineTo(40, 42); c.closePath(); }, CLAY, 3); });
  add('fx/pixel', 8, 8, (g) => { g.fillStyle = '#fff'; g.fillRect(-4, -4, 16, 16); });

  // Shelf packing: tallest first, left to right.
  items.sort((a, b) => b.h - a.h);
  let x = PAD, y = PAD, row = 0;
  for (const it of items) {
    if (x + it.w + PAD > W) { x = PAD; y += row + PAD; row = 0; }
    Object.assign(it, { x, y });
    x += it.w + PAD;
    row = Math.max(row, it.h);
  }
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: Math.ceil((y + row + PAD) / 4) * 4 });
  const g = canvas.getContext('2d');
  const frames = {};
  for (const it of items) {
    g.save();
    g.translate(it.x, it.y);
    g.beginPath(); g.rect(0, 0, it.w, it.h); g.clip();
    it.draw(g);
    g.restore();
    frames[it.name] = { r: [it.x, it.y, it.w, it.h], ...it.extra };
  }
  console.log(`atlas ${canvas.width}x${canvas.height}, ${items.length} pictures`);
  return { image: canvas.toDataURL('image/png'), frames };
}

function ring(g, x, y, r, w, fill) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = fill; g.fill(); g.lineWidth = w; g.strokeStyle = INK; g.stroke(); }
function circle(g, x, y, r, w, colour) { g.beginPath(); g.arc(x, y, r, 0, 7); g.lineWidth = w; g.strokeStyle = colour; g.stroke(); }
function line2(g, pts, w, colour) { g.beginPath(); g.moveTo(...pts[0]); for (const p of pts.slice(1)) g.lineTo(...p); g.lineCap = g.lineJoin = 'round'; g.lineWidth = w; g.strokeStyle = colour; g.stroke(); }
function tick(g, x, y, s, colour, w) { line2(g, [[x - s, y], [x - s * 0.25, y + s * 0.7], [x + s, y - s * 0.8]], w, colour); }
function cross(g, x, y, s, colour, w) { line2(g, [[x - s, y - s], [x + s, y + s]], w, colour); line2(g, [[x + s, y - s], [x - s, y + s]], w, colour); }
function diamond(g, x, y, r, fill, w) { g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); g.fillStyle = fill; g.fill(); g.lineJoin = 'round'; g.lineWidth = w; g.strokeStyle = INK; g.stroke(); }
function stitched(g, x, y, r) {
  shape(g, (c) => c.arc(x, y, r, 0, 7), '#FFF6DF', r * 0.12);
  g.save(); g.beginPath(); g.arc(x, y, r * 0.94, 0, 7); g.clip();
  for (const s of [-1, 1]) { g.beginPath(); g.arc(x + s * r * 1.35, y, r * 0.95, 0, 7); g.lineWidth = r * 0.12; g.strokeStyle = STAMP; g.stroke(); }
  g.restore();
}

// Club badges, one drawing each.
function crest(g, id, club) {
  g.translate(130, 130);
  shape(g, (c) => c.arc(0, 0, 116, 0, 7), club, 6);
  circle(g, 0, 0, 100, 5, PAPER);
  if (id === 'grifters') {
    for (const s of [-1, 1]) shape(g, (c) => c.ellipse(s * 46, -26, 20, 26, s * 0.5, 0, 7), '#8D8574', 5);
    shape(g, (c) => { c.moveTo(-62, 2); c.quadraticCurveTo(-54, -42, 0, -42); c.quadraticCurveTo(54, -42, 62, 2); c.quadraticCurveTo(40, 44, 0, 58); c.quadraticCurveTo(-40, 44, -62, 2); }, '#A99C7C', 5);
    for (const s of [-1, 1]) { shape(g, (c) => { c.moveTo(s * 6, -4); c.quadraticCurveTo(s * 34, -26, s * 58, 4); c.quadraticCurveTo(s * 36, 26, s * 12, 16); c.closePath(); }, INK, 0); shape(g, (c) => c.arc(s * 29, 3, 7, 0, 7), PAPER, 0); shape(g, (c) => c.arc(s * 27, 4, 3.4, 0, 7), INK, 0); }
    shape(g, (c) => c.ellipse(0, 34, 22, 17, 0, 0, 7), PAPER, 0);
    shape(g, (c) => c.ellipse(0, 26, 10, 7, 0, 0, 7), INK, 0);
    line2(g, [[0, 32], [0, 40], [12, 43]], 4, INK);
    shape(g, (c) => { c.moveTo(-50, -34); c.quadraticCurveTo(-44, -78, 0, -78); c.quadraticCurveTo(44, -78, 50, -34); c.quadraticCurveTo(0, -52, -50, -34); }, MUSTARD, 5);
    shape(g, (c) => { c.moveTo(-54, -34); c.quadraticCurveTo(0, -60, 72, -28); c.quadraticCurveTo(20, -30, -54, -34); }, shade(MUSTARD, -0.25), 5);
  } else if (CRESTS[id]) {
    CRESTS[id](g);
  } else {
    for (const [x, y, r] of [[-56, -44, 17], [-34, -62, 21], [0, -72, 18], [40, -58, 20], [60, -34, 13]]) shape(g, (c) => c.arc(x, y, r, 0, 7), PAPER, 5);
    for (const [x, y, r] of [[-50, -40, 14], [-32, -58, 18], [0, -66, 16], [38, -54, 17]]) shape(g, (c) => c.arc(x, y, r, 0, 7), PAPER, 0);
    shape(g, (c) => c.roundRect(-34, 34, 68, 40, 6), MUSTARD, 5);
    for (const x of [-20, 0, 20]) shape(g, (c) => c.arc(x, 54, 4.5, 0, 7), INK, 0);
    shape(g, (c) => c.roundRect(-50, -30, 100, 66, 22), '#C98B5F', 5);
    for (let i = 0; i < 4; i++) shape(g, (c) => c.roundRect(-52 + i * 26, -40, 26, 42, 12), '#D9A074', 5);
    shape(g, (c) => c.roundRect(-54, 2, 62, 25, 12), '#D9A074', 5);
  }
}

const eyes = (g, x, y, r = 8, gap = 2) => { for (const s of [-1, 1]) { shape(g, (c) => c.arc(s * x, y, r, 0, 7), PAPER, 3); shape(g, (c) => c.arc(s * (x - gap), y + 1, r * 0.45, 0, 7), INK, 0); } };
const CRESTS = {
  canaries(g) { // a canary with a miner's lamp
    shape(g, (c) => { c.moveTo(-70, 66); c.quadraticCurveTo(-76, -10, -34, -34); c.quadraticCurveTo(10, -56, 40, -18); c.quadraticCurveTo(58, 30, 14, 66); c.quadraticCurveTo(-24, 84, -70, 66); }, '#F3CF5B', 5);
    shape(g, (c) => { c.moveTo(-62, 28); c.quadraticCurveTo(-30, 4, -4, 30); c.quadraticCurveTo(-20, 62, -62, 60); c.closePath(); }, MUSTARD, 4);
    shape(g, (c) => { c.moveTo(38, -14); c.lineTo(76, -2); c.lineTo(38, 14); c.closePath(); }, CLAY, 4);
    shape(g, (c) => c.arc(16, -8, 7, 0, 7), INK, 0); shape(g, (c) => c.arc(18, -10, 2.4, 0, 7), PAPER, 0);
    shape(g, (c) => { c.moveTo(-34, -30); c.quadraticCurveTo(-26, -70, 8, -66); c.quadraticCurveTo(38, -58, 40, -24); c.quadraticCurveTo(4, -44, -34, -30); }, '#8D8574', 5);
    shape(g, (c) => c.arc(28, -48, 12, 0, 7), PAPER, 4); for (const a of [-0.9, -0.4, 0.1]) line2(g, [[28 + Math.cos(a) * 20, -48 + Math.sin(a) * 20], [28 + Math.cos(a) * 36, -48 + Math.sin(a) * 36]], 5, PAPER);
  },
  moles(g) { // a mole coming up with a shovel
    line2(g, [[52, -74], [28, 58]], 17, INK); line2(g, [[52, -74], [28, 58]], 9, WOOD);
    shape(g, (c) => { c.moveTo(36, -86); c.lineTo(72, -80); c.lineTo(66, -46); c.quadraticCurveTo(48, -30, 34, -52); c.closePath(); }, '#A9C7C4', 5);
    shape(g, (c) => { c.moveTo(-58, 58); c.quadraticCurveTo(-64, -34, -10, -44); c.quadraticCurveTo(42, -36, 38, 58); c.closePath(); }, '#4A3A34', 5);
    shape(g, (c) => c.ellipse(-10, 8, 25, 19, 0, 0, 7), '#D9B48A', 4); shape(g, (c) => c.ellipse(-10, -2, 12, 8, 0, 0, 7), '#E59A8C', 3);
    for (const x of [-32, 12]) shape(g, (c) => c.arc(x, -14, 4.5, 0, 7), PAPER, 0);
    shape(g, (c) => c.rect(-17, 18, 14, 13), PAPER, 2.5);
    for (const x of [-52, 26]) for (let i = 0; i < 3; i++) shape(g, (c) => c.ellipse(x + i * 9, 48, 6, 13, 0, 0, 7), '#E59A8C', 3);
    shape(g, (c) => { c.moveTo(-84, 72); c.quadraticCurveTo(-60, 42, -30, 58); c.quadraticCurveTo(0, 46, 34, 58); c.quadraticCurveTo(66, 44, 84, 72); c.quadraticCurveTo(0, 104, -84, 72); }, CLAY, 5);
  },
  snappers(g) { // a snapping turtle head on
    shape(g, (c) => c.ellipse(0, -14, 76, 60, 0, 0, 7), '#8A6B47', 5);
    for (const [x, y] of [[0, -42], [-38, -28], [38, -28]]) shape(g, (c) => { for (let i = 0; i < 6; i++) c.lineTo(x + Math.cos(i * 1.047) * 18, y + Math.sin(i * 1.047) * 16); c.closePath(); }, WOOD, 3);
    shape(g, (c) => { c.moveTo(-46, 8); c.quadraticCurveTo(-40, -22, 0, -22); c.quadraticCurveTo(40, -22, 46, 8); c.lineTo(34, 56); c.quadraticCurveTo(0, 82, -34, 56); c.closePath(); }, '#7FA95C', 5);
    shape(g, (c) => { c.moveTo(-34, 26); c.lineTo(0, 14); c.lineTo(34, 26); c.quadraticCurveTo(28, 58, 0, 62); c.quadraticCurveTo(-28, 58, -34, 26); }, INK, 0);
    for (const s of [-1, 0, 1]) shape(g, (c) => { c.moveTo(s * 18 - 7, 22); c.lineTo(s * 18 + 7, 22); c.lineTo(s * 18, 37); c.closePath(); }, PAPER, 0);
    eyes(g, 24, 0, 9); line2(g, [[-38, -15], [-15, -6]], 7, INK); line2(g, [[38, -15], [15, -6]], 7, INK);
  },
  barnacles(g) { // an anchor and a very old rope
    for (const [w, c] of [[31, INK], [19, '#A9C7C4']]) { line2(g, [[0, -52], [0, 66]], w, c); line2(g, [[-32, -28], [32, -28]], w, c); g.beginPath(); g.arc(0, 14, 54, 0.25, Math.PI - 0.25); g.lineWidth = w; g.strokeStyle = c; g.stroke(); circle(g, 0, -66, 15, w * 0.62, c); }
    for (const [w, c] of [[17, INK], [9, WOOD]]) { g.beginPath(); g.moveTo(-58, -48); g.bezierCurveTo(60, -30, -60, 20, 52, 38); g.lineWidth = w; g.strokeStyle = c; g.stroke(); }
    for (const [x, y, r] of [[-20, 54, 11], [18, 62, 9], [6, -6, 8]]) { shape(g, (c) => c.arc(x, y, r, 0, 7), PAPER, 3); shape(g, (c) => c.arc(x, y, r * 0.4, 0, 7), INK, 0); }
  },
  roosters(g) { // mid-crow
    for (const [x, y] of [[-26, -62], [-4, -72], [18, -62]]) shape(g, (c) => c.arc(x, y, 17, 0, 7), STAMP, 5);
    shape(g, (c) => { c.moveTo(-60, 74); c.quadraticCurveTo(-52, -52, -4, -54); c.quadraticCurveTo(44, -48, 38, 8); c.quadraticCurveTo(38, 52, 20, 80); c.closePath(); }, PAPER, 5);
    shape(g, (c) => { c.moveTo(34, -26); c.lineTo(80, -40); c.lineTo(46, -8); c.lineTo(76, 12); c.lineTo(34, 8); c.closePath(); }, MUSTARD, 5);
    shape(g, (c) => c.ellipse(28, 34, 13, 21, 0.2, 0, 7), STAMP, 4);
    shape(g, (c) => c.arc(8, -22, 8, 0, 7), INK, 0); line2(g, [[-6, -40], [20, -32]], 6, INK);
    for (const y of [36, 54]) line2(g, [[-42, y], [-30, y + 10], [-16, y], [-2, y + 10]], 5, '#D9B48A');
  },
  magpies(g) { // a magpie making off with a spoon
    shape(g, (c) => { c.moveTo(-86, 50); c.lineTo(-30, 14); c.lineTo(-20, 40); c.closePath(); }, '#2C7E8F', 5);
    shape(g, (c) => { c.moveTo(-46, 52); c.quadraticCurveTo(-46, -40, 6, -50); c.quadraticCurveTo(44, -46, 40, -8); c.quadraticCurveTo(38, 56, -10, 68); c.closePath(); }, INK, 3);
    shape(g, (c) => c.ellipse(12, 32, 23, 28, 0.2, 0, 7), PAPER, 0);
    shape(g, (c) => { c.moveTo(-40, 40); c.quadraticCurveTo(-30, 0, 0, 10); c.quadraticCurveTo(-6, 44, -40, 40); }, '#2C7E8F', 3);
    shape(g, (c) => { c.moveTo(36, -34); c.lineTo(78, -22); c.lineTo(38, -12); c.closePath(); }, '#8D8574', 4);
    shape(g, (c) => c.arc(18, -26, 7, 0, 7), PAPER, 0); shape(g, (c) => c.arc(20, -26, 3.2, 0, 7), INK, 0);
    line2(g, [[66, -24], [64, 40]], 13, INK); line2(g, [[66, -24], [64, 40]], 6, MUSTARD); shape(g, (c) => c.ellipse(63, 52, 14, 19, 0, 0, 7), MUSTARD, 4);
  },
};

// Home-screen icons: a stitched ball with a black eye.
function makeIcons() {
  const out = {};
  const draw = (size, room) => {
    const c = Object.assign(document.createElement('canvas'), { width: size, height: size });
    const g = c.getContext('2d');
    g.scale(size / 512, size / 512);
    g.fillStyle = CLAY; g.fillRect(0, 0, 512, 512);
    g.fillStyle = shade(CLAY, -0.13);
    for (let y = 0; y < 34; y++) for (let x = 0; x < 34; x++) { g.beginPath(); g.arc(x * 16 + (y % 2) * 8, y * 16, 1 + 5 * (y / 34), 0, 7); g.fill(); }
    g.translate(256, 256); g.scale(room, room);
    g.save(); g.translate(14, 14); g.beginPath(); g.arc(0, 0, 190, 0, 7); g.fillStyle = INK; g.fill(); g.restore();
    stitched(g, 0, 0, 182);
    shape(g, (k) => k.ellipse(66, -34, 52, 47, -0.2, 0, 7), '#6B4A63', 0);
    for (const s of [-1, 1]) { shape(g, (k) => k.ellipse(s * 62, -34, 27, 33, 0, 0, 7), PAPER, 6); shape(g, (k) => k.arc(s * 62 + 6, -28, 12, 0, 7), INK, 0); }
    line2(g, [[-104, -96], [-34, -70]], 21, INK); line2(g, [[104, -96], [34, -70]], 21, INK);
    shape(g, (k) => { k.moveTo(0, 26); k.quadraticCurveTo(-46, 16, -92, 8); k.quadraticCurveTo(-66, 74, 0, 58); k.quadraticCurveTo(66, 74, 92, 8); k.quadraticCurveTo(46, 16, 0, 26); }, '#5A2E1A', 6);
    line2(g, [[-34, 92], [36, 84]], 13, INK);
    return c.toDataURL('image/png');
  };
  out['web/icons/icon-512.png'] = draw(512, 1.08);
  out['web/icons/icon-192.png'] = draw(192, 1.08);
  out['web/icons/icon-180.png'] = draw(180, 1.0);
  out['web/icons/maskable-512.png'] = draw(512, 0.84);
  out['assets/icon.png'] = draw(256, 1.08);
  return out;
}
