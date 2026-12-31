// Bush Connect: links two phones that are near each other so they can play one game.
// The game itself travels straight from phone to phone. Our server only swaps two short notes to introduce
// them, and the camera way needs no server at all.
import { pack, unpack } from './note.js';

const $ = (id) => document.getElementById(id);
const box = $('bush');
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

let host = false;
let peer = null;
let line = null;
let round = 0; // goes up whenever the player changes their mind, so older waits know to stop
let room = { code: '', key: '', offer: '', camera: false };
let lastHeard = 0;
let away = false;
let stream = null;

export const bush = {
  onopen() {}, onmessage() {}, onclose() {}, oncancel() {}, onjoinlink() {},
  show() {
    const code = new URLSearchParams(location.search).get('join');
    open('menu');
    if (code) {
      history.replaceState(null, '', location.pathname);
      join(code);
    }
  },
  // Find the same friend again after the link broke.
  again() {
    open('menu');
    if (room.camera) return host ? offlineHost() : offlineJoin();
    return host ? hostGame() : rejoin();
  },
  send(text) { if (line?.readyState === 'open') line.send(text); },
  hangUp() { round++; drop(); },
};

function open(name) {
  if (!box.open) box.showModal();
  for (const v of box.querySelectorAll('.view')) v.classList.toggle('on', v.dataset.view === name);
  say('');
  if (name !== 'scan') stopCamera(name);
}

const say = (text) => box.querySelectorAll('[data-status]').forEach((p) => { p.textContent = text; });

function drop() {
  const old = peer;
  peer = line = null;
  lastHeard = 0;
  old?.close();
}

function cancel() {
  round++;
  drop();
  stopCamera();
  if (room.key) ask({ do: 'close', code: room.code, key: room.key }).catch(() => {});
  if (box.open) box.close();
  bush.oncancel();
}

// ---------------------------------------------------------------- the link itself

function newPeer() {
  drop();
  // No outside helper servers: phones on the same network find each other, and nobody else is told.
  const p = new RTCPeerConnection({ iceServers: [] });
  peer = p;
  p.onconnectionstatechange = () => { if (p === peer && ['failed', 'closed'].includes(p.connectionState)) lost(p); };
  return p;
}

function useLine(p, l) {
  line = l;
  l.onopen = () => {
    if (p !== peer) return;
    round++;
    lastHeard = performance.now();
    away = false;
    stopCamera();
    box.close();
    bush.onopen(host);
    let last = lastHeard;
    const beat = setInterval(() => {
      if (p !== peer) return clearInterval(beat);
      const now = performance.now();
      if (now - last > 3000) lastHeard = now; // this phone froze, so the other one's messages are still waiting to be read
      last = now;
      if (l.readyState === 'open') l.send(document.hidden ? '~away' : '~');
      if (!away && !document.hidden && now - lastHeard > 7000) lost(p);
    }, 1000);
  };
  l.onmessage = ({ data }) => {
    if (p !== peer || typeof data !== 'string' || data.length > 20000) return;
    lastHeard = performance.now();
    away = data === '~away';
    if (data[0] !== '~') bush.onmessage(data);
  };
  l.onclose = () => lost(p);
}

// Only a link that once worked can be lost. Before that, keep listening: the other person may still be
// lining up their camera, and the phones connect the moment they do.
function lost(p) {
  if (p !== peer || !lastHeard) return;
  drop();
  bush.onclose();
}

document.addEventListener('visibilitychange', () => {
  if (line?.readyState !== 'open') return;
  lastHeard = performance.now();
  line.send(document.hidden ? '~away' : '~');
});

async function gathered(p) {
  if (p.iceGatheringState !== 'complete') {
    await Promise.race([new Promise((ok) => p.addEventListener('icegatheringstatechange', () => p.iceGatheringState === 'complete' && ok())), sleep(2500)]);
  }
  return pack(p.localDescription);
}

async function makeOffer() {
  const p = newPeer();
  useLine(p, p.createDataChannel('ball'));
  await p.setLocalDescription(await p.createOffer());
  return gathered(p);
}

