// Self-check: helpers, then every rendered SVG and README reference.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { percentages, streaks } from './util.mjs';

const days = (...counts) => counts.map((count, i) => ({ date: `d${i}`, count }));
let s = streaks(days(1, 1, 1, 0, 1, 1, 0));
assert.equal(s.longest.length, 3);
assert.equal(s.current.length, 2, 'an empty today keeps the streak');
assert.equal(streaks(days(1, 0, 0)).current.length, 0);
assert.equal(streaks(days(0, 0)).longest.length, 0);
assert.equal(percentages([1, 1, 1].map((size) => ({ size }))).reduce((a, l) => a + l.percent, 0), 100);
assert.deepEqual(percentages([]), []);

const dir = new URL('cards/', import.meta.url);
const files = (await readdir(dir)).filter((f) => f.endsWith('.svg'));
for (const file of files) {
  const svg = await readFile(new URL(file, dir));
  await sharp(svg).raw().toBuffer(); // throws on malformed XML
  const text = svg.toString();
  assert.ok(!/<script|<foreignObject|:hover|\son\w+=|href=|url\((?!#|data:)/.test(text), `${file}: script, hover or outside file`);
  assert.ok(!/NaN|undefined/.test(text.replace(/base64,[^)]+/g, '')), `${file}: NaN or undefined`);
}
const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');
for (const [, path] of readme.matchAll(/(?:src|srcset)="(profile\/[^"]+)"/g)) await readFile(new URL('../' + path, import.meta.url));
console.log(`OK: ${files.length} SVGs valid, README references exist.`);
