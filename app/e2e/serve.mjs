// Tiny static server for the exported website (single-page app: unknown paths return index.html).
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { readFileSync } from 'node:fs';
// Use the SAME security headers the live site uses (render.yaml is the single source of truth).
const HEADERS = {};
{ const y = readFileSync(new URL('../../render.yaml', import.meta.url), 'utf8'); const re = /name: (\S+)\n\s+value: (.+)/g; let m;
  while ((m = re.exec(y))) HEADERS[m[1]] = m[2].replace(/^"|"$/g, ''); }
const KEEP = HEADERS['Cache-Control']; delete HEADERS['Cache-Control'];          // only for /_expo/static
const ROOT = process.argv[2], PORT = Number(process.argv[3] || 8099);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ttf': 'font/ttf', '.ico': 'image/x-icon', '.svg': 'image/svg+xml' };
createServer(async (req, res) => {
  const path = normalize(decodeURIComponent((req.url ?? '/').split('?')[0])).replace(/^(\.\.[/\\])+/, '');
  let file = join(ROOT, path);
  try { if (!(await stat(file)).isFile()) throw 0; } catch { file = join(ROOT, 'index.html'); }
  try { res.writeHead(200, { ...HEADERS, ...(path.startsWith('/_expo/static/') && KEEP ? { 'cache-control': KEEP } : {}), 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }); res.end(await readFile(file)); }
  catch { res.writeHead(404); res.end(); }
}).listen(PORT, '127.0.0.1');
