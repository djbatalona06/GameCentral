// A small copy of what Vercel does: serves dist/ with the headers from vercel.json, plus api/bush.
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { createGzip } from 'node:zlib';
import * as bush from '../api/bush.js';

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
const rules = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8')).headers.map((r) => [new RegExp(`^${r.source}$`), r.headers]);
const kinds = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.mp3': 'audio/mpeg', '.webp': 'image/webp', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };

// change: lets a test pretend a new version was published.
export function serve(port = 4180, change = (path, text) => text) {
  const server = createServer(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://x');
    for (const [match, headers] of rules) if (match.test(pathname)) for (const h of headers) res.setHeader(h.key, h.value);
    if (pathname === '/api/bush') {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = req.method === 'POST' ? Buffer.concat(chunks) : undefined;
      const headers = { 'x-real-ip': req.headers['x-test-ip'] ?? req.socket.remoteAddress };
      const answer = bush[req.method] ? await bush[req.method](new Request(`http://x${req.url}`, { method: req.method, body, headers })) : new Response(null, { status: 405 });
      res.writeHead(answer.status, Object.fromEntries(answer.headers));
      return res.end(await answer.text());
    }
    const file = join(dist, pathname === '/' ? 'index.html' : decodeURIComponent(pathname));
    if (!file.startsWith(dist + sep) || !existsSync(file) || !statSync(file).isFile()) return res.writeHead(404).end();
    if (pathname === '/sw.js') return res.setHeader('content-type', kinds['.js']).end(change(pathname, readFileSync(file, 'utf8')));
    res.setHeader('content-type', kinds[extname(file)] ?? 'application/octet-stream');
    if (!/\.(png|webp|mp3|woff2)$/.test(file) && /gzip/.test(req.headers['accept-encoding'] ?? '')) {
      res.setHeader('content-encoding', 'gzip');
      return createReadStream(file).pipe(createGzip({ level: 1 })).pipe(res);
    }
    createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(port, () => ok(server)));
}

if (process.argv[1] === import.meta.filename) {
  const port = Number(process.env.PORT) || 4180;
  await serve(port);
  console.log(`Scrapball is at http://localhost:${port}`);
}
