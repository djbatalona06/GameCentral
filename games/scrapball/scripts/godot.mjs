// Fetches the exact Godot version this game is pinned to, plus ONLY the web template
// (about 9 MB) out of the 1 GB+ official template pack, using HTTP range requests.
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { inflateRawSync } from 'node:zlib';

export const VERSION = '4.8';
const TOOLS = resolve(import.meta.dirname, '../.godot-tools');
const BASE = `https://github.com/godotengine/godot/releases/download/${VERSION}-stable/Godot_v${VERSION}-stable`;
export const GODOT = join(TOOLS, `Godot_v${VERSION}-stable_linux.x86_64`);
export const TEMPLATE = join(TOOLS, 'web_nothreads_release.zip');

const curl = (url, ...args) =>
  execFileSync('curl', ['-sfL', '--retry', '4', ...args, url], { maxBuffer: 1 << 28 });

// Finds one file inside a remote zip: read the index at the end, then just that file's bytes.
function fromRemoteZip(url, wanted) {
  const size = Number(curl(url, '-I').toString().match(/content-length: (\d+)/gi).at(-1).split(' ')[1]);
  const tail = curl(url, '-r', `${size - 65600}-${size - 1}`);
  const eocd = tail.lastIndexOf(Buffer.from('PK\x05\x06'));
  if (eocd < 0) throw new Error('No zip index found');
  const dir = curl(url, '-r', `${tail.readUInt32LE(eocd + 16)}-${tail.readUInt32LE(eocd + 16) + tail.readUInt32LE(eocd + 12) - 1}`);
  for (let p = 0; p < dir.length; ) {
    const nameLen = dir.readUInt16LE(p + 28);
    const name = dir.toString('utf8', p + 46, p + 46 + nameLen);
    if (name.endsWith(wanted)) {
      const packed = dir.readUInt32LE(p + 20);
      const at = dir.readUInt32LE(p + 42);
      const raw = curl(url, '-r', `${at}-${at + 30 + 1024 + packed}`);
      const start = 30 + raw.readUInt16LE(26) + raw.readUInt16LE(28);
      const body = raw.subarray(start, start + packed);
      return dir.readUInt16LE(p + 10) === 8 ? inflateRawSync(body) : body;
    }
    p += 46 + nameLen + dir.readUInt16LE(p + 30) + dir.readUInt16LE(p + 32);
  }
  throw new Error(`${wanted} is not in ${url}`);
}

export function ensureGodot() {
  mkdirSync(TOOLS, { recursive: true });
  if (!existsSync(GODOT)) {
    console.log(`Getting Godot ${VERSION}…`);
    writeFileSync(GODOT, fromRemoteZip(`${BASE}_linux.x86_64.zip`, 'linux.x86_64'));
    chmodSync(GODOT, 0o755);
  }
  if (!existsSync(TEMPLATE)) {
    console.log('Getting the web template…');
    writeFileSync(TEMPLATE, fromRemoteZip(`${BASE}_export_templates.tpz`, 'web_nothreads_release.zip'));
  }
  return GODOT;
}

if (process.argv[1] === import.meta.filename) console.log(ensureGodot());
