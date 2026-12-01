import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

const html = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8');
const entry = html.match(/<script\b[^>]*src="\.\/assets\/(index-[^"/]+\.js)"/)?.[1];
if (!entry) throw new Error('Could not identify the production entry bundle');
const bytes = gzipSync(await readFile(new URL(`../dist/assets/${entry}`, import.meta.url))).length;
if (bytes >= 120_000) throw new Error(`${entry} exceeded the 120 kB gzip budget: ${bytes} bytes`);
if (/<link\b[^>]*href="[^"\n]*app-(cooking|decor-panel|photo|island-map|economy-panel|farm-panel)-/.test(html)) {
  throw new Error('An on-demand island panel was preloaded');
}
console.log(`Entry budget passed: ${entry}, ${(bytes / 1000).toFixed(2)} kB gzip (< 120 kB).`);
