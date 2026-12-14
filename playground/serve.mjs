import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

// Serve just the built example files, including direct links to clean scenes.
const root = new URL('./dist/playground/browser/', import.meta.url);
await readFile(new URL('index.html', root)).catch(() => {
  throw new Error('Build the examples with npm run build:playground first');
});
const types = { js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', html: 'text/html' };
createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  const file = /^\/(?:capture\/)?(?:inbox|rover)?$/.test(path) ? 'index.html' : path.slice(1);
  if (!/^(?:recipes\/)?[\w.-]+\.(?:m?js|css|html)$/.test(file)) return res.writeHead(404).end();
  try {
    const content = await readFile(new URL(file, root));
    res.setHeader('Content-Type', types[file.split('.').pop()] + '; charset=utf-8');
    res.end(content);
  } catch {
    res.writeHead(404).end();
  }
}).listen(Number(process.env.PLAYGROUND_PORT || 4239), '127.0.0.1');
