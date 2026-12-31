// A small static file server for site/, used by `npm start` and by the browser tests.
// Python's http.server drops connections under the page's many parallel requests.
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const SITE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'site');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

// The file a request path names, or null when it would leave the root.
export function resolveInside(root, urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const file = resolve(join(root, normalize('.' + sep + decoded)));
  return file === root || file.startsWith(root + sep) ? file : null;
}

function send(response, status, body, headers = {}) {
  response.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', ...headers });
  response.end(body);
}

async function fileFor(root, urlPath) {
  const file = resolveInside(root, urlPath);
  if (!file) return null;
  const info = await stat(file).catch(() => null);
  if (info?.isDirectory()) {
    const index = join(file, 'index.html');
    return (await stat(index).catch(() => null)) ? index : null;
  }
  return info ? file : null;
}

export function createSiteServer(root = SITE_ROOT) {
  const base = resolve(root);
  return createServer(async (request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      send(response, 405, 'Method not allowed', { allow: 'GET, HEAD' });
      return;
    }
    const { pathname } = new URL(request.url, 'http://localhost');
    if (resolveInside(base, pathname) === null) {
      send(response, 400, 'Bad request');
      return;
    }
    const file = await fileFor(base, pathname);
    if (!file) {
      send(response, 404, 'Not found');
      return;
    }
    response.writeHead(200, {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
      'cache-control': 'no-cache',
    });
    if (request.method === 'HEAD') response.end();
    else
      createReadStream(file)
        .on('error', () => response.destroy())
        .pipe(response);
  });
}

// Resolves to { url, close } once the server listens. Port 0 picks a free one.
export function startServer({ root = SITE_ROOT, port = 0, host = '127.0.0.1' } = {}) {
  const server = createSiteServer(root);
  return new Promise((resolveStart, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      const { port: actual } = server.address();
      resolveStart({
        url: `http://${host}:${actual}/`,
        close: () =>
          new Promise((done) => {
            server.close(() => done());
            server.closeAllConnections();
          }),
      });
    });
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const port = Number(process.env.PORT) || 8000;
  const { url } = await startServer({ port });
  console.log(`Serving ${SITE_ROOT}\n${url}`);
}
