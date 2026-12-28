import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { Server, createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};
const PUBLISHED = 'https://stescobedo92.github.io';

/**
 * Serves the built site as GitHub Pages does: below a folder, `x.html` for the address `x` even when there is a folder `x`,
 * and 404.html with status 404 for the rest.
 * The feed has the absolute addresses of the public site, so they are changed to this host while it answers.
 */
export function servePages(site: string, folder: string, port: number): Promise<Server> {
  const origin = `http://localhost:${port}`;
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url ?? '/', origin);
    let file = pathname.startsWith(folder) ? normalize(join(site, decodeURIComponent(pathname.slice(folder.length)))) : '';
    if (existsSync(`${file}.html`)) file += '.html';
    else if (file && existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    const found = file.startsWith(site + sep) && existsSync(file);
    if (!found) file = join(site, '404.html');
    response.writeHead(found ? 200 : 404, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
    if (extname(file) === '.json') response.end(readFileSync(file, 'utf8').replaceAll(PUBLISHED, origin));
    else createReadStream(file).pipe(response);
  });
  return new Promise((ready) => server.listen(port, () => ready(server)));
}
