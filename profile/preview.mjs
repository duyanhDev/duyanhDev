// Local preview of README.md in both themes at GitHub's profile README width.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const port = Number(process.env.PORT) || 4173;

async function page(theme) {
  const readme = await readFile(new URL('README.md', root), 'utf8');
  // Force the theme, whatever the OS setting is.
  const html = readme.replace(/<source[^>]*srcset="([^"]+)"><img src="([^"]+)"/g,
    (_, dark, light) => `<img src="${theme === 'dark' ? dark : light}"`);
  const [bg, fg] = theme === 'dark' ? ['#0d1117', '#e6edf3'] : ['#ffffff', '#1f2328'];
  return `<!doctype html><meta charset="utf-8"><title>Preview (${theme})</title>
<style>body{margin:0;padding:24px;background:${bg};color:${fg};font:14px sans-serif}main{width:846px;margin:auto}p{margin:0 0 16px}img{max-width:100%;height:auto}a{color:inherit}</style>
<main><p><a href="/">light</a> · <a href="/dark">dark</a></p>${html}</main>`;
}

createServer(async (req, res) => {
  try {
    const path = req.url.split('?')[0];
    if (path === '/' || path === '/dark') {
      res.writeHead(200, { 'Content-Type': 'text/html' }).end(await page(path === '/' ? 'light' : 'dark'));
    } else if (/^\/profile\/cards\/[\w-]+\.svg$/.test(path)) {
      res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' }).end(await readFile(new URL('.' + path, root)));
    } else res.writeHead(404).end('Not found');
  } catch (e) {
    res.writeHead(500).end(e.message);
  }
}).listen(port, '127.0.0.1', () => console.log(`Preview: http://localhost:${port}/  (dark: http://localhost:${port}/dark)`));
