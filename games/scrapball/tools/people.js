// Draws the pieces every ballplayer is built from: arms, legs, shirts, heads. Runs inside a browser page (see art.mjs).
// The game joins the pieces up and moves them (src/stage/rig.gd), using the joints in src/data/poses.json.
// One unit is 1/100 of a standing player; up is negative.
// Jerseys are drawn in KEY, a pink nothing else uses; the game swaps it for the club's colour (src/stage/jersey.gdshader).
const KEY = '#FF00FF';
const INK = '#1B211C', PAPER = '#F5E6C4', MUSTARD = '#EFB63C', STAMP = '#B43C22', CLAY = '#B55A36';
const HAND = '#B97F56', WOOD = '#C98F4E', LEATHER = '#8A4B26';

function seeded(n) {
  return () => {
    n = (n + 0x6d2b79f5) | 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shade(hex, by) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(by < 0 ? v * (1 + by) : v + (255 - v) * by)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

const OUT = 2.6; // half the extra width of the ink outline

function line(g, pts, width, colour, outline = true) {
  const trace = () => {
    g.beginPath();
    g.moveTo(...pts[0]);
    for (const p of pts.slice(1)) g.lineTo(...p);
  };
  g.lineCap = g.lineJoin = 'round';
  if (outline) {
    trace();
    g.lineWidth = width + OUT * 2;
    g.strokeStyle = INK;
    g.stroke();
  }
  trace();
  g.lineWidth = width;
  g.strokeStyle = colour;
  g.stroke();
}

function shape(g, draw, fill, width = OUT) {
  g.beginPath();
  draw(g);
  g.lineJoin = 'round';
  if (width) {
    g.lineWidth = width * 2;
    g.strokeStyle = INK;
    g.stroke();
  }
  g.fillStyle = fill;
  g.fill();
}

function bat(g, grip, angle, length = 52) {
  g.save();
  g.translate(...grip);
  g.rotate(angle);
  shape(g, (c) => {
    c.moveTo(-5, -1.8); c.lineTo(length * 0.45, -2.6); c.quadraticCurveTo(length * 0.7, -5.4, length - 3, -5);
    c.quadraticCurveTo(length + 3, 0, length - 3, 5); c.quadraticCurveTo(length * 0.7, 5.4, length * 0.45, 2.6); c.lineTo(-5, 1.8); c.closePath();
  }, WOOD);
  shape(g, (c) => { c.rect(0, -1.7, 13, 3.4); }, INK, 0);
  g.restore();
}

function torso(g, hip, neck, club, view, number) {
  const dx = neck[0] - hip[0], dy = neck[1] - hip[1];
  g.save();
  g.translate(...hip);
  g.rotate(Math.atan2(dy, dx) + Math.PI / 2);
  const h = Math.hypot(dx, dy);
  const w = view === 'side' ? 0.86 : 1;
  shape(g, (c) => {
    c.moveTo(-13 * w, 3); c.quadraticCurveTo(-18 * w, -h * 0.45, -15 * w, -h + 2); c.quadraticCurveTo(0, -h - 7, 15 * w, -h + 2);
    c.quadraticCurveTo(18 * w, -h * 0.45, 13 * w, 3); c.closePath();
  }, club);
  // Belt, piping and a big number. The number is only for looks.
  shape(g, (c) => c.rect(-13 * w, -1, 26 * w, 4.4), INK, 0);
  shape(g, (c) => c.rect(-2.5, -1, 5, 4.4), MUSTARD, 0);
  if (view === 'front') {
    line(g, [[0, -h + 1], [0, -4]], 1.6, PAPER, false);
    line(g, [[-13, -h * 0.55], [-3, -h * 0.55]], 3, PAPER, false);
  } else if (view === 'back') {
    g.fillStyle = PAPER;
    g.font = `400 21px Slab`;
    g.textAlign = 'center';
    g.fillText(number, 0, -h * 0.28);
  } else {
    line(g, [[-1, -h + 2], [-2, -3]], 2.4, PAPER, false);
  }
  g.restore();
}

// Each piece is drawn lying along x, with the joint it turns about at 0,0. `o` is where that joint is in the picture.
// Ink and colour are separate for arms, so a bent elbow has no line across it.
function limbs(add) {
  const piece = (name, left, right, up, down, draw, extra = {}) => add(`part/${name}`, Math.ceil((left + right) * SCALE) + 4, Math.ceil((up + down) * SCALE) + 4, (g) => {
    g.translate(left * SCALE + 2, up * SCALE + 2);
    g.scale(SCALE, SCALE);
    draw(g);
  }, { o: [left * SCALE + 2, up * SCALE + 2], ...extra });
  const bone = (name, length, wide, draw) => piece(name, wide, length + wide, wide, wide, draw, { length: length * SCALE });
  for (const [name, length] of [['upper', 16], ['fore', 15]]) {
    bone(`${name}_ink`, length, 8, (g) => line(g, [[0, 0], [length, 0]], 9 + OUT * 2, INK, false));
    bone(name, length, 6, (g) => { line(g, [[0, 0], [length, 0]], 9, PAPER, false); if (name === 'upper') line(g, [[0, 0], [8, 0]], 10.5, KEY, false); });
  }
  bone('shin', 21, 8, (g) => { line(g, [[0, 0], [21, 0]], 8.5, KEY); line(g, [[11.8, 0], [13.2, 0]], 8.5, PAPER, false); });
  bone('thigh', 20, 10, (g) => line(g, [[0, 0], [20, 0]], 13, '#EBDDB9'));
  piece('hand', 9, 9, 9, 9, (g) => shape(g, (c) => c.arc(0, 0, 5.2, 0, 7), HAND));
  piece('glove', 14, 14, 16, 12, (g) => {
    shape(g, (c) => c.ellipse(0, -2, 9.5, 11, 0.2, 0, 7), LEATHER);
    shape(g, (c) => c.ellipse(1, -1, 4.5, 6, 0.2, 0, 7), shade(LEATHER, -0.35), 0);
  });
  piece('shoe', 10, 10, 6, 6, (g) => shape(g, (c) => c.ellipse(0, 0, 8.5, 4.2, 0, 0, 7), INK, 0.6));
  piece('pad', 11, 11, 12, 12, (g) => shape(g, (c) => c.ellipse(0, 0, 7.5, 9, 0.4, 0, 7), MUSTARD));
  for (const view of ['front', 'side', 'back']) for (const gear of view === 'side' ? [false] : [false, true]) {
    const tall = gear ? 21 : 26;
    piece(`torso_${view}${gear ? '_gear' : ''}`, 22, 22, tall + 10, 8, (g) => {
      torso(g, [0, 0], [0, -tall], KEY, view, '7');
      if (gear) for (const s of [-1, 1]) line(g, [[s * -13, 6 - tall], [s * 12, -2]], 4, INK, false);
    }, { length: tall * SCALE });
  }
}

const FACES = [
  { skin: '#D9A074', hair: '#5A2E1A', tash: 'handlebar' },
  { skin: '#8E5A3A', hair: '#231811', tash: 'chevron', chops: true },
  { skin: '#E6B58C', hair: '#C46A2B', beard: true },
  { skin: '#6E4329', hair: '#1D1512', tash: 'pencil', shades: true },
  { skin: '#C98B5F', hair: '#2C2019', tash: 'horseshoe', mullet: true },
  { skin: '#EBC29E', hair: '#8D8574', chops: true, gum: true },
];

// A head is its own cutout so nine players per club can look like nine people.
function drawHead(g, face, club, view, bare = false) {
  const f = FACES[face];
  const R = 13.5;
  if (f.mullet) shape(g, (c) => c.ellipse(view === 'side' ? -9 : 0, 7, view === 'side' ? 8 : 14, 10, 0, 0, 7), f.hair);
  shape(g, (c) => c.ellipse(0, 0, R, R * 1.05, 0, 0, 7), view === 'back' ? f.hair : f.skin);
  if (view === 'back') {
    shape(g, (c) => c.ellipse(-13, 2, 3, 4, 0, 0, 7), f.skin, 1.4);
    shape(g, (c) => c.ellipse(13, 2, 3, 4, 0, 0, 7), f.skin, 1.4);
  } else if (view === 'front') {
    if (f.beard) shape(g, (c) => { c.arc(0, 1, R - 0.4, 0.15, Math.PI - 0.15); c.quadraticCurveTo(0, 3, 12, 3); }, f.hair, 0);
    if (f.chops) for (const s of [-1, 1]) shape(g, (c) => c.ellipse(s * 10.8, 3, 2.6, 6, 0, 0, 7), f.hair, 0);
    if (f.shades) shape(g, (c) => { c.roundRect(-10, -4, 8.6, 6, 2); c.roundRect(1.4, -4, 8.6, 6, 2); c.rect(-3, -3, 6, 1.6); }, INK, 0);
    else for (const s of [-1, 1]) shape(g, (c) => c.ellipse(s * 5, -1, 1.7, 2.3, 0, 0, 7), INK, 0);
    shape(g, (c) => c.ellipse(0, 3, 2.9, 2.3, 0, 0, 7), shade(f.skin, -0.18), 0);
    if (f.beard) line(g, [[-3, 8], [3, 8]], 1.8, PAPER, false);
    if (f.gum) shape(g, (c) => c.arc(5, 8, 3.8, 0, 7), '#E59A8C', 1);
    moustache(g, f, 0, 6.4, 1);
  } else {
    if (f.chops) shape(g, (c) => c.ellipse(-1, 3, 3, 7, 0, 0, 7), f.hair, 0);
    if (f.beard) shape(g, (c) => { c.moveTo(-3, 3); c.quadraticCurveTo(6, 3, 13, 5); c.quadraticCurveTo(11, 17, 2, 14); c.quadraticCurveTo(-4, 11, -3, 3); }, f.hair, 0);
    shape(g, (c) => c.ellipse(13.5, 2.4, 3.6, 2.8, 0, 0, 7), shade(f.skin, -0.1), 1.2);
    if (f.shades) shape(g, (c) => { c.roundRect(4, -4, 8.5, 6, 2); c.rect(-6, -3, 11, 1.6); }, INK, 0);
    else shape(g, (c) => c.ellipse(7.5, -1, 1.6, 2.4, 0, 0, 7), INK, 0);
    shape(g, (c) => c.ellipse(-4.5, 2, 2.6, 3.8, 0, 0, 7), shade(f.skin, -0.14), 1);
    moustache(g, f, 9.5, 6.6, 0.62);
  }
  if (bare) { // the cap is on the ground somewhere
    shape(g, (c) => { c.moveTo(-R - 0.6, -1); c.quadraticCurveTo(-R - 2, -17, 0, -17); c.quadraticCurveTo(R + 2, -17, R + 0.6, -3); c.quadraticCurveTo(6, -10, 0, -6.5); c.quadraticCurveTo(-7, -10, -R - 0.6, -1); }, f.hair);
    for (const s of [-1, 0, 1]) line(g, [[s * 6 - 1, -15], [s * 9, -22]], 2.4, f.hair);
    return;
  }
  // The cap: crown, brim, and a paper front panel.
  shape(g, (c) => { c.moveTo(-R - 0.8, -3.5); c.quadraticCurveTo(-R, -19, 0, -19.5); c.quadraticCurveTo(R, -19, R + 0.8, -3.5); c.quadraticCurveTo(0, -8.5, -R - 0.8, -3.5); }, club);
  if (view === 'front') {
    shape(g, (c) => { c.moveTo(-6.5, -7.5); c.quadraticCurveTo(-6, -17.5, 0, -17.8); c.quadraticCurveTo(6, -17.5, 6.5, -7.5); c.closePath(); }, PAPER, 0);
    shape(g, (c) => { c.moveTo(-13, -5); c.quadraticCurveTo(0, -12, 13, -5); c.quadraticCurveTo(0, -3.4, -13, -5); }, shade(club, -0.25), 1.5);
  } else if (view === 'side') {
    shape(g, (c) => { c.moveTo(8, -6.8); c.quadraticCurveTo(20, -9, 25, -3.4); c.quadraticCurveTo(16, -3.6, 9, -3.6); c.closePath(); }, shade(club, -0.25), 1.5);
  }
  shape(g, (c) => c.arc(view === 'side' ? -1 : 0, -19.6, 1.9, 0, 7), PAPER, 1);
}

// Things a career club can buy. Each is drawn over a head or a neck, so any player can wear any of them.
function wear(g, what, view) {
  if (view === 'back') return;
  const x = view === 'side' ? 7 : 0;
  if (what === 'shades') {
    if (view === 'front') shape(g, (c) => { c.roundRect(-11.5, -5, 10, 7.4, 2.4); c.roundRect(1.5, -5, 10, 7.4, 2.4); c.rect(-3, -4, 6, 2); }, INK, 0.8);
    else shape(g, (c) => { c.roundRect(3, -5, 10, 7.4, 2.4); c.rect(-7, -4, 12, 2); }, INK, 0.8);
    for (const s of view === 'front' ? [-6.5, 6.5] : [8]) line(g, [[s - 2.6, -0.4], [s + 1, -3.6]], 1.5, '#8FC6CC', false);
  }
  if (what === 'eyeblack') for (const s of view === 'front' ? [-5, 5] : [8]) shape(g, (c) => c.roundRect(s - 3, 2, 6, 2.8, 1), INK, 0);
  if (what === 'chain') {
    line(g, [[x - 8, 13], [x - 5, 19], [x, 21.5], [x + 5, 19], [x + 8, 13]], 2.4, MUSTARD);
    shape(g, (c) => c.arc(x, 23, 3.4, 0, 7), MUSTARD, 1.4);
  }
}

function moustache(g, f, x, y, w) {
  if (!f.tash) return;
  g.save();
  g.translate(x, y);
  g.scale(w, 1);
  if (f.tash === 'handlebar') shape(g, (c) => { c.moveTo(0, -1.4); c.quadraticCurveTo(-6, -2.5, -11.5, -3); c.quadraticCurveTo(-8, 3.8, 0, 2); c.quadraticCurveTo(8, 3.8, 11.5, -3); c.quadraticCurveTo(6, -2.5, 0, -1.4); }, f.hair, 0);
  if (f.tash === 'chevron') shape(g, (c) => { c.moveTo(0, -2); c.lineTo(-8, 2.6); c.lineTo(0, 1.6); c.lineTo(8, 2.6); c.closePath(); }, f.hair, 0.6);
  if (f.tash === 'pencil') line(g, [[-5, 0.4], [0, -0.6], [5, 0.4]], 1.5, f.hair, false);
  if (f.tash === 'horseshoe') line(g, [[-6, 6], [-5.6, 0], [5.6, 0], [6, 6]], 3.2, f.hair, false);
  g.restore();
}
