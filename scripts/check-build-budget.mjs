import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

const html = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8');
const entry = html.match(/<script\b[^>]*src="\.\/assets\/(index-[^"/]+\.js)"/)?.[1];
if (!entry) throw new Error('Could not identify the production entry bundle');
const bytes = gzipSync(await readFile(new URL(`../dist/assets/${entry}`, import.meta.url))).length;
const PC_ENTRY_BUDGET_BYTES = 250_000;
if (bytes >= PC_ENTRY_BUDGET_BYTES) throw new Error(`${entry} exceeded the 250 kB PC gzip budget: ${bytes} bytes`);
if (/<link\b[^>]*href="[^"\n]*app-(cooking|decor-panel|photo|island-map|economy-panel|farm-panel|home-decor)-/.test(html)) {
  throw new Error('An on-demand island panel was preloaded');
}
console.log(`PC Entry budget passed: ${entry}, ${(bytes / 1000).toFixed(2)} kB gzip (< 250 kB).`);
