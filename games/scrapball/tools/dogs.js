// Bowey and Dolly, the bat dogs, and the props that get in the way of an angry hitter. Same units as people.js.
// The vest is drawn in KEY so it takes each club's colour. The game adds the club's crest and the dog's name on
// top (src/stage/dog.gd), so those never come out backwards when a dog turns round.
const DOGS = {
  bowey: { coat: '#B9773F', dark: '#6E4223', light: '#EBCFA0', cap: true },
  dolly: { coat: '#EFE3C8', dark: '#5B5A63', light: '#FFF6DF', bow: true },
};
// Where everything is, facing right. crest and tag are where the badge and name plate go.
const DOG_POSES = {
  sit0: { sit: true, tail: [-44, -20] }, sit1: { sit: true, tail: [-40, -34] },
  stand: { legs: [-26, -17, 20, 28], up: 0, tail: [-50, -54] },
  run0: { legs: [-44, -34, 38, 46], up: 3, tail: [-54, -48] }, run1: { legs: [-26, -18, 20, 30], up: 0, tail: [-54, -42] },
  run2: { legs: [-6, 0, 6, 14], up: 2, tail: [-52, -52] }, run3: { legs: [-32, -14, 14, 34], up: 0, tail: [-54, -46] },
};
for (const p of Object.values(DOG_POSES)) {
  Object.assign(p, p.sit ? { head: [27, -66], crest: [-3, -20], tag: [9, -38], mouth: [46, -57] } : { head: [38, -57 - p.up], crest: [-20, -35 - p.up], tag: [10, -34 - p.up], mouth: [56, -48 - p.up] });
}