async function makeAnswer(offer) {
  const p = newPeer();
  p.ondatachannel = ({ channel }) => useLine(p, channel);
  await p.setRemoteDescription(unpack(offer, 'offer'));
  await p.setLocalDescription(await p.createAnswer());
  return gathered(p);
}

const finish = (answer) => peer.setRemoteDescription(unpack(answer, 'answer'));

// Says something useful if two phones that swapped notes still cannot connect.
async function patience(mine) {
  await sleep(12000);
  if (mine === round && line?.readyState !== 'open') say('Still trying… Both phones must be on the same Wi-Fi or hotspot. Guest Wi-Fi often blocks this, so try a hotspot, or close this and pick “Link by camera”.');
}

// ---------------------------------------------------------------- with internet

async function ask(body) {
  const reply = await fetch('api/bush', body.do ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' });
  const data = await reply.json().catch(() => ({}));
  if (!reply.ok) throw new Error(data.error || 'The game server is not answering.');
  return data;
}

async function hostGame() {
  const mine = ++round;
  host = true;
  room.camera = false;
  open('host');
  $('host-code').textContent = '····';
  say('Setting up…');
  try {
    const offer = await makeOffer();
    if (mine !== round) return;
    Object.assign(room, await ask({ do: 'host', offer, code: room.key ? room.code : '', key: room.key }));
    if (mine !== round) return;
    $('host-code').textContent = room.code;
    square($('host-square'), `${location.origin}${location.pathname}?join=${room.code}`);
    say('Waiting for your friend…');
    for (let i = 0; i < 380 && mine === round; i++) {
      await sleep(1500);
      const { answer } = await ask({ do: 'wait', code: room.code, key: room.key }).catch((e) => { if (navigator.onLine && i > 3) throw e; return {}; });
      if (mine !== round) return;
      if (answer) {
        say('Found them! Linking…');
        await finish(answer);
        return patience(mine);
      }
    }
    if (mine === round) say('Nobody joined in ten minutes. Close this and host again.');
  } catch (error) {
    if (mine === round) say(navigator.onLine ? error.message : 'No internet here. Close this and choose “Link by camera”.');
  }
}

async function lookNear() {
  const mine = ++round;
  host = false;
  open('join');
  $('join-code').value = '';
  $('near').replaceChildren();
  $('near-title').textContent = 'Looking for games near you…';
  while (mine === round) {
    try {
      const { games } = await ask({});
      if (mine !== round) return;
      $('near-title').textContent = games.length ? 'Games near you:' : 'No games near you yet. Ask your friend to tap “Host a game”.';
      $('near').replaceChildren(...games.map((code) => {
        const b = Object.assign(document.createElement('button'), { type: 'button', className: 'plate gold', textContent: code });
        b.onclick = () => join(code);
        return b;
      }));
    } catch {
      $('near-title').textContent = navigator.onLine ? 'The game server is not answering.' : 'No internet here. Go back and choose “Link by camera”.';
    }
    await sleep(3000);
  }
}

async function join(code) {
  code = String(code).toUpperCase().trim();
  const mine = ++round;
  host = false;
  room.camera = false;
  open('join');
  $('join-code').value = code;
  if (!/^[A-Z]{4}$/.test(code)) return say('A code is four letters.');
  say(`Joining ${code}…`);
  try {
    const { offer } = await ask({ do: 'look', code });
    if (mine !== round) return;
    Object.assign(room, { code, key: '', offer });
    const answer = await makeAnswer(offer);
    if (mine !== round) return;
    await ask({ do: 'join', code, answer });
    say('Linking…');
    patience(mine);
  } catch (error) {
    if (mine === round) say(error.message);
  }
}

// The host's phone makes a fresh note after a break; wait for it, then join again.
async function rejoin() {
  const mine = ++round;
  open('join');
  $('join-code').value = room.code;
  say(`Looking for ${room.code} again…`);
  while (mine === round) {
    const { offer } = await ask({ do: 'look', code: room.code }).catch(() => ({}));
    if (mine === round && offer && offer !== room.offer) return join(room.code);
    await sleep(1500);
  }
}

// ---------------------------------------------------------------- without internet: two squares

// Asking for the camera first matters: phones only share a usable network address once it is allowed.
async function camera() {
  if (stream?.active) return stream;
  if (!navigator.mediaDevices) throw new Error('This browser has no camera access.');
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } });
  } catch {
    throw new Error('Scrapball needs the camera to read the square. Allow it and try again.');
  }
  return stream;
}

