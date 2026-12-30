// The small pictures the park is built from: fans, flags, lamps and hand-painted signs.
// The park itself is drawn by the game (src/stage/park.gd and ground.gdshader), so the camera can move.
function parkPieces(add) {
  const rand = seeded(11);
  const SKINS = ['#D9A074', '#8E5A3A', '#E6B58C', '#6E4329', '#C98B5F'], SHIRTS = [STAMP, MUSTARD, PAPER, '#2C7E8F', '#7a3550', '#28586a', '#D9B48A', '#C4D9CF'];
  const pick = (list) => list[Math.floor(rand() * list.length)];
  // 27 x 38 units with the seat at 10,33. park.gd uses the same numbers.
  for (let i = 0; i < 24; i++) {
    const shirt = pick(SHIRTS), skin = pick(SKINS), hat = rand() < 0.6 && pick(SHIRTS), sign = i % 12 === 0;
    add(`park/fan${i}`, 81, 114, (g) => {
      g.scale(3, 3); g.translate(10, 33); g.lineWidth = 1.6; g.strokeStyle = INK;
      g.beginPath(); g.roundRect(-5, -9, 10, 12, 3); g.fillStyle = shirt; g.fill(); g.stroke();
      g.beginPath(); g.arc(0, -13, 4.4, 0, 7); g.fillStyle = skin; g.fill(); g.stroke();
      if (hat) { g.beginPath(); g.arc(0, -14, 4.6, Math.PI, 0); g.fillStyle = hat; g.fill(); g.stroke(); }
      if (sign) { g.beginPath(); g.moveTo(5, -8); g.lineTo(8, -24); g.stroke(); g.beginPath(); g.rect(2, -31, 13, 9); g.fillStyle = PAPER; g.fill(); g.stroke(); }
    });
  }
  [STAMP, MUSTARD, PAPER].forEach((c, i) => add(`park/flag${i}`, 66, 48, (g) => shape(g, (k) => { k.moveTo(4, 4); k.lineTo(60, 22); k.lineTo(4, 42); k.closePath(); }, c, 3)));
  add('park/lights', 168, 88, (g) => {
    shape(g, (c) => c.rect(6, 6, 156, 76), PAPER, 3.5);
    for (let i = 0; i < 6; i++) ring(g, 34 + (i % 3) * 50, 26 + Math.floor(i / 3) * 36, 12.5, 5, MUSTARD);
  });
  // A white line that fades out at both sides. Every ink line in the park is this, stretched and tinted.
  add('park/line', 8, 16, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 4, 8, 8); g.globalAlpha = 0.5; g.fillRect(0, 2, 8, 12); });
  const text = (name, words, colour) => add(name, 330, 60, (g) => {
    g.font = '48px Slab'; g.textAlign = 'center'; g.fillStyle = colour; g.translate(165, 46);
    const room = 322 / g.measureText(words).width;
    if (room < 1) g.scale(room, 1);
    g.fillText(words, 0, 0);
  });
  ["LOU'S MUFFLERS", 'HOT PIE 25¢', 'BAIT & TAXES', 'HIT ME WIN SOUP', "DOT'S DINER", 'GRAVEL: ASK DALE', 'FREE ADVICE', 'USED TEETH', 'BOILER BAY ICE'].forEach((words, i) => text(`park/ad${i}`, words, i === 3 ? INK : PAPER));
  text('park/sign', 'SCRAP PARK', INK);
}
