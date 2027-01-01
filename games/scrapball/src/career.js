// The career pages: pick a club, then ROSTER, SCHEDULE, RANKINGS, QUESTS, SHOP and TROPHIES. The rules live in season.js and account.js.
// QUESTS and SHOP belong to the player, so they also open from the front gate without a career.
import * as A from './account.js';
import * as R from './rules.js';
import * as C from './season.js';

const { career } = C, TABS = ['ROSTER', 'SCHEDULE', 'RANKINGS', 'QUESTS', 'SHOP', 'TROPHIES'], OPEN = ['QUESTS', 'SHOP'], $ = (id) => document.getElementById(id);
const crest = (id, cls = '') => `<img class="${cls}" src="./crests/${id}.webp" alt="${R.clubs[id].short}">`;
const bar = (share, cls = '') => `<span class="meter ${cls}"><i style="width:${Math.round(Math.min(1, Math.max(0, share)) * 100)}%"></i></span>`;
const plate = (act, text, cls = '', value = '', off = false) => `<button data-act="${act}" data-value="${value}" class="plate ${cls}" ${off ? 'disabled' : ''}>${text}</button>`;
export const questLine = (q) => { const { text, goal, xp, coins } = A.quest(q.id); return `<div class="quest ${q.done ? 'done' : ''}"><span>${text}</span>${bar(q.got / goal)}<b>${q.done ? 'DONE' : `${q.got}/${goal}`}</b><small>+${xp} XP, +${coins} coins</small></div>`; };
const press = (list, now, act) => `<div class="pick" role="group">${list.map(([v, t]) => `<button data-act="${act}" data-value="${v}" aria-pressed="${v === now}">${t}</button>`).join('')}</div>`;

export class Career {
  constructor(game) { this.game = game; this.tab = 'ROSTER'; this.who = 0; this.shelf = 'players'; this.pick = { club: 'grifters', full: true, level: 1 }; }
  get now() { return this.game.store.career; }

  // Repaints the shirts, saves, and says so when the phone will not keep it.
  keep() {
    const { game, now } = this;
    this.wear();
    const safe = game.store.save();
    if (!safe) game.hud.toast('This phone would not save your career. Use SAVE A COPY to keep it.');
    return safe;
  }
  // Your clothes go on whichever club you are playing for.
  wear(club = this.now?.club ?? this.game.pick.you) {
    const { game } = this, a = game.store.account;
    R.repaint(club, A.value(a, 'color')); game.hud.frame = a.look.frame;
    game.outfit = { club, wear: a.look.wear, bat: A.value(a, 'bat'), glove: A.value(a, 'glove') };
  }

  enter() {
    const { store } = this.game, c = this.now, m = store.careerMatch;
    if (c && m && (m.phase === R.OVER || m.career !== C.gameId(c) || m.clubs[1] !== c.club)) this.record(m); // it ended just as the app closed
    this.wear();
    this.show(c ? (C.over(c) ? 'TROPHIES' : this.tab) : 'NEW');
  }
  // Counts a finished match. The match is only thrown away once the career that counted it is safe.
  record(s) {
    const { game, now } = this, { store } = game, before = now && C.level(now), got = now ? C.record(now, s) : null;
    if (got) { got.coins = A.bankXp(store.account, now, before) * R.shop.level_coins; if (got.won) game.note('win', 1, { mode: 'career', full: s.fullScrap }); }
    if (!got || this.keep()) { store.careerMatch = null; store.save(); }
    return got;
  }

  show(tab = this.tab) {
    const { game } = this, c = this.now, fresh = document.body.dataset.screen !== 'career';
    if (!TABS.includes(tab) && tab !== 'NEW') tab = 'ROSTER';
    this.page = tab; if (TABS.includes(tab)) this.tab = tab; const a = game.store.account; if (A.refresh(a, Date.now())) game.store.save();
    const list = c ? TABS : OPEN, purse = `<p class="purse"><b>${a.coins}</b> coins${a.xp ? `, <b>${a.xp}</b> XP waiting for a career` : ''}</p>`;
    if (tab === 'NEW') { $('career').innerHTML = this.start(); $('career').dataset.tab = 'NEW'; } else {
      $('career').innerHTML = `<header>${c ? `${crest(c.club)}<div><h2>${R.clubs[c.club].name}</h2><p>${this.line()}</p></div>` : `<div><h2>${tab === 'QUESTS' ? 'Quests' : 'The shop'}</h2></div>`}<div class="level">${purse}${c ? `<p>LEVEL ${C.level(c)}, ${career.level - (c.progress % career.level)} XP to go</p>${bar((c.progress % career.level) / career.level, 'red')}` : ''}</div></header>
        <nav role="tablist">${list.map((t) => `<button role="tab" data-act="tab" data-value="${t}" aria-selected="${t === tab}">${t}</button>`).join('')}</nav>
        <div class="page">${this[tab.toLowerCase()](c)}</div><footer>${c ? this.foot(c) : plate('home', 'Front gate', 'small')}</footer>`;
      $('career').dataset.tab = tab;
    }
    game.stage(tab === 'NEW' ? this.pick.club : c?.club ?? game.pick.you, fresh, c && tab === 'ROSTER' ? this.person(c, this.who) : null, tab === 'SHOP' ? 5 : 0);
  }
  round() { const c = this.now; return { season: `game ${c.played + 1} of ${career.games}`, semi: 'semi-final', final: 'the final', over: 'season over' }[C.stage(c)]; }
  line() { const c = this.now, row = c.table[C.rowOf(c.club)]; return `Year ${c.year}, ${this.round()}. Won ${row[C.WON]}, lost ${row[C.LOST]}.`; }
  foot(c) {
    if (C.over(c)) return `${plate('home', 'Front gate', 'small')}<span></span>${plate('year', `Start year ${c.year + 1}`, 'red')}`;
    const foe = C.opponent(c);
    return `${plate('home', 'Front gate', 'small')}<span>${C.isRival(c, foe) ? 'Rivals!' : 'Next:'} ${R.clubs[foe].short}</span>${plate('season', this.game.store.careerMatch ? 'Continue game' : 'Play next game', 'red')}`;
  }