function stopCamera(next) {
  if (next === 'show' || next === 'offline') return; // still needed for the next step
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
}

async function offlineHost() {
  const mine = ++round;
  host = true;
  room.camera = true;
  open('offline');
  say('Setting up…');
  try {
    await camera();
    const offer = await makeOffer();
    if (mine !== round) return;
    open('show');
    square($('show-square'), offer);
    $('show-text').textContent = 'Hold this up to the other phone. When it shows a square of its own, read it.';
    $('show-next').hidden = false;
    $('show-next').onclick = async () => {
      const answer = await scan('answer', mine);
      if (!answer) return;
      say('Linking…');
      await finish(answer).catch((e) => say(e.message));
      patience(mine);
    };
  } catch (error) {
    if (mine === round) say(error.message);
  }
}

async function offlineJoin() {
  const mine = ++round;
  host = false;
  room.camera = true;
  open('offline');
  try {
    await camera();
    const offer = await scan('offer', mine);
    if (!offer) return;
    say('Got it…');
    const answer = await makeAnswer(offer);
    if (mine !== round) return;
    open('show');
    square($('show-square'), answer);
    $('show-text').textContent = 'Now let the host’s phone read this one. The game starts by itself.';
    $('show-next').hidden = true;
  } catch (error) {
    if (mine === round) say(error.message);
  }
}

// Watches the camera until it sees a square of the right kind. "join" also accepts a join link.
async function scan(kind, mine) {
  open('scan');
  const video = $('camera');
  video.srcObject = await camera();
  await video.play();
  const read = await reader();
  while (mine === round && box.open) {
    for (const text of await read(video)) {
      try {
        if (kind === 'link') {
          const code = new URL(text).searchParams.get('join');
          if (code) return code;
        } else {
          unpack(text, kind);
          navigator.vibrate?.(40);
          return text;
        }
      } catch { say('That is not the right square.'); }
    }
    await sleep(120);
  }
  return null;
}

async function reader() {
  if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code')) {
    const detector = new BarcodeDetector({ formats: ['qr_code'] });
    return async (video) => (await detector.detect(video)).map((found) => found.rawValue);
  }
  const { default: jsQR } = await import('jsqr');
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d', { willReadFrequently: true });
  return async (video) => {
    if (!video.videoWidth) return [];
    const k = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = video.videoWidth * k;
    canvas.height = video.videoHeight * k;
    g.drawImage(video, 0, 0, canvas.width, canvas.height);
    const found = jsQR(g.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
    return found?.data ? [found.data] : [];
  };
}

async function square(canvas, text) {
  const { default: qrcode } = await import('qrcode-generator');
  const qr = qrcode(0, 'L');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount(), quiet = 3, dot = 8;
  canvas.width = canvas.height = (n + quiet * 2) * dot;
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = '#1b211c';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) g.fillRect((x + quiet) * dot, (y + quiet) * dot, dot, dot);
  canvas.dataset.text = text;
}

// ---------------------------------------------------------------- buttons

$('do-host').onclick = () => { room = { code: '', key: '', offer: '', camera: false }; hostGame(); };
$('do-join').onclick = lookNear;
$('do-offline').onclick = () => { round++; open('offline'); };
$('off-host').onclick = offlineHost;
$('off-join').onclick = offlineJoin;
$('do-scan').onclick = async () => {
  const mine = ++round;
  try {
    const code = await scan('link', mine);
    if (code) join(code);
  } catch (error) { open('join'); say(error.message); }
};
$('join-form').onsubmit = (event) => { event.preventDefault(); join($('join-code').value); };
$('bush-close').onclick = cancel;
box.addEventListener('cancel', (event) => { event.preventDefault(); cancel(); });
