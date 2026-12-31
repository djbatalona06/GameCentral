// The career pages: pick a club, then TEAM, SCHEDULE, RANKINGS and TROPHIES. The rules live in season.js.
import * as R from './rules.js';
import * as C from './season.js';

const { career } = C, TABS = ['TEAM', 'SCHEDULE', 'RANKINGS', 'TROPHIES'], $ = (id) => document.getElementById(id);
const crest = (id, cls = '') => `<img class="${cls}" src="./crests/${id}.webp" alt="${R.clubs[id].short}">`;
const bar = (share, cls = '') => `<span class="meter ${cls}"><i style="width:${Math.round(Math.min(1, Math.max(0, share)) * 100)}%"></i></span>`;
const plate = (act, text, cls = '', value = '', off = false) => `<button data-act="${act}" data-value="${value}" class="plate ${cls}" ${off ? 'disabled' : ''}>${text}</button>`;
const press = (list, now, act) => `<div class="pick" role="group">${list.map(([v, t]) => `<button data-act="${act}" data-value="${v}" aria-pressed="${v === now}">${t}</button>`).join('')}</div>`;

export class Career {
  constructor(game) { this.game = game; this.tab = 'TEAM'; this.pick = { club: 'grifters', full: true, level: 1 }; }
  get now() { return this.game.store.career; }

  // Repaints the shirts, saves, and says so when the phone will not keep it.
  keep() {
    const { game, now } = this;
    this.wear();
    const safe = game.store.save();
    if (!safe) game.hud.toast('This phone would not save your career. Use SAVE A COPY to keep it.');
    return safe;
  }
  wear() { const c = this.now; R.repaint(c?.club, c && career.colors[c.color][1]); this.game.outfit = c ? { club: c.club, wear: c.wear } : null; }

  enter() {
    const { store } = this.game, c = this.now, m = store.careerMatch;
    if (c && m && (m.phase === R.OVER || m.career !== C.gameId(c) || m.clubs[1] !== c.club)) this.record(m); // it ended just as the app closed
    this.wear();
    this.show(c ? (C.over(c) ? 'TROPHIES' : this.tab) : 'NEW');
  }
  // Counts a finished match. The match is only thrown away once the career that counted it is safe.
  record(s) {
    const { store } = this.game, got = this.now ? C.record(this.now, s) : null;
    if (!got || this.keep()) { store.careerMatch = null; store.save(); }
    return got;
  }

  show(tab = this.tab) {
    const { game } = this, c = this.now, fresh = document.body.dataset.screen !== 'career';
    this.page = tab; if (TABS.includes(tab)) this.tab = tab;
    if (tab === 'NEW') { $('career').innerHTML = this.start(); $('career').dataset.tab = 'NEW'; } else {
      $('career').innerHTML = `<header>${crest(c.club)}<div><h2>${R.clubs[c.club].name}</h2><p>${this.line()}</p></div><div class="level"><p>LEVEL ${C.level(c)}, ${career.level - (c.progress % career.level)} to go</p>${bar((c.progress % career.level) / career.level, 'red')}</div></header>
        <nav role="tablist">${TABS.map((t) => `<button role="tab" data-act="tab" data-value="${t}" aria-selected="${t === tab}">${t}${t === 'TEAM' && C.tokens(c) ? ` (${C.tokens(c)})` : ''}</button>`).join('')}</nav>
        <div class="page">${this[tab.toLowerCase()](c)}</div><footer>${this.foot(c)}</footer>`;
      $('career').dataset.tab = tab;
    }
    game.stage(c && tab !== 'NEW' ? c.club : this.pick.club, fresh);
  }
  line() { const c = this.now, row = c.table[C.rowOf(c.club)]; return `Year ${c.year}. ${{ season: `Game ${c.played + 1} of ${career.games}`, semi: 'Semi-final', final: 'The final', over: 'Season over' }[C.stage(c)]}. Won ${row[C.WON]}, lost ${row[C.LOST]}.`; }
  foot(c) {
    if (C.over(c)) return `${plate('home', 'Front gate', 'small')}<span></span>${plate('year', `Start year ${c.year + 1}`, 'red')}`;
    const foe = C.opponent(c);
    return `${plate('home', 'Front gate', 'small')}<span>${C.isRival(c, foe) ? 'Rivals!' : 'Next:'} ${R.clubs[foe].short}</span>${plate('season', this.game.store.careerMatch ? 'Continue game' : 'Play next game', 'red')}`;
  }

