// A small web server for the tools: it serves one folder, to this machine only.
// serve(folder, port, seen) -> the server. seen(path, size) is called for every file asked for; size is -1 when the
// file is not there. Nothing outside the folder is ever read, whatever the address says.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.mp4': 'video/mp4', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.json': 'application/json', '.jpg': 'image/jpeg' };

export function serve(folder, port, seen = () => {}) {
  const base = resolve(folder);
  const no = (res, code) => { res.writeHead(code); res.end('not found'); };
  return createServer(async (req, res) => {
    let path;
    try { path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch { return no(res, 400); }
    if (path.endsWith('/')) path += 'index.html';
    const file = resolve(base, '.' + path);
    if (!file.startsWith(base + sep)) return no(res, 404);          // an address that climbs out of the folder
    try {
      const body = await readFile(file);
      seen(path, body.length);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch { seen(path, -1); no(res, 404); }
  }).listen(port, '127.0.0.1');                                      // this machine only, not the network
}
