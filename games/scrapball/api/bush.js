// The Bush Connect noticeboard. A host pins up a note, a friend answers it, and both notes are gone
// within ten minutes. Nothing about the players or the game is ever stored here.
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { getCache, ipAddress } from '@vercel/functions';

const MINUTES = 10;
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ'; // no vowels, so a code can never spell a word
const NOTE = { o: /^SB1~o~[\w+/~.:,[\]-]{60,900}$/, a: /^SB1~a~[\w+/~.:,[\]-]{60,900}$/ };
const MOST_PER_HOUSE = 12;

const board = () => getCache({ namespace: 'scrapball' });
const life = { ttl: MINUTES * 60 };
const reply = (status, data) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
const no = (status, error) => reply(status, { error });

// Phones on one Wi-Fi share an internet address, which is how "near you" works. Only a scrambled
// version is kept. For IPv6 the first half is what a household shares.
function house(request) {
  const ip = ipAddress(request) ?? 'local';
  const shared = ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip;
  return `house:${createHash('sha256').update(`${process.env.VERCEL_PROJECT_ID ?? ''}|${shared}`).digest('hex').slice(0, 24)}`;
}

const fresh = (list) => (Array.isArray(list) ? list : []).filter((g) => Date.now() - g.at < MINUTES * 60_000);

export async function GET(request) {
  const list = fresh(await board().get(house(request)));
  return reply(200, { games: list.map((g) => g.code) });
}

export async function POST(request) {
  const text = await request.text();
  if (text.length > 2000) return no(413, 'That note is too long.');
  let ask;
  try { ask = JSON.parse(text); } catch { ask = null; }
  if (!ask || typeof ask !== 'object') return no(400, 'That note makes no sense.');

  const cache = board();
  if (ask.do === 'host') {
    if (typeof ask.offer !== 'string' || !NOTE.o.test(ask.offer)) return no(400, 'That note makes no sense.');
    const near = house(request);
    let list = fresh(await cache.get(near));
    // A host whose link broke may pin a new note on their old code, but only with its secret key.
    const old = /^[B-Z]{4}$/.test(ask.code) && (await cache.get(`game:${ask.code}`));
    const same = old && old.key === ask.key;
    if (!same && list.length >= MOST_PER_HOUSE) return no(429, 'Too many games here. Wait a few minutes.');
    let code = same ? ask.code : '';
    for (let i = 0; i < 20 && !code; i++) {
      const tried = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
      if (!(await cache.get(`game:${tried}`))) code = tried;
    }
    if (!code) return no(503, 'No free codes. Try again.');
    const key = same ? old.key : randomBytes(16).toString('hex');
    await cache.set(`game:${code}`, { key, near, offer: ask.offer, answer: '' }, life);
    list = [...list.filter((g) => g.code !== code), { code, at: Date.now() }];
    await cache.set(near, list, life);
    return reply(200, { code, key });
  }

  if (typeof ask.code !== 'string' || !/^[B-Z]{4}$/.test(ask.code)) return no(404, 'No game has that code.');
  const game = await cache.get(`game:${ask.code}`);
  if (!game) return no(404, 'No game has that code. Check it with your friend.');
  // ponytail: two friends answering in the same instant can both get through; the host uses whichever it reads.
  const unlist = async () => cache.set(game.near, fresh(await cache.get(game.near)).filter((g) => g.code !== ask.code), life);

  switch (ask.do) {
    case 'look':
      return game.answer ? no(409, 'Someone already joined that game.') : reply(200, { offer: game.offer });
    case 'join':
      if (typeof ask.answer !== 'string' || !NOTE.a.test(ask.answer)) return no(400, 'That note makes no sense.');
      if (game.answer) return no(409, 'Someone already joined that game.');
      await cache.set(`game:${ask.code}`, { ...game, answer: ask.answer }, life);
      await unlist();
      return reply(200, {});
    case 'wait':
    case 'close':
      if (game.key !== ask.key) return no(403, 'That is not your game.');
      if (ask.do === 'wait') return reply(200, { answer: game.answer });
      await cache.delete(`game:${ask.code}`);
      await unlist();
      return reply(200, {});
    default:
      return no(400, 'That note makes no sense.');
  }
}