function drawDog(g, who, pose) {
  const d = DOGS[who], p = DOG_POSES[pose], trim = who === 'bowey' ? PAPER : MUSTARD;
  const paw = (x) => shape(g, (c) => c.ellipse(x + 3, -2, 6.5, 4, 0, 0, 7), d.light, 1.8);
  const stripes = (draw) => { g.save(); g.beginPath(); draw(g); g.clip(); if (who === 'bowey') for (let x = -40; x < 40; x += 7) line(g, [[x, -70], [x, 0]], 1.3, PAPER, false); else for (let y = -66; y < 0; y += 9) for (let x = -40; x < 40; x += 9) shape(g, (c) => c.arc(x + (y % 2 ? 4 : 0), y, 1.6, 0, 7), MUSTARD, 0); g.restore(); };
  line(g, [[p.sit ? -24 : -32, p.sit ? -10 : -38 - p.up], [(p.tail[0] - 34) / 2, p.tail[1] + 6], p.tail], 7, d.coat);
  line(g, [[p.tail[0] + 1, p.tail[1] + 1], p.tail], 5, d.light, false);
  if (p.sit) {
    line(g, [[20, -34], [23, -4]], 8, shade(d.coat, -0.15)); paw(23);
    line(g, [[-8, -20], [14, -48]], 32, d.coat);
    shape(g, (c) => c.ellipse(-14, -16, 19, 16, 0, 0, 7), d.coat); line(g, [[-16, -4], [2, -4]], 7, d.coat); paw(0);
    line(g, [[13, -34], [15, -4]], 9, d.coat); paw(15);
    const vest = (c) => { c.moveTo(-26, -16); c.quadraticCurveTo(-20, -40, -2, -57); c.quadraticCurveTo(18, -62, 27, -48); c.quadraticCurveTo(30, -34, 22, -24); c.quadraticCurveTo(4, -6, -14, -5); c.closePath(); };
    shape(g, vest, KEY); stripes(vest);
    line(g, [[-26, -16], [-14, -5]], 3, trim, false);
  } else {
    const y = -34 - p.up;
    for (const i of [0, 2]) { line(g, [[i ? 22 : -24, y + 6], [p.legs[i], -4]], 8, shade(d.coat, -0.18)); paw(p.legs[i]); }
    shape(g, (c) => c.ellipse(-1, y, 36, 16, 0, 0, 7), d.coat);
    line(g, [[24, y - 2], [36, y - 18]], 20, d.coat);
    for (const i of [1, 3]) { line(g, [[i === 3 ? 24 : -20, y + 6], [p.legs[i], -4]], 9, d.coat); paw(p.legs[i]); }
    const vest = (c) => { c.moveTo(-32, y - 9); c.quadraticCurveTo(-4, y - 21, 27, y - 15); c.quadraticCurveTo(35, y - 4, 30, y + 12); c.quadraticCurveTo(0, y + 21, -30, y + 12); c.quadraticCurveTo(-37, y, -32, y - 9); };
    shape(g, vest, KEY); stripes(vest);
    line(g, [[-31, y - 8], [-34, y + 1], [-29, y + 11]], 3, trim, false);
  }
  // Collar, head, and what makes each of them themselves.
  const [x, y] = p.head;
  line(g, [[x - 14, y + 13], [x + 3, y + 17]], 5, STAMP); shape(g, (c) => c.arc(x - 3, y + 21, 3.4, 0, 7), MUSTARD, 1.4);
  shape(g, (c) => c.ellipse(x, y, 16, 15, 0, 0, 7), d.coat);
  if (who === 'dolly') shape(g, (c) => c.ellipse(x + 5, y - 4, 8, 8.5, 0, 0, 7), d.dark, 0);
  shape(g, (c) => c.ellipse(x + 15, y + 6, 11.5, 8, 0.1, 0, 7), d.light);
  line(g, [[x + 9, y + 11], [x + 17, y + 12], [x + 24, y + 8]], 1.8, INK, false);
  shape(g, (c) => c.ellipse(x + 15, y + 16, 4, 5.5, 0, 0, 7), '#E59A8C', 1.4);
  shape(g, (c) => c.ellipse(x + 25, y + 2, 4.4, 3.6, 0, 0, 7), INK, 0);
  shape(g, (c) => c.ellipse(x + 7, y - 4, 3, 3.8, 0, 0, 7), INK, 0); shape(g, (c) => c.arc(x + 8, y - 5.4, 1.2, 0, 7), PAPER, 0);
  if (d.cap) {
    shape(g, (c) => { c.moveTo(x - 14, y - 7); c.quadraticCurveTo(x - 13, y - 23, x + 1, y - 23); c.quadraticCurveTo(x + 13, y - 22, x + 13, y - 8); c.closePath(); }, KEY);
    shape(g, (c) => { c.moveTo(x + 6, y - 11); c.quadraticCurveTo(x + 22, y - 13, x + 27, y - 7); c.quadraticCurveTo(x + 16, y - 6, x + 6, y - 7); c.closePath(); }, PAPER, 2);
  }
  shape(g, (c) => { c.moveTo(x - 10, y - 12); c.quadraticCurveTo(x - 25, y - 10, x - 21, y + 12); c.quadraticCurveTo(x - 12, y + 16, x - 5, y - 4); c.closePath(); }, d.dark);
  if (d.bow) { for (const s of [-1, 1]) shape(g, (c) => { c.moveTo(x - 7, y - 16); c.lineTo(x - 7 + s * 12, y - 24); c.lineTo(x - 7 + s * 12, y - 9); c.closePath(); }, STAMP, 2); shape(g, (c) => c.arc(x - 7, y - 16, 3.6, 0, 7), MUSTARD, 1.8); }
}

// A bat broken in two: which = 0 the handle, 1 the barrel.
function halfBat(g, which) {
  g.save(); g.beginPath();
  const teeth = [[26, -9], [31, -4], [25, -1], [32, 3], [26, 9]];
  for (const t of teeth) g.lineTo(...t);
  g.lineTo(which ? 70 : -20, 9); g.lineTo(which ? 70 : -20, -9); g.closePath(); g.clip();
  bat(g, [0, 0], 0);
  g.restore();
}