  start() {
    const { pick } = this, club = R.clubs[pick.club], row = (name, stats) => `<div>${name}${bar((C.mean(pick.club, stats) - 0.25) / 0.55)}</div>`;
    return `<header><div><h2>Start a career</h2><p>Fourteen games, then the playoffs. Win to level up your club.</p></div></header>
      <div class="page new"><div id="crests" role="group" aria-label="Choose your club">${Object.keys(R.clubs).map((id) => `<button data-act="career-club" data-value="${id}" aria-pressed="${id === pick.club}" aria-label="${R.clubs[id].name}">${crest(id)}</button>`).join('')}</div>
      <div class="sheet"><h3>${club.name}</h3><p>${club.perk.text}</p><p class="rival">Rival: ${R.clubs[club.rival].name}</p>${row('BATS', ['power', 'contact'])}${row('LEGS', ['speed'])}${row('GLOVES', ['glove', 'arm'])}</div></div>
      <footer>${plate('home', 'Back', 'small')}${plate('restore', 'Open a copy', 'small')}${press([['1', 'FULL SCRAP'], ['', 'CLEAN']], pick.full ? '1' : '', 'career-rules')}${press(R.tuning.difficulty.map((d, i) => [String(i), d.label]), String(pick.level), 'career-level')}${plate('career-go', 'Start career', 'red')}</footer>`;
  }
  team(c) {
    const spare = C.tokens(c), level = C.level(c), own = R.clubs[c.club];
    const lock = (act, value, on, need, inside, label) => `<button data-act="${act}" data-value="${value}" aria-pressed="${on}" aria-label="${label}${level < need ? `, unlocks at level ${need}` : ''}" ${level < need ? 'disabled' : ''}>${level < need ? `<small>LV ${need}</small>` : inside}</button>`;
    return `<div class="sheet"><h3>${spare ? `${spare} upgrade${spare > 1 ? 's' : ''} to spend` : 'Level up to earn an upgrade'}</h3>${career.upgrades.map((name, i) => { const n = c.upgrades[i], full = n >= career.upgrade_max; return `<button class="up" data-act="upgrade" data-value="${i}" ${full || !spare ? 'disabled' : ''}><span>${name}</span><span class="pips">${Array.from({ length: career.upgrade_max }, (_, k) => `<i class="${k < n ? 'on' : ''}"></i>`).join('')}</span><b>${full ? 'MAX' : '+1'}</b></button>`; }).join('')}</div>
      <div class="model"></div>
      <div class="sheet"><h3>Jersey</h3><div class="swatches">${career.colors.map(([name, color, need], i) => lock('paint', i, c.color === i, need, `<i style="background:${color || this.game.colors[c.club]}"></i>`, `${own.short} ${name}`)).join('')}</div><h3>Extras</h3><div class="swatches wear">${career.wear.map(([id, name, need]) => lock('wear', id, c.wear.includes(id), need, `<small>${name}</small>`, name)).join('')}</div></div>`;
  }
  schedule(c) {
    const foes = C.schedule(c);
    return `<div class="games">${Array.from({ length: 16 }, (_, i) => {
      const r = c.results[i], now = i === c.played && !C.over(c), foe = r?.[0] ?? foes[i] ?? (now ? C.opponent(c) : '');
      return `<div class="${now ? 'now' : ''} ${r ? (r[1] > r[2] ? 'won' : 'lost') : ''}"><small>${i < 14 ? `GAME ${i + 1}` : ['SEMI', 'FINAL'][i - 14]}</small>${foe ? crest(foe) : '<img src="./icons/icon-192.png" alt="">'}<b>${r ? `${r[1] > r[2] ? 'WON' : 'LOST'} ${r[1]}–${r[2]}` : now ? 'NEXT' : foe && C.isRival(c, foe) ? 'RIVALS' : foe ? '' : i === 14 ? 'TOP 4' : 'WINNERS'}</b></div>`;
    }).join('')}</div>`;
  }
  rankings(c) {
    const top = Math.max(1, ...c.table.map((r) => r[C.POINTS]));
    return `<div class="sheet wide"><table><tr><th></th><th>CLUB</th><th>WON</th><th>LOST</th><th>RUNS</th><th>HOMERS</th><th>POINTS</th><th></th></tr>${C.ranking(c).map((id, i) => { const r = c.table[C.rowOf(id)]; return `<tr class="${id === c.club ? 'me' : ''} ${i === 3 ? 'cut' : ''}"><td>${i + 1}</td><td>${crest(id)}${R.clubs[id].short}</td><td>${r[C.WON]}</td><td>${r[C.LOST]}</td><td>${r[C.RUNS]}</td><td>${r[C.HOMERS]}</td><td>${r[C.POINTS]}</td><td>${bar(r[C.POINTS] / top, id === c.club ? 'red' : '')}</td></tr>`; }).join('')}</table>
      <p>Win ${career.win}. Loss ${career.loss}. Each run ${career.run}, up to ${career.max_runs} runs. Each home run ${career.homer}. Beat your rival ${career.rival_win}. The top 4 go to the playoffs.</p></div>`;
  }
  trophies(c) {
    const best = (list) => list.indexOf(Math.max(...list)), hit = best(c.slugs), arm = best(c.ks), place = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
    return `<div class="sheet shelf">${c.trophies.toReversed().map((t) => `<h3>Year ${t.year}: won ${t.won}, lost ${t.lost}, ${place[t.place - 1]}</h3><p>Champions: ${R.clubs[t.champion].name}</p><p class="awards">${t.awards.map((a) => `<b class="${a === 'CHAMPIONS' ? 'top' : ''}">${a}</b>`).join('') || 'No trophies. There is always next year.'}</p>`).join('') || '<h3>Trophy shelf</h3><p>Empty, for now. Finish a season to win trophies: champions, best record, most runs, most home runs, best slugger, best ace, and beating your rival twice.</p>'}</div>
      <div class="sheet"><h3>This year’s best</h3><p>${R.player(c.club, hit).name}: ${c.slugs[hit]} home runs</p><p>${R.clubs[c.club].staff[arm].name}: ${c.ks[arm]} strikeouts</p><div class="row">${plate('copy', 'Save a copy', 'small')}${plate('restore', 'Open a copy', 'small')}${plate('career-new', 'New career', 'small')}</div></div>`;
  }

