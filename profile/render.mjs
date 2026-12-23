// Draws every card (light + dark) into profile/cards/ and writes README.md.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import * as simpleIcons from 'simple-icons';
import subsetFont from 'subset-font';
import { percentages, streaks } from './util.mjs';

const here = (p) => new URL(p, import.meta.url);
const config = JSON.parse(await readFile(here('config.json'), 'utf8'));
const THEMES = ['light', 'dark'];

// ---------- data ----------
function sampleData() {
  let seed = 7;
  const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const start = Date.UTC(2025, 0, 5);
  const days = Array.from({ length: 365 }, (_, i) => {
    const count = rand() < 0.35 && !(i > 200 && i < 224) ? 0 : Math.ceil(rand() * 9);
    return { date: new Date(start + i * 864e5).toISOString().slice(0, 10), count, level: Math.ceil(count / 2.3) };
  });
  return {
    sample: true, commits: 420, pullRequests: 36, issues: 12, stars: 8, repos: 24, followers: 15, days,
    total: days.reduce((s, d) => s + d.count, 0),
    languages: [['JavaScript', '#f1e05a', 46], ['TypeScript', '#3178c6', 28], ['CSS', '#663399', 14], ['HTML', '#e34c26', 9], ['Shell', '#89e051', 3]]
      .map(([name, color, size]) => ({ name, color, size })),
  };
}
const data = await readFile(here('data/github.json'), 'utf8').then(JSON.parse, (e) => {
  if (e.code !== 'ENOENT') throw e;
  return sampleData();
});

// ---------- text and fonts ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const clip = (s, max) => ([...s].length > max ? [...s].slice(0, max - 1).join('') + '…' : s);
function wrap(s, width, lines) {
  const out = [''];
  for (const word of s.split(/\s+/)) {
    const next = out.at(-1) ? `${out.at(-1)} ${word}` : word;
    if (next.length <= width || !out.at(-1)) out[out.length - 1] = next;
    else out.push(word);
  }
  if (out.length > lines) out.splice(lines - 1, Infinity, out.slice(lines - 1).join(' '));
  return out.map((l) => clip(l, width));
}

const fontFile = (subset, weight) => readFile(fileURLToPath(import.meta.resolve(
  `@fontsource/jetbrains-mono/files/jetbrains-mono-${subset}-${weight}-normal.woff2`)));
const VIETNAMESE = /[ĂăĐđĨĩŨũƠơƯưẠ-ỹ]/;
async function fontCss(used) {
  let css = '';
  for (const [weight, chars] of Object.entries(used)) {
    for (const [family, subset, test] of [['JBM', 'latin', false], ['JBMv', 'vietnamese', true]]) {
      const text = [...chars].filter((c) => VIETNAMESE.test(c) === test).join('');
      if (!text) continue;
      const font = await subsetFont(await fontFile(subset, weight), text, { targetFormat: 'woff2' });
      css += `@font-face{font-family:${family};font-weight:${weight};src:url(data:font/woff2;base64,${font.toString('base64')}) format("woff2")}`;
    }
  }
  return css;
}

// ---------- card shell ----------
const n2 = (n) => Math.round(n * 100) / 100;

/** `draw(card)` returns the SVG body. Animations: see KEYFRAMES; the unanimated state is the finished card. */
async function makeCard(theme, { width, height, loop, label, sample }, draw) {
  const c = config.colors[theme];
  const used = {};
  const card = {
    theme, width, height, c,
    text(x, y, value, { size = 22, fill = c.text, bold = false, anchor = 'start', cls = '', style = '' } = {}) {
      const s = String(value).normalize('NFC');
      const weight = bold ? 700 : 400;
      used[weight] ??= new Set();
      for (const ch of s) used[weight].add(ch);
      return `<text x="${n2(x)}" y="${n2(y)}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}"${cls ? ` class="${cls}"` : ''}${style ? ` style="${style}"` : ''}>${esc(s)}</text>`;
    },
    /** A rounded square. `delay` (seconds) makes it animate. */
    square(x, y, size, fill, delay, cls = 'pop', extra = '') {
      const anim = delay == null ? '' : ` class="${cls}" style="animation-delay:${n2(delay)}s"`;
      return `<rect x="${n2(x)}" y="${n2(y)}" width="${n2(size)}" height="${n2(size)}" rx="${n2(size * 0.22)}" fill="${fill}"${anim}${extra}/>`;
    },
    group: (delay, body, cls = 'fade') => `<g class="${cls}" style="animation-delay:${n2(delay)}s">${body}</g>`,
  };
  let body = draw(card);
  if (sample) body += card.text(width - 20, height - 14, 'Sample data', { size: 18, fill: c.muted, anchor: 'end' });
  const css = await fontCss(used);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(label)}">
