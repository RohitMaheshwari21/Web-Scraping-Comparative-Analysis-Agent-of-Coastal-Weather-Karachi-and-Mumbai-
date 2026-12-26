import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { comparison } from './lib/route.js';

const assets = { '/areas.js': ['areas.js','text/javascript'], '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'],
  '/style.css': ['style.css', 'text/css'] };

try {
  process.loadEnvFile('.env.local');
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  if (url.pathname === '/api/comparison') {
    const { status, body } = await comparison(url);
    response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
    return;
  }
  const asset = assets[url.pathname];
  if (!asset) return response.writeHead(404).end();
  const body = await readFile(new URL('./public/' + asset[0], import.meta.url));
  response.writeHead(200, { 'Content-Type': asset[1] + '; charset=utf-8' }).end(body);
}).listen(process.env.PORT || 3000, () => console.log('http://localhost:' + (process.env.PORT || 3000)));