  start() {
    const { pick } = this, club = R.clubs[pick.club], row = (name, stats) => `<div>${name}${bar((C.mean(pick.club, stats) - 0.25) / 0.55)}</div>`;
    return `<header><div><h2>Start a career</h2><p>Fourteen games, then the playoffs. Win XP and spend it on your players.</p></div></header>
      <div class="page new"><div id="crests" role="group" aria-label="Choose your club">${Object.keys(R.clubs).map((id) => `<button data-act="career-club" data-value="${id}" aria-pressed="${id === pick.club}" aria-label="${R.clubs[id].name}">${crest(id)}</button>`).join('')}</div>
      <div class="sheet"><h3>${club.name}</h3><p>${club.perk.text}</p><p class="rival">Rival: ${R.clubs[club.rival].name}</p>${row('BATS', ['power', 'contact'])}${row('LEGS', ['speed'])}${row('GLOVES', ['glove', 'arm'])}</div></div>
      <footer>${plate('home', 'Back', 'small')}${plate('restore', 'Open a copy', 'small')}${press([['1', 'FULL SCRAP'], ['', 'CLEAN']], pick.full ? '1' : '', 'career-rules')}${press(R.tuning.difficulty.map((d, i) => [String(i), d.label]), String(pick.level), 'career-level')}${plate('career-go', 'Start career', 'red')}</footer>`;
  }
  person(c, who) { return who < R.SIGNED ? R.player(c.club, who) : R.clubs[c.club].staff[who - R.SIGNED]; }
  // Everybody on the club on the left, and what the one you picked can still learn on the right.
  roster(c) {
    const bank = C.bank(c), club = R.clubs[c.club], who = this.who, p = this.person(c, who), job = (n) => (n < R.BENCH ? club.lineup[n].pos : n < R.SIGNED ? 'BENCH' : n === R.SIGNED ? 'SP' : 'RP'), level = (n) => 1 + c.skills[n].reduce((a, b) => a + b, 0);
    const base = [p.power, p.contact, p.speed, (p.glove + p.arm) / 2, (p.control + p.stuff) / 2];
    return `<div class="sheet people" role="group" aria-label="Your players">${c.skills.map((_, n) => `<button data-act="person" data-value="${n}" aria-pressed="${n === who}"><small>${job(n)}</small>${this.person(c, n).name}<b>${level(n)}</b></button>`).join('')}</div>
      <div class="model"></div>
      <div class="sheet"><h3>${p.name}, level ${level(who)}</h3><p><b>${bank}</b> XP to spend</p>${C.tracks(c, who).map((k) => { const n = c.skills[who][k], full = n >= career.upgrade_max; return `<button class="up" data-act="train" data-value="${k}" ${full || bank < C.cost(n) ? 'disabled' : ''}><span>${career.skills[k]} ${Math.round((base[k] + n * R.tuning.ratings.upgrade) * 100)}</span><span class="pips">${Array.from({ length: career.upgrade_max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span><b>${full ? 'MAX' : `${C.cost(n)} XP`}</b></button>`; }).join('')}
      <p class="fine">Win ${career.win}, loss ${career.loss}, each run ${career.run}, each home run ${career.homer}, beating your rival ${career.rival_win} more. A new career starts everybody again.</p></div>`;
  }
  quests() {
    const { account } = this.game.store, [days, ms] = A.left(Date.now()), hours = Math.floor(ms / 36e5), mins = Math.ceil((ms % 36e5) / 6e4), of = (every) => account.quests.filter((q) => A.quest(q.id).every === every).map(questLine).join('');
    return `<div class="sheet"><h3>Today</h3>${of('day')}<p class="fine">New ones in ${hours ? `${hours} h ` : ''}${mins} min. What is not finished by then is gone.</p></div><div class="sheet"><h3>This week</h3>${of('week')}<p class="fine">New ones ${days > 1 ? `in ${days} days` : 'tomorrow'}. Rewards arrive by themselves the moment a quest is done.</p></div>`;
  }
  shop(c) {
    const { account } = this.game.store, { kinds, players } = R.shop, tabs = [['players', 'NEW PLAYERS'], ...Object.entries(kinds)], shelf = this.shelf, points = (n) => `${n > 0 ? '+' : '−'}${Math.abs(n)}`, names = { power: 'power', contact: 'contact', speed: 'speed', glove: 'glove', arm: 'arm' };
    const goods = shelf === 'players' ? players.map((p, i) => { const mine = c?.signed.includes(i); return `<button data-act="sign-up" data-value="${i}" class="good ${mine ? 'mine' : ''}" ${mine || !c || account.coins < p.price ? 'disabled' : ''}><b>${p.name}</b><span>${Object.entries(p.gives).map(([k, n]) => `${points(n)} ${names[k]}`).join(', ')}</span><small>${mine ? 'SIGNED' : `${p.price} coins`}</small></button>`; }).join('')
      : A.looks.filter((l) => l.kind === shelf).map((l) => { const mine = account.owned.includes(l.id), on = l.kind === 'wear' ? account.look.wear.includes(l.id) : account.look[l.kind] === l.id; return `<button data-act="${mine ? 'put-on' : 'buy'}" data-value="${l.id}" class="good ${mine ? 'mine' : ''}" aria-pressed="${on}" ${!mine && account.coins < l.price ? 'disabled' : ''}>${l.value ? `<i style="background:${l.value}"></i>` : ''}<b>${l.name}</b><small>${on ? 'ON' : mine ? 'PUT ON' : `${l.price} coins`}</small></button>`; }).join('');
    return `<div class="sheet store"><div class="shelves" role="group">${tabs.map(([id, name]) => `<button data-act="shelf" data-value="${id}" aria-pressed="${id === shelf}">${name}</button>`).join('')}</div><div class="goods">${goods}</div>
      <p class="fine">${shelf === 'players' ? `${c ? 'Put them in the team before a game.' : 'Start a career to sign players.'} They never improve, and a new career has to sign them again.` : 'Only for looks. Yours for good, in every career.'} Coins come from quests and level ups.</p></div><div class="model"></div>`;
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
      quests: () => { hud.panel(''); game.stop(); this.show('QUESTS'); },
      shop: () => { hud.panel(''); game.stop(); this.show('SHOP'); },
      person: () => { this.who = +value; this.show('ROSTER'); },
      shelf: () => { this.shelf = value; this.show('SHOP'); },
      buy: () => { if (A.buy(store.account, value)) { sound.play('win', 0.6); change(true); } },
      'put-on': () => change(A.put(store.account, value)),
      'sign-up': () => { if (c && A.signUp(store.account, c, +value)) { sound.play('win', 0.6); change(true); } },
      tab: () => this.show(value),
      'career-club': () => { pick.club = value; this.show('NEW'); },
      'career-rules': () => { pick.full = !!value; this.show('NEW'); },
      'career-level': () => { pick.level = +value; this.show('NEW'); },
      'career-go': () => { store.careerMatch = null; store.career = C.start({ seed: Math.floor(Math.random() * 2 ** 31), club: pick.club, full: pick.full, level: pick.level }); A.bankXp(store.account, store.career); this.who = 0; this.keep(); this.show('ROSTER'); },
      'career-new': () => hud.ask('Start over?', 'This career, its trophies, everything your players learned and the players you signed will be replaced. Your coins and clothes stay. You can save a copy first.', 'career-wipe', 'Start over'),
      'career-wipe': () => { hud.panel(''); this.pick.club = c.club; this.show('NEW'); },
      train: () => { if (C.train(c, this.who, +value)) { sound.play('win', 0.6); change(true); } },
      year: () => { C.nextYear(c); this.keep(); this.show('ROSTER'); },
      season: () => { if (store.careerMatch) { game.s = store.careerMatch; game.begin(); } else game.pregame.open('career'); },
      copy: async () => { const a = Object.assign(document.createElement('a'), { download: `scrapball-${c.club}-year-${c.year}.json`, href: URL.createObjectURL(new Blob([await C.toText(c)], { type: 'application/json' })) }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); hud.toast('Saved. Look in your downloads.'); },
      restore: () => { const f = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' }); f.onchange = async () => this.open(await f.files[0]?.text()); f.click(); },
      'restore-yes': () => { hud.panel(''); store.career = this.found; A.inherit(store.account, this.found); store.careerMatch = null; this.found = null; this.who = 0; this.keep(); this.show('ROSTER'); },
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
