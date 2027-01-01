// The last look before a game: who pitches, who bats, the rules and the cameras. START GAME takes it all as it stands,
// and whatever was changed is there again next time.
import * as Account from './account.js';
import * as R from './rules.js';
import * as C from './season.js';
import { questLine } from './career.js';

const $ = (id) => document.getElementById(id), roll = () => Math.floor(Math.random() * 2 ** 31);
const choice = (act, list, now) => `<div class="pick" role="group">${list.map(([v, t]) => `<button data-act="${act}" data-value="${v}" aria-pressed="${v === now}">${t}</button>`).join('')}</div>`;
const ten = (n) => Math.round(n * 10);

export class PreGame {
  constructor(game) { this.game = game; }
  get career() { return this.kind === 'career' ? this.game.store.career : null; }
  // half: in practice, 0 to pitch and 1 to hit.
  open(kind, half = 0) { const { game } = this; game.stop(); Object.assign(this, { kind, half }); game.hud.panel(''); this.show(); game.faceOff(...this.clubs()); }
  clubs() { const c = this.career, { pick } = this.game; return c ? [c.club, C.opponent(c)] : [pick.you, pick.them]; }

  show() {
    const { game, kind, career: c } = this, { settings, store, pick } = game, [you, them] = this.clubs(), club = R.clubs[you], nine = c?.nine ?? [0, 1, 2, 3, 4, 5, 6, 7, 8];
    game.career.wear(you); game.hud.screen('pregame'); Account.refresh(store.account, Date.now());
    const starter = c ? c.starter : settings.starter in club.staff ? settings.starter : 0, full = c ? c.full_scrap : pick.full, level = c ? c.difficulty : pick.level;
    const up = (who, k) => (c ? c.skills[who]?.[k] ?? 0 : 0) * R.tuning.ratings.upgrade, spare = (c?.signed ?? []).length;
    $('pregame').innerHTML = `<header><img src="./crests/${you}.webp" alt=""><div><h2>${club.short} v ${R.clubs[them].short}</h2><p>${{ career: `Year ${c?.year}, ${c ? game.career.round() : ''}`, quick: 'Exhibition', practice: this.half ? 'Batting practice' : 'Pitching practice' }[kind]}</p></div><img src="./crests/${them}.webp" alt=""></header>
      <div class="page">
        <div class="sheet"><h3>Starting pitcher</h3>${club.staff.map((p, i) => `<button class="up arm" data-act="pre-arm" data-value="${i}" aria-pressed="${i === starter}"><span>${p.name}<small>${i ? 'Reliever, tires sooner' : 'Starter'}</small></span><span>AIM ${ten(p.control + up(12 + i, 4))}<br>STUFF ${ten(p.stuff + up(12 + i, 4))}</span></button>`).join('')}</div>
        <div class="sheet nine"><h3>Batting order</h3><ol>${nine.map((n, slot) => { const p = R.player(you, n), pos = club.lineup[slot].pos; return `<li><b>${pos}</b>${spare ? `<button data-act="pre-slot" data-value="${slot}" aria-label="${p.name}, change who plays">${p.name} ⇄</button>` : `<span>${p.name}</span>`}<small>${ten(p.power + up(n, 0))} hit, ${ten(p.contact + up(n, 1))} meet, ${ten(p.speed + up(n, 2))} run</small></li>`; }).join('')}</ol></div>
        <div class="sheet"><h3>House rules</h3>${kind === 'practice' ? '' : choice('pre-rules', [['1', 'FULL SCRAP'], ['', 'CLEAN']], full ? '1' : '')}${choice('pre-level', R.tuning.difficulty.map((d, i) => [String(i), d.label]), String(level))}
          <label>Batting camera${game.camPick('bat')}</label><label>Pitching camera${game.camPick('pitch')}</label>
          ${c ? this.scout(c, them, full) : ''}</div>
      </div>
      <footer><button data-act="pre-back" class="plate small">Back</button><button data-act="pre-go" class="plate red">Start game</button></footer>`;
  }
  scout(c, foe, full) {
    const form = c.form[C.rowOf(foe)], met = c.results.filter((r) => r[0] === foe), wins = met.filter((r) => r[1] > r[2]).length;
    const open = this.game.store.account.quests.filter((q) => Account.fits(q.id, 'career', full));
    return `<h3>${R.clubs[foe].short} lately</h3><p>${form ? `<span class="form">${[...form].map((f) => `<i class="${f}">${f}</i>`).join('')}</span>` : 'No games yet'}${met.length ? ` You against them: ${wins} won, ${met.length - wins} lost.` : ''}</p>${open.length ? `<h3>Quests</h3>${open.map((q) => questLine(q)).join('')}` : ''}`;
  }

  menu(act, value) {
    const { game, career: c } = this, { pick, settings, store } = game;
    const keep = () => { Object.assign(settings, { you: pick.you, them: pick.them, level: pick.level, full: pick.full }); store.save(); };
    const acts = {
      'pre-arm': () => { if (c) c.starter = +value; else settings.starter = +value; },
      'pre-rules': () => { if (c) c.full_scrap = !!value; else pick.full = !!value; },
      'pre-level': () => { if (c) c.difficulty = +value; else pick.level = +value; },
      // Round the bench of signed players, and back to whoever owns the spot.
      'pre-slot': () => { const slot = +value, list = [slot, ...c.signed.map((n) => n + R.SIGNED).filter((n) => n === c.nine[slot] || !c.nine.includes(n))]; C.place(c, slot, list[(list.indexOf(c.nine[slot]) + 1) % list.length]); },
      'pre-back': () => (this.kind === 'career' ? game.menu('career') : this.kind === 'quick' ? game.menu('play') : (game.title(), game.menu('practice'))),
      'pre-go': () => {
        const starter = settings.starter in R.clubs[pick.you].staff ? settings.starter : 0;
        game.s = c ? C.nextMatch(c, roll()) : R.newMatch({ seed: roll(), fullScrap: pick.full, home: pick.you, away: pick.them, difficulty: pick.level, starter });
        if (this.kind === 'practice') game.s = R.practice(game.s, this.half);
        game.begin(true);
      },
    };
    if (!acts[act]) return false;
    acts[act](); keep();
    if (['pre-arm', 'pre-rules', 'pre-level', 'pre-slot'].includes(act)) { const at = $('pregame').querySelector('.page').scrollTop; this.show(); $('pregame').querySelector('.page').scrollTop = at; $('pregame').querySelector(`[data-act=${act}][data-value="${value}"]`)?.focus({ preventScroll: true }); }
    return true;
  }
}
