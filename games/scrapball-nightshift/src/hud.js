// Everything flat: score bug, captions, buttons, panels and the drawing layer over the plate.
import { clubs, tuning, club, batter, pitcher, PITCHING, BATTING, field } from './rules.js';
import { runnerAt } from './live.js';

const $ = (id) => document.getElementById(id);
const crest = (id) => `./crests/${id}.webp`;

export class Hud {
  constructor() {
    this.box = $('buttons');
    this.canvas = $('overlay'); this.ctx = this.canvas.getContext('2d');
    this.radar = $('radar').getContext('2d');
    const fit = () => { const k = Math.min(2, devicePixelRatio); this.canvas.width = innerWidth * k; this.canvas.height = innerHeight * k; this.ctx.setTransform(k, 0, 0, k, 0, 0); };
    addEventListener('resize', fit); fit();
  }
  screen(name) { document.body.dataset.screen = name; }
  colors(you, them) { const r = document.documentElement.style; r.setProperty('--you', you); r.setProperty('--them', them); }
  bug(s) {
    const teams = document.querySelector('#bug .teams'), arrow = s.half ? '▼' : '▲', dots = (n, of) => Array.from({ length: of }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
    teams.innerHTML = [0, 1].map((side) => `<div style="--c:${club(s, side).color}" class="${side === s.half ? 'up' : ''}"><span>${club(s, side).abbr}</span><b>${s.score[side]}</b></div>`).join('');
    document.querySelector('#bug .inning').innerHTML = `${arrow}<br>${s.inning}`;
    document.querySelector('#bug .count').innerHTML = `<span>${s.balls}-${s.strikes}</span><span>OUT${dots(Math.min(s.outs, 2), 2)}</span>`;
    [1, 0, 2].forEach((b, i) => $('bases').children[i].classList.toggle('on', s.bases[b] >= 0));
    const g = $('grudge'); g.hidden = !s.fullScrap; g.style.display = s.fullScrap ? '' : 'none'; g.lastElementChild.style.transform = `scaleX(${s.grudge / tuning.grudge.max})`; g.classList.toggle('hot', s.grudge >= 75);
  }
  card(s) {
    const c = $('card'), pitching = s.phase === PITCHING, side = s.half, who = batter(s), bar = (label, v) => `${label}<span class="bar"><i style="width:${Math.min(100, v * 100)}%"></i></span>`;
    const p = pitcher(s), gas = s.stamina[1 - side] / 100;
    c.style.setProperty('--c', club(s, side).color);
    c.innerHTML = `<img src="${crest(club(s, side).id)}" alt=""><div><h2>${who.name}</h2><p>${bar('POW', who.power)}${bar('CON', who.contact)}${bar('SPD', who.speed)}</p></div>
      <div><h2>${p.name}</h2><p>GAS<span class="bar ${gas < 0.4 ? 'low' : ''}" style="width:60px"><i style="width:${gas * 100}%"></i></span></p></div>`;
    c.classList.remove('off');
  }
  hideCard() { $('card').classList.add('off'); }
  call(text, small = '', color = 'var(--red)') { const c = $('call'); c.className = ''; void c.offsetWidth; c.style.setProperty('--k', color); c.innerHTML = `${text}${small ? `<small>${small}</small>` : ''}`; c.className = 'on'; }
  booth(line) { const b = $('booth'); b.textContent = line; b.classList.add('on'); clearTimeout(this.boothTimer); this.boothTimer = setTimeout(() => b.classList.remove('on'), 3600); }
  tip(text) { const t = $('tip'); t.classList.toggle('on', !!text); if (text) t.textContent = text; }
  replay(on) { $('replay').classList.toggle('on', on); }
  wipe() { const w = $('wipe'); w.className = ''; void w.offsetWidth; w.className = 'on'; }
  // Buttons are only rebuilt when the list changes, so a held button is never swapped out from under a thumb.
  buttons(list) {
    const key = JSON.stringify(list);
    if (key === this.shown) return;
    this.shown = key;
    this.box.innerHTML = list.map((b) => `<button data-go="${b.go}" class="${b.bar ? 'bar' : ''} ${b.on ? 'on' : ''}" style="--x:${b.x}px;--y:${b.y}px;${b.s ? `--s:${b.s}px;` : ''}${b.w ? `--w:${b.w}px;` : ''}${b.k ? `--k:${b.k};` : ''}" ${b.off ? 'disabled' : ''}>${b.label}${b.small ? `<small>${b.small}</small>` : ''}</button>`).join('');
  }
  mark(go, cls, on) { this.box.querySelector(`[data-go="${go}"]`)?.classList.toggle(cls, on); }
  // The little field in the corner while the ball is in play.
  map(live, colors) {
    $('radar').classList.toggle('on', !!live);
    if (!live) return;
    const g = this.radar, k = 0.56, at = (x, y) => [130 + x * k, 206 - y * k];
    g.clearRect(0, 0, 260, 220);
    g.fillStyle = '#0b1416c4'; g.beginPath(); g.moveTo(...at(0, -22)); for (let i = 0; i <= 20; i++) { const a = (i / 20 - 0.5) * 1.72, r = 335; g.lineTo(...at(Math.sin(a) * r, Math.cos(a) * r)); } g.closePath(); g.fill();
    g.strokeStyle = '#f7ead0aa'; g.lineWidth = 2.5; g.beginPath(); field.bases.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](...at(x, y))); g.stroke();
    const dot = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(...at(x, y), r, 0, 7); g.fill(); };
    live.fielders.forEach((f, i) => { if (i === live.selected && live.humanField) dot(...f.at, 9, '#ffd257'); dot(...f.at, 6, colors[1]); });
    for (const r of live.runners) if (!r.out && !r.done) { const p = runnerAt(r.p); dot(...p, 8, '#f7ead0'); dot(...p, 6, colors[0]); }
    dot(live.ball[0], live.ball[1], 5 + Math.min(5, live.ball[2] * 0.06), '#fff');
  }
  panel(html) { const p = $('panel'); p.hidden = !html; p.innerHTML = html ? `<div>${html}</div>` : ''; p.querySelector('button')?.focus({ preventScroll: true }); }
  get open() { return !$('panel').hidden; }
  versus(you, them) {
    [['you', you], ['them', them]].forEach(([id, c]) => { $(id).innerHTML = `<img src="${crest(c)}" alt=""><h2>${clubs[c].short}</h2><p>${clubs[c].style}</p><p class="perk">${clubs[c].perk.text}</p>`; });
    $('clubs').innerHTML = Object.keys(clubs).map((c) => `<button data-act="club" data-value="${c}" aria-label="${clubs[c].name}" aria-pressed="${c === you}"><img src="${crest(c)}" alt=""></button>`).join('');
  }
  picks(level, full) {
    $('level').innerHTML = tuning.difficulty.map((d, i) => `<button data-act="level" data-value="${i}" aria-pressed="${i === level}">${d.label}</button>`).join('');
    $('rules').innerHTML = [['1', 'FULL SCRAP'], ['', 'CLEAN']].map(([v, t]) => `<button data-act="rules" data-value="${v}" aria-pressed="${!!v === full}">${t}</button>`).join('');
  }
  score(s) {
    const n = Math.max(tuning.innings, s.line[0].length);
    return `<table><tr><th></th>${Array.from({ length: n }, (_, i) => `<th>${i + 1}</th>`).join('')}<th>R</th><th>H</th><th>E</th></tr>${[0, 1].map((side) => `<tr><td style="--c:${club(s, side).color}">${club(s, side).short}</td>${Array.from({ length: n }, (_, i) => `<td>${s.line[side][i] ?? ''}</td>`).join('')}<td>${s.score[side]}</td><td>${s.hits[side]}</td><td>${s.errors[side]}</td></tr>`).join('')}</table>`;
  }
}