<title>${esc(label)}</title>
<style>${css}
text{font-family:JBM,JBMv,ui-monospace,monospace;white-space:pre}
.pop,.fade,.drop,.flip,.grow,.draw,.noise,.sweep,.type{animation-duration:${loop}s;animation-iteration-count:infinite;animation-fill-mode:backwards}
.pop,.flip,.drop{transform-box:fill-box;transform-origin:center}
.pop{animation-name:pop}.fade{animation-name:fade}.drop{animation-name:drop}.flip{animation-name:flip}
.grow{animation-name:grow;transform-box:fill-box;transform-origin:left}
.draw{animation-name:draw;stroke-dasharray:1 1}
.noise{animation-name:noise;opacity:.22}
.sweep{animation-name:sweep;opacity:0}
.type{animation-name:type;transform-box:fill-box;transform-origin:right;transform:scaleX(0)}
@keyframes pop{0%{opacity:0;transform:scale(.2)}3%{opacity:1;transform:scale(1.15)}5%,90%{opacity:1;transform:none}94%,100%{opacity:0;transform:scale(.2)}}
@keyframes fade{0%{opacity:0}4%,90%{opacity:1}94%,100%{opacity:0}}
@keyframes drop{0%{opacity:0;transform:translateY(-60px)}5%{opacity:1;transform:translateY(4px)}7%,90%{opacity:1;transform:none}94%,100%{opacity:0}}
@keyframes flip{0%{opacity:0;transform:scaleX(0)}6%,90%{opacity:1;transform:none}94%,100%{opacity:0;transform:scaleX(0)}}
@keyframes grow{0%{transform:scaleX(0)}14%,90%{opacity:1;transform:none}94%,100%{opacity:0}}
@keyframes draw{0%{stroke-dashoffset:1}22%,90%{stroke-dashoffset:0;opacity:1}94%,100%{opacity:0}}
@keyframes noise{0%{opacity:0}4%,16%{opacity:1}26%,90%{opacity:.22}94%,100%{opacity:0}}
@keyframes sweep{0%,30%{opacity:0;transform:translateX(0)}32%{opacity:1}46%{opacity:1;transform:translateX(var(--to))}48%,100%{opacity:0;transform:translateX(var(--to))}}
@keyframes type{0%{transform:scaleX(1)}14%,90%{transform:scaleX(0)}95%,100%{transform:scaleX(1)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style>
<rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="18" fill="${c.card}" stroke="${c.border}" stroke-width="2"/>
${body}
</svg>
`;
}

// ---------- icons ----------
const LINE_ICONS = {
  linkedin: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 11v6M8 7.5v.5M12 17v-6M12 13.5c0-3.5 5-3.5 5 0V17"/>',
  email: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
  default: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m10 9-3 3 3 3M14 9l3 3-3 3"/>',
};
const ALIASES = { html: 'html5', nodejs: 'nodedotjs', vuejs: 'vuedotjs', nextjs: 'nextdotjs' };
const norm = (s) => s.toLowerCase().replace(/\./g, 'dot').replace(/[^a-z0-9+#]/g, '');
function icon(name, x, y, size, color) {
  const key = norm(name);
  const found = Object.values(simpleIcons).find((i) => i.slug === (ALIASES[key] ?? key) || norm(i.title) === key);
  const place = `translate(${n2(x)} ${n2(y)}) scale(${n2(size / 24)})`;
  return found
    ? `<path transform="${place}" fill="${color}" d="${found.path}"/>`
    : `<g transform="${place}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${LINE_ICONS[key] ?? LINE_ICONS.default}</g>`;
}

const mix = (a, b, t) => '#' + [1, 3, 5].map((i) =>
  Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
/** 7 shades across the 4 filled ramp colours, ordered lightest-on-light-card to strongest. */
const shades = (ramp) => Array.from({ length: 7 }, (_, i) => {
  const p = 1 + i / 2;
  return mix(ramp[Math.floor(p)], ramp[Math.min(Math.ceil(p), 4)], p % 1);
});

// ---------- photo ----------
async function faceGrid() {
  const { file, crop, outline } = config.photo;
  const image = sharp(fileURLToPath(here(file))).rotate();
  const meta = await image.metadata();
  const side = Math.min(meta.width, meta.height);
  const box = crop ?? { left: (meta.width - side) >> 1, top: (meta.height - side) >> 1, size: side };
  const gray = await image.extract({ left: box.left, top: box.top, width: box.size, height: box.size })
    .resize(40, 40).sharpen().flatten({ background: '#fff' }).greyscale().raw().toBuffer({ resolveWithObject: true });
  const px = (i) => gray.data[i * gray.info.channels];

  let inside;
  if (outline) {
    // Busy background: keep only what is inside the traced outline (original photo pixels).
    const points = outline.map(([x, y]) => `${(x - box.left) * 40 / box.size},${(y - box.top) * 40 / box.size}`).join(' ');
    const mask = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40"/><polygon points="${points}" fill="#fff"/></svg>`))
      .greyscale().raw().toBuffer({ resolveWithObject: true });
    inside = (i) => mask.data[i * mask.info.channels] > 127;
  } else {
    // Plain background: everything close to the top corners' brightness is empty.
    const bg = (px(0) + px(39)) / 2;
    inside = (i) => Math.abs(px(i) - bg) > 28;
  }
  const values = [...Array(1600).keys()].filter(inside).map(px).sort((a, b) => a - b);
  const lo = values[Math.floor(values.length * 0.03)];
  const hi = values[Math.floor(values.length * 0.97)];
  return [...Array(1600).keys()].map((i) =>
    inside(i) ? Math.round(Math.min(1, Math.max(0, (px(i) - lo) / (hi - lo || 1))) * 6) : null);
}

// ---------- 5x7 pixel font ----------
const GLYPHS = Object.fromEntries(`A:01110,10001,10001,11111,10001,10001,10001 B:11110,10001,10001,11110,10001,10001,11110
C:01110,10001,10000,10000,10000,10001,01110 D:11110,10001,10001,10001,10001,10001,11110 E:11111,10000,10000,11110,10000,10000,11111
F:11111,10000,10000,11110,10000,10000,10000 G:01110,10001,10000,10111,10001,10001,01111 H:10001,10001,10001,11111,10001,10001,10001
I:11111,00100,00100,00100,00100,00100,11111 J:00111,00010,00010,00010,00010,10010,01100 K:10001,10010,10100,11000,10100,10010,10001
L:10000,10000,10000,10000,10000,10000,11111 M:10001,11011,10101,10101,10001,10001,10001 N:10001,11001,10101,10011,10001,10001,10001
O:01110,10001,10001,10001,10001,10001,01110 P:11110,10001,10001,11110,10000,10000,10000 Q:01110,10001,10001,10001,10101,10010,01101
R:11110,10001,10001,11110,10100,10010,10001 S:01111,10000,10000,01110,00001,00001,11110 T:11111,00100,00100,00100,00100,00100,00100
U:10001,10001,10001,10001,10001,10001,01110 V:10001,10001,10001,10001,10001,01010,00100 W:10001,10001,10001,10101,10101,10101,01010
X:10001,10001,01010,00100,01010,10001,10001 Y:10001,10001,01010,00100,00100,00100,00100 Z:11111,00001,00010,00100,01000,10000,11111
0:01110,10001,10011,10101,11001,10001,01110 1:00100,01100,00100,00100,00100,00100,01110 2:01110,10001,00001,00010,00100,01000,11111
3:11110,00001,00001,01110,00001,00001,11110 4:00010,00110,01010,10010,11111,00010,00010 5:11111,10000,11110,00001,00001,10001,01110
6:00110,01000,10000,11110,10001,10001,01110 7:11111,00001,00010,00100,01000,01000,01000 8:01110,10001,10001,01110,10001,10001,01110
9:01110,10001,10001,01111,00001,00010,01100 -:00000,00000,00000,11111,00000,00000,00000`
  .split(/\s+/).map((g) => [g[0], g.slice(2).split(',')]));
GLYPHS[' '] = Array(7).fill('00000');

// ---------- cards ----------
const face = await faceGrid();

const header = (theme) => makeCard(theme, { width: 1280, height: 420, loop: 14, label: `${config.name}, ${config.role}, ${config.location}` }, (k) => {
  const { c } = k;
  const sh = shades(c.ramp);
  let out = '';
  face.forEach((q, i) => {
    const col = i % 40, row = Math.floor(i / 40);
    const x = 30 + col * 9, y = 30 + row * 9;
    // Light card: dark pixels get the strong shade. Dark card: bright pixels do.
    out += k.square(x, y, 8, c.ramp[0]);
    if (q != null) out += k.square(x, y, 8, sh[theme === 'light' ? 6 - q : q], (col + row) * 0.025);
  });

  const name = config.name.normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'D').toUpperCase();
  const letters = [...name].slice(0, 8).map((ch) => GLYPHS[ch] ?? GLYPHS[' ']);
  const cols = Math.max(letters.length * 6 + 1, 37);
  const step = Math.floor(820 / cols), size = step - 3;
  const offset = Math.floor((cols - (letters.length * 6 - 1)) / 2);
  const left = 420 + (830 - cols * step) / 2, top = 60 + (220 - 11 * step) / 2;
  let seed = 11;
  const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  let name_ = '';
  for (let col = 0; col < cols; col++) {
    for (let row = 0; row < 11; row++) {
      const x = left + col * step, y = top + row * step;
      const lc = col - offset;
      const on = lc >= 0 && lc % 6 < 5 && row >= 2 && row < 9 && letters[Math.floor(lc / 6)]?.[row - 2][lc % 6] === '1';
      const level = [0, 0, 0, 0, 1, 1, 2][Math.floor(rand() * 7)];
      out += k.square(x, y, size, c.ramp[0]);
      if (on) name_ += k.square(x, y, size, c.ramp[4], 2.6 + lc * 0.05);
      else if (level) out += k.square(x, y, size, c.ramp[level], (col + row) * 0.03, 'noise');
    }
  }
  out += name_;
  out += `<defs><linearGradient id="light"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><clipPath id="grid"><rect x="${left}" y="${top}" width="${cols * step}" height="${11 * step}"/></clipPath></defs>`;
  out += `<g clip-path="url(#grid)"><rect class="sweep" x="${left - 120}" y="${top}" width="120" height="${11 * step}" fill="url(#light)" style="--to:${cols * step + 120}px"/></g>`;
  out += k.group(3.6, k.text(835, 340, clip(config.role, 52), { size: 26, bold: true, anchor: 'middle' }));
  out += k.group(3.9, k.text(835, 378, clip(config.location, 60), { size: 22, fill: c.muted, anchor: 'middle' }));
  return out;
});

const about = (theme) => {
  const rows = config.about.map((a) => ({
    ...a, hash: createHash('sha1').update(a.message + a.date).digest('hex').slice(0, 7),
  }));
  const height = 110 + rows.length * 64;
  return makeCard(theme, { width: 1280, height, loop: 12, label: 'About: ' + rows.map((r) => `${r.message} (${r.date})`).join('; ') }, (k) => {
    const { c } = k;
    let out = k.text(40, 56, '$ git log --graph', { size: 24, bold: true });
    const y = (i) => 116 + i * 64;
    out += `<path class="draw" pathLength="1" d="M52 ${y(0)}V${y(rows.length - 1)}" stroke="${c.ramp[2]}" stroke-width="4" fill="none"/>`;
    rows.forEach((r, i) => {
      const delay = 0.3 + i * 0.6;
      const head = i === 0 ? '(HEAD -> main)' : '';
      const room = 1240 - 210 - r.date.length * 13.2 - 30 - (head ? head.length * 13.2 + 16 : 0);
      const message = clip(r.message, Math.floor(room / 13.2));
      out += k.square(42, y(i) - 10, 20, c.ramp[i === 0 ? 4 : 3], delay);
      let line = k.text(90, y(i) + 8, r.hash, { fill: c.ramp[3] });
      let x = 210;
      if (head) {
        line += k.text(x, y(i) + 8, head, { fill: c.ramp[theme === 'light' ? 4 : 4], bold: true });
        x += head.length * 13.2 + 16;
      }
      line += k.text(x, y(i) + 8, message) + k.text(1240, y(i) + 8, r.date, { fill: c.muted, anchor: 'end' });
      out += k.group(delay + 0.1, line);
    });
    return out;
  });
};

const stack = (theme) => {
  const tools = config.stack.slice(0, 16);
  const rows = Math.ceil(tools.length / 8);
  return makeCard(theme, { width: 1280, height: 90 + rows * 150, loop: 12, label: 'Stack: ' + tools.join(', ') }, (k) => {
    const { c } = k;
    let out = k.text(40, 54, '$ ls stack/', { size: 24, bold: true });
    tools.forEach((tool, i) => {
      const x = 40 + (i % 8) * 152, y = 80 + Math.floor(i / 8) * 150;
      out += k.group(i * 0.14,
        k.square(x, y, 136, c.ramp[0]) + icon(tool, x + 42, y + 26, 52, c.text)
        + k.text(x + 68, y + 114, clip(tool, 11), { size: 18, anchor: 'middle' }), 'flip');
    });
    return out;
  });
};

const stats = (theme) => makeCard(theme, { width: 630, height: 460, loop: 11, sample: data.sample, label:
  `GitHub stats: ${data.commits} commits in the last year, ${data.pullRequests} pull requests, ${data.issues} issues, ${data.stars} stars, ${data.repos} repositories, ${data.followers} followers` }, (k) => {
  const { c } = k;
  let out = k.text(32, 50, 'Stats', { size: 26, bold: true }) + k.text(598, 50, `${data.followers} followers`, { size: 20, fill: c.muted, anchor: 'end' });
  const towers = [['commits*', data.commits], ['PRs', data.pullRequests], ['issues', data.issues], ['stars', data.stars], ['repos', data.repos]];
  const max = Math.max(...towers.map((t) => t[1]), 1);
  towers.forEach(([name, value], i) => {
    const x = 40 + i * 114;
    const blocks = value ? Math.max(1, Math.round(Math.log(value + 1) / Math.log(max + 1) * 9)) : 0;
    for (let b = 0; b < blocks; b++) {
      for (let col = 0; col < 3; col++) {
        out += k.square(x + col * 31, 366 - b * 31, 28, c.ramp[Math.min(4, 1 + Math.floor(b / 2.3))], i * 0.3 + b * 0.12, 'drop');
      }
    }
    out += k.group(i * 0.3 + blocks * 0.12 + 0.2, k.text(x + 45, 366 - blocks * 31 + 20, value, { size: 24, bold: true, anchor: 'middle' }));
    out += k.text(x + 45, 418, name, { size: 20, fill: c.muted, anchor: 'middle' });
  });
  return out + k.text(32, 80, '*last 12 months · log scale', { size: 18, fill: c.muted });
});

const langs = percentages(data.languages);
const languages = (theme) => makeCard(theme, { width: 630, height: 460, loop: 13, sample: data.sample, label:
  'Languages: ' + (langs.map((l) => `${l.name} ${l.percent}%`).join(', ') || 'none yet') }, (k) => {
  const { c } = k;
  let out = k.text(32, 50, 'Languages', { size: 26, bold: true });
  const cells = langs.flatMap((l) => Array(l.percent).fill(l.color ?? c.muted));
  for (let i = 0; i < 100; i++) {
    const x = 32 + (i % 10) * 34, y = 84 + Math.floor(i / 10) * 34;
    out += k.square(x, y, 30, c.ramp[0]);
    if (cells[i]) out += k.square(x, y, 30, cells[i], i * 0.035);
  }
  langs.forEach((l, i) => {
    const y = 104 + i * 54;
    out += k.group(0.4 + i * 0.4,
      k.square(394, y - 16, 18, l.color ?? c.muted) + k.text(422, y, clip(l.name, 14), { size: 20 })
      + k.text(422, y + 24, `${l.percent}%`, { size: 18, fill: c.muted }));
  });
  if (!langs.length) out += k.text(394, 104, 'No code yet', { size: 20, fill: c.muted });
  return out;
});

const { longest, current } = streaks(data.days);
const day = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const range = (s) => (s.length ? (s.length === 1 ? day(s.start) : `${day(s.start)} – ${day(s.end)}`) : 'no active streak');
const streak = (theme) => makeCard(theme, { width: 1280, height: 300, loop: 14, sample: data.sample, label:
  `${data.total} contributions in the last year. Current streak ${current.length} days. Longest streak ${longest.length} days (${range(longest)}).` }, (k) => {
  const { c } = k;
  let out = k.text(32, 46, 'Contributions, last 12 months', { size: 24, bold: true });
  const offset = data.days.length ? new Date(data.days[0].date + 'T00:00:00Z').getUTCDay() : 0;
  const perDay = Math.min(0.15, 4 / (longest.length || 1));
  let lit = '';
  data.days.forEach((d, i) => {
    const col = Math.floor((i + offset) / 7), row = (i + offset) % 7;
    const x = 32 + col * 16, y = 78 + row * 16;
    out += k.square(x, y, 13, c.ramp[d.level], (col + row) * 0.03);
    const n = i - longest.from;
    if (n >= 0 && n < longest.length) lit += k.square(x, y, 13, c.ramp[4], 2.4 + n * perDay, 'pop', ` stroke="${c.text}" stroke-width="1.5"`);
  });
  out += lit + k.square(32, 208, 13, c.ramp[4], null, '', ` stroke="${c.text}" stroke-width="1.5"`)
    + k.text(54, 221, 'longest streak', { size: 18, fill: c.muted });
  [[data.total, 'total contributions', data.days.length ? `${day(data.days[0].date)} – ${day(data.days.at(-1).date)}` : ''],
    [current.length, 'current streak (days)', range(current)],
    [longest.length, 'longest streak (days)', range(longest)]].forEach(([value, name, dates], i) => {
    const y = 66 + i * 76;
    out += k.group(0.5 + i * 0.5,
      k.text(920, y, value, { size: 34, bold: true, fill: c.ramp[theme === 'light' ? 3 : 4] })
      + k.text(1024, y - 8, name, { size: 18 }) + k.text(920, y + 24, dates, { size: 18, fill: c.muted }));
  });
  return out;
});

const projectHeading = (theme) => makeCard(theme, { width: 1280, height: 90, loop: 10, label: 'Projects' }, (k) => {
  let out = k.text(40, 54, '$ cd projects/', { size: 24, bold: true });
  for (let i = 0; i < 24; i++) out += k.square(1240 - (24 - i) * 24, 36, 18, k.c.ramp[1 + (i % 4)], i * 0.07);
  return out;
});

const project = (p) => (theme) => makeCard(theme, { width: 630, height: 250, loop: 12, label: `${p.name}: ${p.description}` }, (k) => {
  const { c } = k;
  const color = data.languages.find((l) => l.name === p.language)?.color
    ?? sampleData().languages.find((l) => l.name === p.language)?.color ?? c.muted;
  let out = '';
  for (let i = 0; i < 4; i++) out += k.square(546 + (i % 2) * 28, 24 + Math.floor(i / 2) * 28, 24, c.ramp[i + 1], i * 0.15);
  out += k.group(0.3, k.text(32, 54, clip(p.name, 30), { size: 28, bold: true }));
  wrap(p.description, 43, 3).forEach((line, i) => {
    out += k.group(0.6 + i * 0.25, k.text(32, 108 + i * 32, line, { fill: c.muted }));
  });
  let footer = k.square(32, 206, 18, color) + k.text(60, 222, p.language, { size: 20 });
  let x = 60 + p.language.length * 12 + 28;
  for (const tag of p.tags.slice(0, 3)) {
    const w = tag.length * 10.8 + 20;
    if (x + w > 610) break;
    footer += `<rect x="${n2(x)}" y="200" width="${n2(w)}" height="30" rx="7" fill="${c.ramp[0]}"/>` + k.text(x + 10, 221, tag, { size: 18 });
    x += w + 10;
  }
  return out + k.group(1.4, footer);
});

const linkCard = (l) => (theme) => makeCard(theme, { width: 300, height: 80, loop: 10, label: l.label }, (k) => {
  const { c } = k;
  let out = '';
  for (let i = 0; i < 3; i++) out += k.square(264, 17 + i * 17, 12, c.ramp[i + 2], i * 0.2);
  return out + k.group(0.2, icon(l.label, 36, 24, 32, c.text) + k.text(86, 49, clip(l.label, 12), { size: 24, bold: true }));
});

const footer = (theme) => makeCard(theme, { width: 1280, height: 170, loop: 12, label: 'git push origin main: Everything up-to-date' }, (k) => {
  const { c } = k;
  let out = k.text(40, 52, '$ git push origin main', { size: 24, bold: true });
  // A card-coloured cover shrinks to the right, which reads as typing.
  out += `<rect class="type" x="68" y="28" width="292" height="32" fill="${c.card}"/>`;
  for (let i = 0; i < 50; i++) {
    out += k.square(40 + i * 24, 76, 20, c.ramp[0]) + k.square(40 + i * 24, 76, 20, c.ramp[1 + Math.floor(i / 13)], 1.8 + i * 0.06);
  }
  return out + k.group(5.2, k.text(40, 138, 'Everything up-to-date', { fill: c.muted }));
});

// ---------- write ----------
const projects = config.projects.slice(0, 4);
const links = config.links.slice(0, 4);
const cards = {
  header, about, stack, stats, languages, streak, projects: projectHeading,
  ...Object.fromEntries(projects.map((p, i) => [`project-${i + 1}`, project(p)])),
  ...Object.fromEntries(links.map((l, i) => [`link-${i + 1}`, linkCard(l)])),
  footer,
};
await mkdir(here('cards/'), { recursive: true });
for (const [name, build] of Object.entries(cards)) {
  for (const theme of THEMES) await writeFile(here(`cards/${name}-${theme}.svg`), await build(theme));
}

const picture = (name, alt, width) =>
  `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg"><img src="profile/cards/${name}-light.svg" width="${width}" alt="${esc(alt)}"></picture>`;
const linked = (url, inner) => `<a href="${esc(url)}">${inner}</a>`;
const row = (...items) => `<p align="center">\n${items.join('\n')}\n</p>`;
const projectCard = (i) => linked(projects[i].link, picture(`project-${i + 1}`, `${projects[i].name}: ${projects[i].description}`, '49%'));

const readme = [
  '<!-- Generated by profile/render.mjs. Edit profile/config.json instead. -->',
  row(picture('header', `${config.name}, ${config.role}, ${config.location}`, '100%')),
  row(picture('about', 'About: ' + config.about.map((a) => `${a.message} (${a.date})`).join('; '), '100%')),
  row(picture('stack', 'Stack: ' + config.stack.slice(0, 16).join(', '), '100%')),
  row(picture('stats', `GitHub stats${data.sample ? ' (sample data)' : ''}: ${data.commits} commits in the last year, ${data.pullRequests} pull requests, ${data.issues} issues, ${data.stars} stars, ${data.repos} repos`, '49%'),
    picture('languages', `Languages${data.sample ? ' (sample data)' : ''}: ${langs.map((l) => `${l.name} ${l.percent}%`).join(', ')}`, '49%')),
  row(picture('streak', `${data.sample ? 'Sample data: ' : ''}${data.total} contributions, current streak ${current.length} days, longest ${longest.length} days`, '100%')),
  row(picture('projects', 'Projects', '100%')),
  ...[0, 2].filter((i) => projects[i]).map((i) => row(...[i, i + 1].filter((j) => projects[j]).map(projectCard))),
  row(...links.map((l, i) => linked(l.url, picture(`link-${i + 1}`, l.label, '23%')))),
  row(picture('footer', 'git push origin main: Everything up-to-date', '100%')),
];
await writeFile(here('../README.md'), readme.join('\n\n') + '\n');
console.log(`Rendered ${Object.keys(cards).length * THEMES.length} cards${data.sample ? ' with SAMPLE data' : ''} and README.md.`);
