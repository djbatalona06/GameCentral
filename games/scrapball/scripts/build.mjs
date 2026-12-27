// Builds the website into dist/: exports the game with Godot, then adds the page, icons and offline worker.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { ensureGodot } from './godot.mjs';

const root = resolve(import.meta.dirname, '..');
const at = (...p) => join(root, ...p);
const out = at('build');
const dist = at('dist');
const godot = ensureGodot();
const run = (...args) => {
  const text = execFileSync(godot, ['--headless', '--path', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26 });
  if (/SCRIPT ERROR|Parse Error/.test(text)) throw new Error(text);
};

for (const dir of [out, dist]) { rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, '.gdignore'), ''); }
console.log('Importing art and sound…');
run('--import');
console.log('Exporting…');
run('--export-release', 'Web', join(out, 'index.html'));

// The big files get their contents in their names, so phones only download what really changed.
mkdirSync(join(dist, 'play'));
const print = (data) => createHash('sha256').update(data).digest('hex').slice(0, 10);
const engineFiles = readdirSync(out).filter((f) => /^index\.(js|wasm|audio.*\.js)$/.test(f));
const engine = `play/engine-${print(Buffer.concat(engineFiles.map((f) => readFileSync(join(out, f)))))}`;
for (const f of engineFiles) cpSync(join(out, f), join(dist, f.replace('index', engine)));
const pack = `play/game-${print(readFileSync(join(out, 'index.pck')))}.pck`;
cpSync(join(out, 'index.pck'), join(dist, pack));

let page = readFileSync(join(out, 'index.html'), 'utf8');
page = page.replace(/(<script type="application\/json" id="game-config">)(.*?)(<\/script>)/s, (_, a, json, b) => {
  const config = JSON.parse(json);
  const size = config.fileSizes;
  Object.assign(config, { executable: engine, mainPack: pack, fileSizes: { [`${engine}.wasm`]: size['index.wasm'], [pack]: size['index.pck'] } });
  return a + JSON.stringify(config) + b;
}).replace('src="index.js"', `src="${engine}.js"`);
if (!page.includes(`src="${engine}.js"`) || page.includes('$GODOT')) throw new Error('The page template did not fill in');
writeFileSync(join(dist, 'index.html'), page);

cpSync(at('web'), dist, { recursive: true, filter: (f) => !['index.html', 'sw.js', '.gdignore'].includes(relative(at('web'), f)) });
mkdirSync(join(dist, 'fonts'));
for (const f of readdirSync(at('assets/fonts'))) if (f.endsWith('.woff2')) cpSync(at('assets/fonts', f), join(dist, 'fonts', f));
mkdirSync(join(dist, 'vendor'));
cpSync(at('node_modules/qrcode-generator/dist/qrcode.mjs'), join(dist, 'vendor/qrcode.js'));
writeFileSync(join(dist, 'vendor/jsqr.js'), `const module = { exports: {} }, exports = module.exports;\n${readFileSync(at('node_modules/jsqr/dist/jsQR.js'), 'utf8')}\nexport default module.exports;\n`);

const notices = { 'Alfa Slab One': at('assets/fonts/alfa-slab-one-OFL.txt'), 'Barlow Condensed': at('assets/fonts/barlow-condensed-OFL.txt'), jsQR: at('node_modules/jsqr/LICENSE') };
appendFileSync(join(dist, 'licences.txt'), Object.entries(notices).map(([name, file]) => `==== ${name} ====\n${readFileSync(file, 'utf8')}\n`).join('\n'));

const files = readdirSync(dist, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && f.name !== '.gdignore').map((f) => relative(dist, join(f.parentPath, f.name))).sort();
const build = print(Buffer.concat(files.map((f) => readFileSync(join(dist, f)))));
writeFileSync(join(dist, 'sw.js'), readFileSync(at('web/sw.js'), 'utf8').replace('__BUILD__', build).replace("['__FILES__']", JSON.stringify(files, null, 2)));

const packed = files.reduce((n, f) => n + Math.min(statSync(join(dist, f)).size, gzipSync(readFileSync(join(dist, f))).length), 0) / 1e6;
console.log(`Built ${build}: ${files.length} files, ${packed.toFixed(1)} MB to download`);
if (packed > 25) throw new Error('Over the 25 MB budget');