  // Returns true when the button was one of ours.
  menu(act, value) {
    const { game, pick } = this, { store, hud, sound } = game, c = this.now;
    const change = (yes) => { if (yes) { this.keep(); this.show(); } };
    const acts = {
      career: () => { hud.panel(''); game.stop(); this.enter(); },
      tab: () => this.show(value),
      'career-club': () => { pick.club = value; this.show('NEW'); },
      'career-rules': () => { pick.full = !!value; this.show('NEW'); },
      'career-level': () => { pick.level = +value; this.show('NEW'); },
      'career-go': () => { store.careerMatch = null; store.career = C.start({ seed: Math.floor(Math.random() * 2 ** 31), club: pick.club, full: pick.full, level: pick.level }); this.keep(); this.show('TEAM'); },
      'career-new': () => hud.ask('Start over?', 'This career and its trophies will be replaced. You can save a copy first.', 'career-wipe', 'Start over'),
      'career-wipe': () => { hud.panel(''); R.repaint(); game.outfit = null; this.pick.club = c.club; this.show('NEW'); },
      upgrade: () => { if (C.upgrade(c, +value)) { sound.play('win', 0.6); change(true); } },
      paint: () => change(C.paint(c, +value)),
      wear: () => change(C.dress(c, value)),
      year: () => { C.nextYear(c); this.keep(); this.show('TEAM'); },
      season: () => { const m = store.careerMatch; game.s = m ?? C.nextMatch(c, Math.floor(Math.random() * 2 ** 31)); game.begin(!m); },
      copy: async () => { const a = Object.assign(document.createElement('a'), { download: `scrapball-${c.club}-year-${c.year}.json`, href: URL.createObjectURL(new Blob([await C.toText(c)], { type: 'application/json' })) }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); hud.toast('Saved. Look in your downloads.'); },
      restore: () => { const f = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' }); f.onchange = async () => this.open(await f.files[0]?.text()); f.click(); },
      'restore-yes': () => { hud.panel(''); store.career = this.found; store.careerMatch = null; this.found = null; this.keep(); this.show('TEAM'); },
    };
    if (!acts[act]) return false;
    acts[act]();
    return true;
  }
  // A backup came back. Nothing changes until it has been checked and the player has said yes.
  async open(text = '') {
    const { hud } = this.game, found = await C.fromText(text);
    if (!found) return hud.toast('That is not a Scrapball career, or the file is damaged. Nothing was changed.');
    this.found = found;
    hud.ask('Open this career?', `${R.clubs[found.club].name}, year ${found.year}, level ${C.level(found)}.${this.now ? ' It replaces the one on this phone.' : ''}`, 'restore-yes', 'Open it');
  }
}