function dogsAndProps(add) {
  for (const who of Object.keys(DOGS)) {
    for (const [pose, p] of Object.entries(DOG_POSES)) add(`dog/${who}/${pose}`, 370, 256, (g) => { g.translate(185, 246); g.scale(2.5, 2.5); drawDog(g, who, pose); }, Object.fromEntries(['crest', 'tag', 'mouth'].map((k) => [k, p[k].map((v) => v * 2.5)])));
    add(`dog/${who}/tag`, 128, 48, (g) => { shape(g, (c) => c.roundRect(5, 5, 118, 38, 8), PAPER, 4); g.fillStyle = INK; g.font = '29px Slab'; g.textAlign = 'center'; g.fillText(who.toUpperCase(), 64, 34); });
  }
  const big = (name, w, h, draw) => add(name, w, h, (g) => { g.translate(w / 2, h - 8); g.scale(2.5, 2.5); draw(g); });
  add('fx/bat', 152, 40, (g) => { g.translate(16, 20); g.scale(2.5, 2.5); bat(g, [0, 0], 0); });
  for (const i of [0, 1]) add(`fx/bat${i}`, 100, 40, (g) => { g.translate(i ? -48 : 16, 20); g.scale(2.5, 2.5); halfBat(g, i); });
  add('fx/splinter', 44, 18, (g) => shape(g, (c) => { c.moveTo(3, 10); c.lineTo(20, 4); c.lineTo(41, 8); c.lineTo(22, 14); c.closePath(); }, WOOD, 2));
  add('fx/hat', 110, 66, (g) => { g.translate(42, 58); g.scale(2.5, 2.5); shape(g, (c) => { c.moveTo(-14, -1); c.quadraticCurveTo(-13, -18, 0, -18.5); c.quadraticCurveTo(13, -18, 14, -1); c.closePath(); }, KEY); shape(g, (c) => { c.moveTo(8, -4); c.quadraticCurveTo(20, -6, 25, -0.5); c.lineTo(8, -0.6); c.closePath(); }, PAPER, 1.5); });
  add('fx/drop', 28, 36, (g) => shape(g, (c) => { c.moveTo(14, 4); c.quadraticCurveTo(26, 20, 23, 26); c.quadraticCurveTo(14, 37, 5, 26); c.quadraticCurveTo(2, 20, 14, 4); }, '#8FC6CC', 2.5));
  add('fx/bubble', 230, 130, (g) => { shape(g, (c) => { c.moveTo(60, 88); c.lineTo(44, 122); c.lineTo(100, 92); c.closePath(); }, PAPER, 5); shape(g, (c) => c.roundRect(8, 8, 214, 84, 24), PAPER, 5); shape(g, (c) => { c.moveTo(62, 84); c.lineTo(52, 108); c.lineTo(96, 84); c.closePath(); }, PAPER, 0); g.fillStyle = STAMP; g.font = '54px Slab'; g.textAlign = 'center'; g.fillText('#@%!', 115, 70); });
  add('fx/deck', 220, 80, (g) => { g.scale(1, 0.36); for (const [r, c] of [[104, INK], [98, PAPER], [88, CLAY]]) { g.beginPath(); g.arc(110, 110, r, 0, 7); g.fillStyle = c; g.fill(); } });
  big('prop/cooler', 150, 220, (g) => {
    for (const s of [-1, 1]) line(g, [[s * 17, -22], [s * 21, 0]], 4, WOOD);
    shape(g, (c) => c.roundRect(-25, -28, 50, 7, 2), WOOD);
    shape(g, (c) => c.roundRect(-20, -72, 40, 45, 5), '#E07A2E'); shape(g, (c) => c.roundRect(-22, -80, 44, 10, 4), PAPER);
    line(g, [[-20, -50], [20, -50]], 2, INK, false); g.fillStyle = PAPER; g.font = '9px Slab'; g.textAlign = 'center'; g.fillText('WATER', 0, -55);
    shape(g, (c) => c.roundRect(-4, -38, 8, 6, 1), INK, 0); line(g, [[0, -33], [0, -29]], 3, INK, false);
  });
  big('prop/rack', 230, 190, (g) => {
    for (const x of [-32, -19, -6, 7, 20, 33]) bat(g, [x, -8], -Math.PI / 2, 54);
    for (const y of [-30, -10]) { shape(g, (c) => c.roundRect(-42, y, 84, 8, 2), '#8A6B47'); }
    for (const s of [-1, 1]) shape(g, (c) => c.rect(s * 40 - 3, -38, 6, 38), '#8A6B47');
  });
  big('prop/bucket', 130, 130, (g) => {
    for (const [x, y] of [[-10, -38], [2, -42], [12, -37], [-3, -36]]) stitched(g, x, y, 8);
    shape(g, (c) => { c.moveTo(-21, -34); c.lineTo(21, -34); c.lineTo(16, 0); c.lineTo(-16, 0); c.closePath(); }, '#8FA3A0');
    line(g, [[-20, -26], [20, -26]], 2, INK, false); g.fillStyle = INK; g.font = '9px Slab'; g.textAlign = 'center'; g.fillText('BALLS', 0, -11);
  });
}
