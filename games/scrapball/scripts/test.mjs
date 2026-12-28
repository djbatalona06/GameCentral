// Runs every rule test side by side and fails if any of them does.
import { spawn } from 'node:child_process';
import { ensureGodot } from './godot.mjs';

const godot = ensureGodot();
const root = new URL('..', import.meta.url).pathname;
const run = (bin, args) => new Promise((ok) => {
  const p = spawn(bin, args, { cwd: root });
  let text = '';
  p.stdout.on('data', (d) => { text += d; });
  p.stderr.on('data', (d) => { text += d; });
  p.on('close', (code) => ok({ code, text }));
});

const { text: imported } = await run(godot, ['--headless', '--import']);
if (/SCRIPT ERROR/.test(imported)) { console.log(`FAIL a script does not compile\n${imported}`); process.exit(1); }
const suites = [['rules_test'], ['live_test'], ['app_test'], ['career_test'], ...[0, 1, 2, 3].map((n) => ['season_test', String(n)])];
const jobs = suites.map((s) => [s.join(' '), godot, ['--headless', '-s', 'tests/run.gd', '--', ...s]]);
jobs.push(['the whole game opens', godot, ['--headless', '--quit-after', '5']]); // catches a script that does not compile
jobs.push(['bush server and notes', process.execPath, ['--test', 'tests/bush.test.mjs']]);
const results = await Promise.all(jobs.map(async ([name, bin, args]) => ({ name, ...(await run(bin, args)) })));
for (const { name, code, text } of results) {
  const bad = code !== 0 || /SCRIPT ERROR/.test(text);
  console.log(`${bad ? 'FAIL' : 'ok  '} ${name}: ${text.match(/\d+ checks passed.*/)?.[0] ?? text.match(/# pass \d+/)?.[0] ?? ''}`);
  if (bad) { console.log(text); process.exitCode = 1; }
}

// Is either dugout favoured? Judged on every simulated game together.
const seasons = results.map((r) => /home won (\d+) of (\d+)/.exec(r.text)).filter(Boolean);
const share = seasons.reduce((n, m) => n + Number(m[1]), 0) / seasons.reduce((n, m) => n + Number(m[2]), 0);
const fair = share > 0.4 && share < 0.6;
console.log(`${fair ? 'ok  ' : 'FAIL'} the home side wins ${(share * 100).toFixed(0)}% of simulated games`);
if (!fair) process.exitCode = 1;
