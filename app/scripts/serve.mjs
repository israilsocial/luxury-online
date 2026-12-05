import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';

const root = resolve('dist');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8' };
const host = process.env.GAME_HOST ?? '127.0.0.1';
const port = Number(process.env.GAME_PORT ?? '43917');
createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = resolve(root, '.' + path + (extname(path) ? '' : '/index.html'));
    const type = types[extname(file)];
    if (!file.startsWith(root + sep) || !type) throw Error();
    if (path !== '/' && !extname(path) && !path.endsWith('/')) {
      res.writeHead(308, { Location: path + '/' }).end();
      return;
    }
    const bytes = await readFile(file);
    res.writeHead(200, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' }).end(bytes);
  } catch {
    res.writeHead(404).end('Page not found');
  }
}).listen(port, host, () => console.log('Game server listening on ' + host + ':' + port));
