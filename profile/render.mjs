import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import * as simpleIcons from 'simple-icons';
import subsetFont from 'subset-font';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const configPath = path.join(__dirname, 'config.json');
const dataPath = path.join(__dirname, 'data', 'github.json');
const cardsDir = path.join(__dirname, 'cards');
const readmePath = path.join(rootDir, 'README.md');

const font400Path = path.join(
  rootDir,
  'node_modules',
  '@fontsource',
  'jetbrains-mono',
  'files',
  'jetbrains-mono-latin-400-normal.woff2'
);
const font700Path = path.join(
  rootDir,
  'node_modules',
  '@fontsource',
  'jetbrains-mono',
  'files',
  'jetbrains-mono-latin-700-normal.woff2'
);

const [font400Buf, font700Buf, codexIconBuf, agyIconBuf] = await Promise.all([
  fs.readFile(font400Path),
  fs.readFile(font700Path),
  fs.readFile(path.join(__dirname, 'icons', 'codex.png')),
  fs.readFile(path.join(__dirname, 'icons', 'antigravity.png')),
]);
const codexIconUri = `data:image/png;base64,${codexIconBuf.toString('base64')}`;
const agyIconUri = `data:image/png;base64,${agyIconBuf.toString('base64')}`;

const config = JSON.parse(await fs.readFile(configPath, 'utf8'));

// Deterministic PRNG (Mulberry32)
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function escapeXml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function shortHash(text) {
  return crypto.createHash('sha1').update(String(text)).digest('hex').slice(0, 7);
}

// 5x7 Pixel Font (A-Z, 0-9, space, hyphen, dot)
const PIXEL_FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11100', '10010', '10001', '10001', '10001', '10010', '11100'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '10000', '11110', '00001', '00001', '11110'],
  '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

function buildFontFaceCss(chars) {
  const uniqueChars = [...new Set((chars + ' ').split(''))].join('');
  return Promise.all([
    subsetFont(font400Buf, uniqueChars, { targetFormat: 'woff2' }),
    subsetFont(font700Buf, uniqueChars, { targetFormat: 'woff2' }),
  ]).then(([sub400, sub700]) => {
    const b400 = Buffer.from(sub400).toString('base64');
    const b700 = Buffer.from(sub700).toString('base64');
    return `
@font-face {
  font-family: 'JBMono';
  font-style: normal;
  font-weight: 400;
  font-display: swap;
  src: url(data:font/woff2;base64,${b400}) format('woff2');
}
@font-face {
  font-family: 'JBMono';
  font-style: normal;
  font-weight: 700;
  font-display: swap;
  src: url(data:font/woff2;base64,${b700}) format('woff2');
}
`;
  });
}

function getIconSvgInner(iconKey, fill, bg = '#111214', mode = 'dark', colorful = false) {
  if (iconKey === 'codex') {
    if (colorful) {
      const gid = `codexGrad-${mode}`;
      return `<defs><linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#B09EFF"/><stop offset="50%" stop-color="#6A7BFF"/><stop offset="100%" stop-color="#2D4BFF"/></linearGradient></defs><g>
      <path fill="url(#${gid})" d="M8.6 4.8C10.1 2.9 13.1 2.9 14.8 4.6C17.0 4.0 19.3 5.5 19.5 7.9C21.3 9.3 21.4 12.1 19.8 13.8C20.1 16.0 18.4 18.1 16.1 18.2C14.7 20.1 11.8 20.4 10.0 18.9C7.8 19.6 5.4 18.2 5.0 15.9C3.1 14.6 2.8 11.8 4.4 10.0C4.0 7.7 5.6 5.5 8.0 5.3C8.2 5.1 8.4 4.9 8.6 4.8Z"/>
      <path d="M8.2 9.4L11.0 11.8L8.2 14.2" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <line x1="12.6" y1="14.2" x2="15.9" y2="14.2" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>
    </g>`;
    }
    return `<g>
      <path fill="${fill}" d="M8.6 4.8C10.1 2.9 13.1 2.9 14.8 4.6C17.0 4.0 19.3 5.5 19.5 7.9C21.3 9.3 21.4 12.1 19.8 13.8C20.1 16.0 18.4 18.1 16.1 18.2C14.7 20.1 11.8 20.4 10.0 18.9C7.8 19.6 5.4 18.2 5.0 15.9C3.1 14.6 2.8 11.8 4.4 10.0C4.0 7.7 5.6 5.5 8.0 5.3C8.2 5.1 8.4 4.9 8.6 4.8Z"/>
      <path d="M8.2 9.4L11.0 11.8L8.2 14.2" fill="none" stroke="${bg}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <line x1="12.6" y1="14.2" x2="15.9" y2="14.2" stroke="${bg}" stroke-width="2" stroke-linecap="round"/>
    </g>`;
  }
  if (iconKey === 'antigravity') {
    if (colorful) {
      const gid = `agyGrad-${mode}`;
      return `<defs><linearGradient id="${gid}" x1="15%" y1="90%" x2="80%" y2="10%"><stop offset="0%" stop-color="#3B82F6"/><stop offset="35%" stop-color="#22C55E"/><stop offset="62%" stop-color="#FACC15"/><stop offset="85%" stop-color="#F97316"/><stop offset="100%" stop-color="#EF4444"/></linearGradient><radialGradient id="agyBot-${mode}" cx="50%" cy="88%" r="55%"><stop offset="0%" stop-color="#2563EB" stop-opacity="0.95"/><stop offset="100%" stop-color="#2563EB" stop-opacity="0"/></radialGradient></defs><path fill="url(#${gid})" d="M12 3.2C9.2 3.2 8.1 7.6 6.8 11.8C5.6 15.6 4.2 17.7 3.4 19.1C2.9 20.0 3.9 20.9 4.9 20.2C7.1 18.7 9.1 13.9 12 13.9C14.9 13.9 16.9 18.7 19.1 20.2C20.1 20.9 21.1 20.0 20.6 19.1C19.8 17.7 18.4 15.6 17.2 11.8C15.9 7.6 14.8 3.2 12 3.2Z"/><path fill="url(#agyBot-${mode})" d="M12 3.2C9.2 3.2 8.1 7.6 6.8 11.8C5.6 15.6 4.2 17.7 3.4 19.1C2.9 20.0 3.9 20.9 4.9 20.2C7.1 18.7 9.1 13.9 12 13.9C14.9 13.9 16.9 18.7 19.1 20.2C20.1 20.9 21.1 20.0 20.6 19.1C19.8 17.7 18.4 15.6 17.2 11.8C15.9 7.6 14.8 3.2 12 3.2Z"/>`;
    }
    return `<path fill="${fill}" d="M12 3.2C9.2 3.2 8.1 7.6 6.8 11.8C5.6 15.6 4.2 17.7 3.4 19.1C2.9 20.0 3.9 20.9 4.9 20.2C7.1 18.7 9.1 13.9 12 13.9C14.9 13.9 16.9 18.7 19.1 20.2C20.1 20.9 21.1 20.0 20.6 19.1C19.8 17.7 18.4 15.6 17.2 11.8C15.9 7.6 14.8 3.2 12 3.2Z"/>`;
  }
  if (iconKey === 'siClaude' && colorful) {
    const icon = simpleIcons.siClaude;
    return `<path d="${icon.path}" fill="#D97757"/>`;
  }
  if (iconKey === 'vscode') {
    return `<g transform="scale(1.0)" fill="none" stroke="${fill}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 3.2L8.1 12l9.4 8.8 3.3-1.6V4.8l-3.3-1.6z"/><path d="M8.1 12L4.2 8.9 2.7 10v4l1.5 1.1L8.1 12z"/><path d="M17.5 3.2v17.6"/></g>`;
  }
  const icon = simpleIcons[iconKey];
  if (icon && icon.path) {
    return `<path d="${icon.path}" fill="${fill}"/>`;
  }
  return `<g fill="none" stroke="${fill}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 12h6M12 9v6"/></g>`;
}

function sampleDataFallback() {
  const rng = mulberry32(20261224);
  const days = [];
  const today = new Date('2026-12-24T00:00:00Z');
  for (let i = 363; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86400000);
    const iso = d.toISOString().slice(0, 10);
    const r = rng();
    let count = 0;
    if (i >= 18 && i <= 31) count = Math.floor(2 + rng() * 6); // longest streak sample
    else if (i <= 3) count = Math.floor(1 + rng() * 4); // current streak sample
    else if (r > 0.56) count = Math.floor(1 + Math.pow(rng(), 2) * 10);
    const level =
      count === 0
        ? 'NONE'
        : count <= 2
          ? 'FIRST_QUARTILE'
          : count <= 5
            ? 'SECOND_QUARTILE'
            : count <= 8
              ? 'THIRD_QUARTILE'
              : 'FOURTH_QUARTILE';
    days.push({ date: iso, contributionCount: count, contributionLevel: level });
  }
  const totalContributions = days.reduce((s, d) => s + d.contributionCount, 0);
  return {
    fetchedAt: null,
    isSample: true,
    stats: {
      commits: 412,
      prs: 28,
      issues: 14,
      stars: 19,
      repos: 13,
      followers: 6,
    },
    totalContributions,
    days,
    languages: [
      { name: 'JavaScript', size: 46000, color: '#F2F4F7' },
      { name: 'HTML', size: 28000, color: '#B4BAC2' },
      { name: 'CSS', size: 15000, color: '#7D848E' },
      { name: 'Python', size: 11000, color: '#4B5058' },
    ],
  };
}

function computeStreaks(days) {
  let longest = { len: 0, start: null, end: null };
  let curLen = 0;
  let curStart = null;
  for (const d of days) {
    if (d.contributionCount > 0) {
      if (curLen === 0) curStart = d.date;
      curLen++;
      if (curLen > longest.len) {
        longest = { len: curLen, start: curStart, end: d.date };
      }
    } else {
      curLen = 0;
      curStart = null;
    }
  }
  let current = { len: 0, start: null, end: null };
  for (let i = days.length - 1; i >= 0; i--) {
    const d = days[i];
    if (d.contributionCount > 0) {
      current.len++;
      if (!current.end) current.end = d.date;
      current.start = d.date;
    } else if (i === days.length - 1) {
      continue; // allow today with 0 commits without breaking streak
    } else {
      break;
    }
  }
  return { longest, current };
}

function fmtShortDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso + 'T00:00:00Z');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

function sampleBadge(x, y, t, isSample) {
  if (!isSample) return '';
  return `<g transform="translate(${x}, ${y})">
    <rect width="92" height="22" rx="6" fill="${t.badgeBg}" stroke="${t.border}" stroke-width="1"/>
    <text x="46" y="15" text-anchor="middle" font-family="JBMono, monospace" font-size="10" fill="${t.badgeText}">Sample data</text>
  </g>`;
}

function wrapSvg({ width, height, title, css, body }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(title)}">
  <title>${escapeXml(title)}</title>
  <style>
    ${css}
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
      }
    }
  </style>
  ${body}
</svg>`;
}

const AV_COLS = 30;
const AV_ROWS = 40;

async function readAvatarGrid() {
  const avatarPath = path.join(rootDir, config.avatar);
  const { data, info } = await sharp(avatarPath)
    .resize(AV_COLS, AV_ROWS, { fit: 'cover', position: 'centre' })
    .grayscale()
    .normalize()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const pixels = [];
  for (let y = 0; y < info.height; y++) {
    const row = [];
    for (let x = 0; x < info.width; x++) {
      const idx = (y * info.width + x) * info.channels;
      row.push(data[idx]); // 0..255
    }
    pixels.push(row);
  }
  return pixels;
}

function quantizeAvatar(lum, mode) {
  // Subtle S-curve contrast boost for crisp monochrome portrait
  const norm = Math.max(0, Math.min(1, lum / 255));
  const c = norm < 0.5 ? 2 * norm * norm : 1 - Math.pow(-2 * norm + 2, 2) / 2;
  if (mode === 'dark') {
    // Dark background: bright face -> higher shade index (white)
    return Math.min(6, Math.max(0, Math.round(c * 6)));
  }
  // Light background: flip shades so dark hair/eyes pop against white card
  return Math.min(6, Math.max(0, Math.round((1 - c) * 6)));
}

async function renderHeader(mode, t, avatarPixels) {
  const W = 1280;
  const H = 400;
  const handleLabel = `@${config.username.toUpperCase()}  //  GITHUB PROFILE`;
  const textUsed = `${config.displayName} ${config.role} ${config.location} ${handleLabel} READY`;
  const fontCss = await buildFontFaceCss(textUsed);
  const rng = mulberry32(mode === 'dark' ? 42 : 43);

  // Left: 30x40 full-body portrait grid (exact 3:4 aspect, compact & well-proportioned)
  const step = 8;
  const avW = AV_COLS * step; // 240
  const avH = AV_ROWS * step; // 320
  const avX = 52;
  const avY = Math.round((H - avH) / 2);
  const avCell = 6.6;
  const avGap = (step - avCell) / 2;

  let avatarRects = '';
  for (let y = 0; y < AV_ROWS; y++) {
    for (let x = 0; x < AV_COLS; x++) {
      const level = quantizeAvatar(avatarPixels[y][x], mode);
      const cx = (avX + x * step + avGap).toFixed(2);
      const cy = (avY + y * step + avGap).toFixed(2);
      const fill = t.avatarShades[level];
      const wave = ((x + y) / (AV_COLS + AV_ROWS)) * 0.9;
      const delay = wave.toFixed(2);
      avatarRects += `<rect class="av" x="${cx}" y="${cy}" width="${avCell}" height="${avCell}" rx="1.5" fill="${fill}" style="animation-delay:${delay}s"/>`;
    }
  }

  // Right: Pixel name grid (aligned cleanly with label & role underneath)
  const nameUpper = config.displayName.toUpperCase();
  const charCols = 5;
  const charGap = 1;
  const cols = nameUpper.length * (charCols + charGap) - charGap;
  const rows = 7;
  const gridLeft = 360;
  const availW = W - gridLeft - 56;
  const cellPitch = Math.floor(Math.min(availW / cols, 17));
  const cellSize = Math.max(7, cellPitch - 2.6);
  const gridW = cols * cellPitch;
  const gridH = rows * cellPitch;
  const gridX = gridLeft + Math.round((availW - gridW) / 2);
  const gridY = 108;

  const litSet = new Set();
  for (let ci = 0; ci < nameUpper.length; ci++) {
    const ch = nameUpper[ci];
    const glyph = PIXEL_FONT[ch] || PIXEL_FONT[' '];
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 5; c++) {
        if (glyph[r][c] === '1') {
          litSet.add(`${ci * (charCols + charGap) + c},${r}`);
        }
      }
    }
  }

  let nameRects = '';
  for (let r = -1; r <= rows; r++) {
    for (let c = 0; c < cols; c++) {
      const isLit = r >= 0 && r < rows && litSet.has(`${c},${r}`);
      const x = (gridX + c * cellPitch).toFixed(1);
      const y = (gridY + r * cellPitch).toFixed(1);
      const delay = ((c / cols) * 1.1 + rng() * 0.15).toFixed(2);
      const idleShade = t.squares[Math.floor(rng() * 3)];
      if (isLit) {
        nameRects += `<rect class="px-on" x="${x}" y="${y}" width="${cellSize.toFixed(1)}" height="${cellSize.toFixed(1)}" rx="2.3" fill="${t.squares[4]}" style="--idle:${idleShade};animation-delay:${delay}s"/>`;
      } else {
        const bgOp = r < 0 || r >= rows ? '0.40' : '0.68';
        nameRects += `<rect class="px-bg" x="${x}" y="${y}" width="${cellSize.toFixed(1)}" height="${cellSize.toFixed(1)}" rx="2.3" fill="${t.squares[0]}" opacity="${bgOp}" style="animation-delay:${delay}s"/>`;
      }
    }
  }

  const infoY = gridY + gridH + 54;
  const css = `
    ${fontCss}
    .av {
      opacity: 1;
      transform-box: fill-box;
      transform-origin: center;
      animation: avCycle 14s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    }
    @keyframes avCycle {
      0%, 76%, 94%, 100% { opacity: 1; transform: scale(1); }
      83%, 87% { opacity: 0.28; transform: scale(0.75); }
    }
    .px-on {
      fill: ${t.squares[4]};
      transform-box: fill-box;
      transform-origin: center;
      animation: pxBuild 14s ease-in-out infinite;
    }
    @keyframes pxBuild {
      0%, 76%, 94%, 100% { opacity: 1; fill: ${t.squares[4]}; transform: scale(1); }
      83%, 87% { opacity: 0.38; fill: var(--idle); transform: scale(0.86); }
    }
    .px-bg {
      animation: pxDim 14s ease-in-out infinite;
    }
    @keyframes pxDim {
      0%, 76%, 94%, 100% { opacity: 0.56; }
      84% { opacity: 0.9; }
    }
    .sweep {
      animation: sweepMove 14s ease-in-out infinite;
    }
    @keyframes sweepMove {
      0%, 10% { transform: translateX(-220px); opacity: 0; }
      16% { opacity: 0.85; }
      32% { transform: translateX(${gridW + 220}px); opacity: 0; }
      100% { transform: translateX(${gridW + 220}px); opacity: 0; }
    }
    .meta {
      opacity: 1;
    }
  `;

  const body = `
    <defs>
      <linearGradient id="sweepGrad-${mode}" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="${t.sweep}" stop-opacity="0"/>
        <stop offset="50%" stop-color="${t.sweep}" stop-opacity="1"/>
        <stop offset="100%" stop-color="${t.sweep}" stop-opacity="0"/>
      </linearGradient>
      <clipPath id="nameClip-${mode}">
        <rect x="${gridX - 10}" y="${gridY - 22}" width="${gridW + 20}" height="${gridH + 44}" rx="8"/>
      </clipPath>
    </defs>
    <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="18" fill="${t.card}" stroke="${t.border}" stroke-width="1.5"/>
    <rect x="${avX - 8}" y="${avY - 8}" width="${avW + 16}" height="${avH + 16}" rx="14" fill="${t.panel}" stroke="${t.border}" stroke-width="1"/>
    ${avatarRects}
    <text x="${gridX}" y="70" font-family="JBMono, monospace" font-size="12" fill="${t.muted}" letter-spacing="1.6">${escapeXml(handleLabel)}</text>
    <g clip-path="url(#nameClip-${mode})">
      ${nameRects}
      <rect class="sweep" x="${gridX}" y="${gridY - 22}" width="180" height="${gridH + 44}" fill="url(#sweepGrad-${mode})"/>
    </g>
    <g class="meta">
      <line x1="${gridX}" y1="${infoY - 22}" x2="${gridX + gridW}" y2="${infoY - 22}" stroke="${t.border}" stroke-width="1"/>
      <text x="${gridX}" y="${infoY + 8}" font-family="JBMono, monospace" font-size="22" font-weight="700" fill="${t.text}">&quot;${escapeXml(config.role)}&quot;</text>
      <g transform="translate(${gridX}, ${infoY + 28})">
        <rect x="0" y="3" width="10" height="10" rx="2" fill="${t.squares[3]}"/>
        <text x="20" y="13" font-family="JBMono, monospace" font-size="14" fill="${t.muted}">${escapeXml(config.location)}</text>
      </g>
      <rect x="${gridX + gridW - 86}" y="${infoY + 27}" width="86" height="22" rx="6" fill="${t.badgeBg}" stroke="${t.border}" stroke-width="1"/>
      <text x="${gridX + gridW - 43}" y="${infoY + 42}" text-anchor="middle" font-family="JBMono, monospace" font-size="11" fill="${t.badgeText}">READY</text>
    </g>
  `;

  return wrapSvg({ width: W, height: H, title: `${config.username} — ${config.role}`, css, body });
}

async function renderAbout(mode, t) {
  const W = 1280;
  const H = 290;
  const rows = config.about.map((item, i) => ({
    ...item,
    hash: shortHash(`${i}:${item.message}:${item.date}`),
  }));
  const textUsed =
    'git log --graph --oneline (HEAD -> main) ABOUT ' +
    rows.map((r) => `${r.hash} ${r.message} ${r.date}`).join(' ');
  const fontCss = await buildFontFaceCss(textUsed);

  const lineStartY = 104;
  const lineStep = 44;
  const lineEndY = lineStartY + (rows.length - 1) * lineStep;
  const branchLen = lineEndY - lineStartY;

  let itemsSvg = '';
  rows.forEach((r, i) => {
    const y = lineStartY + i * lineStep;
    const delay = (0.35 + i * 0.35).toFixed(2);
    const headTag =
      i === 0
        ? `<tspan fill="${t.text}" font-weight="700"> (HEAD -&gt; main)</tspan>`
        : '';
    itemsSvg += `
      <g class="log-row" style="animation-delay:${delay}s">
        <rect x="46" y="${y - 10}" width="12" height="12" rx="3" fill="${i === 0 ? t.squares[4] : t.squares[2]}" stroke="${t.card}" stroke-width="2"/>
        <text x="80" y="${y}" font-family="JBMono, monospace" font-size="14">
          <tspan fill="${t.muted}">${r.hash}</tspan>${headTag}
          <tspan fill="${t.text}">  ${escapeXml(r.message)}</tspan>
        </text>
        <text x="${W - 44}" y="${y}" text-anchor="end" font-family="JBMono, monospace" font-size="13" fill="${t.muted}">${escapeXml(r.date)}</text>
      </g>
    `;
  });

  const css = `
    ${fontCss}
    .branch-line {
      stroke-dasharray: ${branchLen};
      stroke-dashoffset: 0;
      animation: drawBranch 12s cubic-bezier(0.25, 1, 0.5, 1) infinite;
    }
    @keyframes drawBranch {
      0% { stroke-dashoffset: ${branchLen}; }
      18%, 84% { stroke-dashoffset: 0; }
      94%, 100% { stroke-dashoffset: ${branchLen}; }
    }
    .log-row {
      opacity: 1;
      animation: rowIn 12s ease infinite;
    }
    @keyframes rowIn {
      0% { opacity: 0; transform: translateX(-8px); }
      12%, 84% { opacity: 1; transform: translateX(0); }
      94%, 100% { opacity: 0; transform: translateX(-8px); }
    }
  `;

  const body = `
    <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="18" fill="${t.card}" stroke="${t.border}" stroke-width="1.5"/>
    <text x="42" y="46" font-family="JBMono, monospace" font-size="12" font-weight="700" fill="${t.muted}" letter-spacing="1.6">ABOUT</text>
    <text x="${W - 42}" y="46" text-anchor="end" font-family="JBMono, monospace" font-size="12" fill="${t.muted}">$ git log --graph --oneline</text>
    <line x1="42" y1="62" x2="${W - 42}" y2="62" stroke="${t.border}" stroke-width="1"/>
    <line class="branch-line" x1="52" y1="${lineStartY}" x2="52" y2="${lineEndY}" stroke="${t.squares[2]}" stroke-width="2" stroke-linecap="round"/>
    ${itemsSvg}
  `;

  return wrapSvg({ width: W, height: H, title: 'About — git log', css, body });
}

async function renderStack(mode, t) {
  const W = 1280;
  const tools = config.stack.slice(0, 16);
  const titleLabel = (config.stackTitle || 'STACK').toUpperCase();
  const isCompact = tools.length <= 4;
  const H = isCompact ? 196 : 310;
  const textUsed =
    `${titleLabel} TOOLS tools ` +
    tools.map((x) => `${x.name} ${x.subtitle || ''}`).join(' ');
  const fontCss = await buildFontFaceCss(textUsed);

  const cols = isCompact ? Math.max(1, tools.length) : 8;
  const padX = 42;
  const gap = isCompact ? 16 : 14;
  const tileW = Math.floor((W - padX * 2 - gap * (cols - 1)) / cols);
  const tileH = isCompact ? 92 : 98;
  const startY = 82;

  let tilesSvg = '';
  tools.forEach((tool, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = padX + col * (tileW + gap);
    const y = startY + row * (tileH + gap);
    const delay = (idx * 0.1).toFixed(2);
    const iconSvg = getIconSvgInner(tool.icon, t.text, t.card, mode, isCompact);
    if (isCompact) {
      let iconEl;
      if (tool.icon === 'codex') {
        iconEl = `<image x="${x + 28}" y="${y + 28}" width="36" height="36" href="${codexIconUri}"/>`;
      } else if (tool.icon === 'antigravity') {
        iconEl = `<image x="${x + 30}" y="${y + 30}" width="32" height="32" href="${agyIconUri}"/>`;
      } else {
        iconEl = `<svg x="${x + 32}" y="${y + 32}" width="28" height="28" viewBox="0 0 24 24">${iconSvg}</svg>`;
      }
      tilesSvg += `
        <g class="tile" style="animation-delay:${delay}s">
          <rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="14" fill="${t.panel}" stroke="${t.border}" stroke-width="1"/>
          <rect x="${x + 20}" y="${y + 20}" width="52" height="52" rx="12" fill="${t.card}" stroke="${t.border}" stroke-width="1"/>
          ${iconEl}
          <text x="${x + 90}" y="${y + 43}" font-family="JBMono, monospace" font-size="18" font-weight="700" fill="${t.text}">${escapeXml(tool.name)}</text>
          <text x="${x + 90}" y="${y + 65}" font-family="JBMono, monospace" font-size="12" fill="${t.muted}">${escapeXml(tool.subtitle || 'AI tool')}</text>
          <rect x="${x + tileW - 30}" y="${y + 40}" width="10" height="10" rx="2.5" fill="${t.squares[4]}"/>
        </g>
      `;
    } else {
      const cx = x + tileW / 2;
      tilesSvg += `
        <g class="tile" style="animation-delay:${delay}s">
          <rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="12" fill="${t.panel}" stroke="${t.border}" stroke-width="1"/>
          <svg x="${cx - 16}" y="${y + 20}" width="32" height="32" viewBox="0 0 24 24">${iconSvg}</svg>
          <text x="${cx}" y="${y + 76}" text-anchor="middle" font-family="JBMono, monospace" font-size="12" fill="${t.text}">${escapeXml(tool.name)}</text>
        </g>
      `;
    }
  });

  const css = `
    ${fontCss}
    .tile {
      opacity: 1;
    }
  `;

  const body = `
    <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="18" fill="${t.card}" stroke="${t.border}" stroke-width="1.5"/>
    <text x="42" y="46" font-family="JBMono, monospace" font-size="12" font-weight="700" fill="${t.muted}" letter-spacing="1.6">${escapeXml(titleLabel)}</text>
    <text x="${W - 42}" y="46" text-anchor="end" font-family="JBMono, monospace" font-size="12" fill="${t.muted}">${tools.length} tools</text>
    <line x1="42" y1="62" x2="${W - 42}" y2="62" stroke="${t.border}" stroke-width="1"/>
    ${tilesSvg}
  `;

  return wrapSvg({ width: W, height: H, title: titleLabel, css, body });
}

async function renderStats(mode, t, gh) {
  const W = 634;
  const H = 320;
  const metrics = [
    { label: 'Commits', value: gh.stats.commits },
    { label: 'PRs', value: gh.stats.prs },
    { label: 'Issues', value: gh.stats.issues },
    { label: 'Stars', value: gh.stats.stars },
    { label: 'Repos', value: gh.stats.repos },
  ];
  const textUsed =
    'STATS Sample data ' +
    metrics.map((m) => `${m.label} ${m.value}`).join(' ');
  const fontCss = await buildFontFaceCss(textUsed);

  const maxLog = Math.max(1, ...metrics.map((m) => Math.log10(m.value + 1)));
  const maxBlocks = 10;
  const baseLineY = 258;
  const colSpan = (W - 84) / metrics.length;
  const blockW = 54;
  const blockH = 12;
  const blockGap = 4;

  let towers = '';
  metrics.forEach((m, mi) => {
    const cx = 42 + mi * colSpan + colSpan / 2;
    const x = cx - blockW / 2;
    const count =
      m.value === 0 ? 1 : Math.max(2, Math.round((Math.log10(m.value + 1) / maxLog) * maxBlocks));

    for (let bi = 0; bi < count; bi++) {
      const y = baseLineY - (bi + 1) * (blockH + blockGap);
      const shadeIdx = Math.min(4, Math.max(1, Math.round((bi / Math.max(1, count - 1)) * 3) + 1));
      const delay = (mi * 0.14 + bi * 0.05).toFixed(2);
      towers += `<rect class="blk" x="${x}" y="${y}" width="${blockW}" height="${blockH}" rx="3" fill="${t.squares[shadeIdx]}" style="animation-delay:${delay}s"/>`;
    }
    const labelY = baseLineY - count * (blockH + blockGap) - 10;
    const valDelay = (mi * 0.14 + count * 0.05).toFixed(2);
    towers += `
      <text class="val" x="${cx}" y="${labelY}" text-anchor="middle" font-family="JBMono, monospace" font-size="14" font-weight="700" fill="${t.text}" style="animation-delay:${valDelay}s">${m.value}</text>
      <text x="${cx}" y="284" text-anchor="middle" font-family="JBMono, monospace" font-size="12" fill="${t.muted}">${m.label}</text>
    `;
  });

  const css = `
    ${fontCss}
    .blk {
      opacity: 1;
      animation: blkDrop 12s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    }
    @keyframes blkDrop {
      0% { opacity: 0; transform: translateY(-28px); }
      12%, 84% { opacity: 1; transform: translateY(0); }
      94%, 100% { opacity: 0; transform: translateY(10px); }
    }
    .val {
      opacity: 1;
      animation: valIn 12s ease infinite;
    }
    @keyframes valIn {
      0% { opacity: 0; }
      14%, 84% { opacity: 1; }
      94%, 100% { opacity: 0; }
    }
  `;

  const body = `
    <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="18" fill="${t.card}" stroke="${t.border}" stroke-width="1.5"/>
    <text x="34" y="42" font-family="JBMono, monospace" font-size="12" font-weight="700" fill="${t.muted}" letter-spacing="1.6">STATS</text>
    ${sampleBadge(W - 124, 26, t, gh.isSample)}
    <line x1="34" y1="58" x2="${W - 34}" y2="58" stroke="${t.border}" stroke-width="1"/>
    <line x1="34" y1="${baseLineY + 2}" x2="${W - 34}" y2="${baseLineY + 2}" stroke="${t.border}" stroke-width="1"/>
    ${towers}
  `;

  return wrapSvg({ width: W, height: H, title: 'GitHub Stats', css, body });
}

async function renderLanguages(mode, t, gh) {
  const W = 634;
  const H = 320;
  const totalSize = gh.languages.reduce((s, l) => s + l.size, 0) || 1;
  const rawLangs = gh.languages.slice(0, 5).map((l, i) => ({
    name: l.name,
    pct: (l.size / totalSize) * 100,
    shade: t.squares[Math.max(1, 4 - i)],
  }));

  // Allocate exactly 100 cells
  const cells = rawLangs.map((l) => Math.floor(l.pct));
  let rem = 100 - cells.reduce((s, c) => s + c, 0);
  const order = rawLangs
    .map((l, i) => ({ i, frac: l.pct - Math.floor(l.pct) }))
    .sort((a, b) => b.frac - a.frac);
  for (let k = 0; k < rem && k < order.length; k++) {
    cells[order[k].i]++;
  }
  const langs = rawLangs.map((l, i) => ({ ...l, count: cells[i] }));

  const textUsed =
    'LANGUAGES Sample data 100% ' + langs.map((l) => `${l.name} ${l.count}%`).join(' ');
  const fontCss = await buildFontFaceCss(textUsed);

  // 10x10 grid on left
  const gx = 36;
  const gy = 84;
  const cell = 17;
  const gap = 3;
  const palette = [];
  for (const l of langs) {
    for (let k = 0; k < l.count; k++) palette.push(l.shade);
  }
  while (palette.length < 100) palette.push(t.squares[0]);

  let squaresSvg = '';
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 10; c++) {
      const idx = r * 10 + c;
      const x = gx + c * (cell + gap);
      const y = gy + r * (cell + gap);
      const delay = (idx * 0.015).toFixed(3);
      squaresSvg += `<rect class="lg-sq" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" fill="${palette[idx]}" style="animation-delay:${delay}s"/>`;
    }
  }

  // Legend on right
  let legendSvg = '';
  const lx = 280;
  langs.forEach((l, i) => {
    const ly = 112 + i * 36;
    legendSvg += `
      <g>
        <rect x="${lx}" y="${ly - 12}" width="14" height="14" rx="3" fill="${l.shade}"/>
        <text x="${lx + 26}" y="${ly}" font-family="JBMono, monospace" font-size="14" fill="${t.text}">${escapeXml(l.name)}</text>
        <text x="${W - 38}" y="${ly}" text-anchor="end" font-family="JBMono, monospace" font-size="14" font-weight="700" fill="${t.muted}">${l.count}%</text>
      </g>
    `;
  });

  const css = `
    ${fontCss}
    .lg-sq {
      opacity: 1;
      transform-box: fill-box;
      transform-origin: center;
      animation: lgPop 12s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    }
    @keyframes lgPop {
      0% { opacity: 0.1; transform: scale(0.4); }
      12%, 84% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0.1; transform: scale(0.4); }
    }
  `;

  const body = `
    <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="18" fill="${t.card}" stroke="${t.border}" stroke-width="1.5"/>
    <text x="34" y="42" font-family="JBMono, monospace" font-size="12" font-weight="700" fill="${t.muted}" letter-spacing="1.6">LANGUAGES</text>
    ${sampleBadge(W - 124, 26, t, gh.isSample)}
    <line x1="34" y1="58" x2="${W - 34}" y2="58" stroke="${t.border}" stroke-width="1"/>
    ${squaresSvg}
    ${legendSvg}
    <text x="${gx + 98}" y="${gy + 216}" text-anchor="middle" font-family="JBMono, monospace" font-size="11" fill="${t.muted}">1 square = 1%</text>
  `;

  return wrapSvg({ width: W, height: H, title: 'Languages', css, body });
}

async function renderStreak(mode, t, gh) {
  const W = 1280;
  const H = 280;
  const days = gh.days.slice(-364);
  const { longest, current } = computeStreaks(days);
  const longestRange = `${fmtShortDate(longest.start)} - ${fmtShortDate(longest.end)}`;
  const currentRange = current.len > 0 ? `${fmtShortDate(current.start)} - ${fmtShortDate(current.end)}` : '—';

  const textUsed = `STREAK Sample data TOTAL CONTRIBUTIONS ${gh.totalContributions} CURRENT ${current.len} days ${currentRange} LONGEST ${longest.len} days ${longestRange} Less More`;
  const fontCss = await buildFontFaceCss(textUsed);

  const cell = 12;
  const gap = 3.5;
  const gx = 42;
  const gy = 98;
  const cols = 52;

  const levelIndex = (lvl) => {
    if (lvl === 'FIRST_QUARTILE') return 1;
    if (lvl === 'SECOND_QUARTILE') return 2;
    if (lvl === 'THIRD_QUARTILE') return 3;
    if (lvl === 'FOURTH_QUARTILE') return 4;
    return 0;
  };

  let gridSvg = '';
  for (let i = 0; i < days.length; i++) {
    const d = days[i];
    const col = Math.floor(i / 7);
    const row = i % 7;
    if (col >= cols) break;
    const x = (gx + col * (cell + gap)).toFixed(1);
    const y = (gy + row * (cell + gap)).toFixed(1);
    const inLongest =
      longest.start && d.date >= longest.start && d.date <= longest.end;
    const fill = inLongest ? t.squares[4] : t.squares[levelIndex(d.contributionLevel)];
    if (inLongest) {
      const idxInStreak = Math.round(
        (new Date(d.date) - new Date(longest.start)) / 86400000
      );
      const delay = (0.4 + idxInStreak * 0.08).toFixed(2);
      gridSvg += `<rect class="sk-hi" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${fill}" style="animation-delay:${delay}s"/>`;
    } else {
      gridSvg += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${fill}"/>`;
    }
  }

  const statX = 886;
  const css = `
    ${fontCss}
    .sk-hi {
      opacity: 1;
      transform-box: fill-box;
      transform-origin: center;
      animation: skPulse 12s ease-in-out infinite;
    }
    @keyframes skPulse {
      0% { opacity: 0.25; transform: scale(0.75); }
      14%, 82% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0.25; transform: scale(0.75); }
    }
  `;

  const body = `
    <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="18" fill="${t.card}" stroke="${t.border}" stroke-width="1.5"/>
    <text x="42" y="46" font-family="JBMono, monospace" font-size="12" font-weight="700" fill="${t.muted}" letter-spacing="1.6">STREAK</text>
    ${sampleBadge(W - 134, 29, t, gh.isSample)}
    <line x1="42" y1="62" x2="${W - 42}" y2="62" stroke="${t.border}" stroke-width="1"/>
    ${gridSvg}
    <g transform="translate(${gx}, ${gy + 7 * (cell + gap) + 18})">
      <text x="0" y="10" font-family="JBMono, monospace" font-size="11" fill="${t.muted}">Less</text>
      ${t.squares
        .map(
          (sq, i) =>
            `<rect x="${38 + i * 16}" y="0" width="11" height="11" rx="2.5" fill="${sq}"/>`
        )
        .join('')}
      <text x="124" y="10" font-family="JBMono, monospace" font-size="11" fill="${t.muted}">More</text>
    </g>
    <line x1="862" y1="86" x2="862" y2="${H - 36}" stroke="${t.border}" stroke-width="1"/>
    <g transform="translate(${statX}, 98)">
      <text x="0" y="14" font-family="JBMono, monospace" font-size="11" fill="${t.muted}" letter-spacing="1.2">TOTAL</text>
      <text x="0" y="42" font-family="JBMono, monospace" font-size="28" font-weight="700" fill="${t.text}">${gh.totalContributions}</text>
      <text x="0" y="76" font-family="JBMono, monospace" font-size="11" fill="${t.muted}" letter-spacing="1.2">CURRENT STREAK</text>
      <text x="0" y="102" font-family="JBMono, monospace" font-size="22" font-weight="700" fill="${t.text}">${current.len} days</text>
      <text x="148" y="102" font-family="JBMono, monospace" font-size="11" fill="${t.muted}">${escapeXml(currentRange)}</text>
      <text x="0" y="132" font-family="JBMono, monospace" font-size="11" fill="${t.muted}" letter-spacing="1.2">LONGEST STREAK</text>
      <text x="0" y="158" font-family="JBMono, monospace" font-size="22" font-weight="700" fill="${t.text}">${longest.len} days</text>
      <text x="148" y="158" font-family="JBMono, monospace" font-size="11" fill="${t.muted}">${escapeXml(longestRange)}</text>
    </g>
  `;

  return wrapSvg({ width: W, height: H, title: 'Contribution Streak', css, body });
}

async function renderProjectsHeading(mode, t) {
  const W = 1280;
  const H = 72;
  const fontCss = await buildFontFaceCss('PROJECTS Selected repositories 4');
  const body = `
    <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="16" fill="${t.card}" stroke="${t.border}" stroke-width="1.5"/>
    <rect x="30" y="29" width="12" height="12" rx="3" fill="${t.squares[4]}"/>
    <text x="54" y="40" font-family="JBMono, monospace" font-size="13" font-weight="700" fill="${t.text}" letter-spacing="1.6">PROJECTS</text>
    <text x="${W - 32}" y="40" text-anchor="end" font-family="JBMono, monospace" font-size="12" fill="${t.muted}">Selected repositories</text>
  `;
  return wrapSvg({ width: W, height: H, title: 'Projects Heading', css: fontCss, body });
}

async function renderProjectCard(mode, t, proj, idx) {
  const W = 630;
  const H = 176;
  const textUsed = `${proj.name} ${proj.description} ${proj.language} ${(proj.tags || []).join(' ')} ↗`;
  const fontCss = await buildFontFaceCss(textUsed);

  let tagsSvg = '';
  let tx = 32;
  for (const tag of (proj.tags || []).slice(0, 3)) {
    const tw = Math.max(46, tag.length * 7.8 + 18);
    tagsSvg += `
      <rect x="${tx}" y="128" width="${tw}" height="24" rx="6" fill="${t.badgeBg}" stroke="${t.border}" stroke-width="1"/>
      <text x="${tx + tw / 2}" y="144" text-anchor="middle" font-family="JBMono, monospace" font-size="11" fill="${t.badgeText}">${escapeXml(tag)}</text>
    `;
    tx += tw + 8;
  }

  const delay = (idx * 0.15).toFixed(2);
  const css = `
    ${fontCss}
    .p-dot {
      animation: dotBeat 12s ease-in-out infinite;
      animation-delay: ${delay}s;
    }
    @keyframes dotBeat {
      0%, 100% { opacity: 0.4; }
      15%, 80% { opacity: 1; }
    }
  `;

  const body = `
    <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="16" fill="${t.card}" stroke="${t.border}" stroke-width="1.5"/>
    <rect class="p-dot" x="32" y="32" width="12" height="12" rx="3" fill="${t.squares[4]}"/>
    <text x="54" y="43" font-family="JBMono, monospace" font-size="18" font-weight="700" fill="${t.text}">${escapeXml(proj.name)}</text>
    <text x="${W - 32}" y="43" text-anchor="end" font-family="JBMono, monospace" font-size="13" fill="${t.muted}">${escapeXml(proj.language)}</text>
    <text x="32" y="84" font-family="JBMono, monospace" font-size="13" fill="${t.muted}">${escapeXml(proj.description)}</text>
    ${tagsSvg}
  `;

  return wrapSvg({ width: W, height: H, title: proj.name, css, body });
}

async function renderLinkCard(mode, t, link) {
  const W = 634;
  const H = 88;
  const textUsed = `${link.label} ${link.value}`;
  const fontCss = await buildFontFaceCss(textUsed);
  const iconSvg = getIconSvgInner(link.icon, t.text);

  const body = `
    <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="16" fill="${t.card}" stroke="${t.border}" stroke-width="1.5"/>
    <rect x="24" y="20" width="48" height="48" rx="12" fill="${t.panel}" stroke="${t.border}" stroke-width="1"/>
    <svg x="36" y="32" width="24" height="24" viewBox="0 0 24 24">${iconSvg}</svg>
    <text x="88" y="41" font-family="JBMono, monospace" font-size="15" font-weight="700" fill="${t.text}">${escapeXml(link.label)}</text>
    <text x="88" y="61" font-family="JBMono, monospace" font-size="12" fill="${t.muted}">${escapeXml(link.value)}</text>
    <rect x="${W - 44}" y="38" width="12" height="12" rx="3" fill="${t.squares[3]}"/>
  `;

  return wrapSvg({ width: W, height: H, title: link.label, css: fontCss, body });
}

async function renderFooter(mode, t) {
  const W = 1280;
  const H = 104;
  const textUsed = '$ git push origin main Everything up-to-date';
  const fontCss = await buildFontFaceCss(textUsed);

  const bars = 32;
  const barX = 42;
  const barY = 58;
  const bw = 12;
  const bgap = 5;
  let barSvg = '';
  for (let i = 0; i < bars; i++) {
    const delay = (i * 0.045).toFixed(3);
    barSvg += `<rect class="fb" x="${barX + i * (bw + bgap)}" y="${barY}" width="${bw}" height="12" rx="2.5" fill="${t.squares[i > bars - 6 ? 4 : 3]}" style="animation-delay:${delay}s"/>`;
  }

  const css = `
    ${fontCss}
    .fb {
      opacity: 1;
      animation: fbFill 14s ease-in-out infinite;
    }
    @keyframes fbFill {
      0%, 76%, 94%, 100% { opacity: 1; }
      83%, 87% { opacity: 0.2; }
    }
    .done-msg {
      opacity: 1;
      animation: doneFade 14s ease infinite;
    }
    @keyframes doneFade {
      0%, 76%, 94%, 100% { opacity: 1; }
      83%, 88% { opacity: 0.25; }
    }
  `;

  const body = `
    <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="16" fill="${t.card}" stroke="${t.border}" stroke-width="1.5"/>
    <text x="42" y="40" font-family="JBMono, monospace" font-size="14" fill="${t.text}">
      <tspan fill="${t.muted}">$ </tspan>git push origin main
    </text>
    ${barSvg}
    <text class="done-msg" x="${W - 42}" y="68" text-anchor="end" font-family="JBMono, monospace" font-size="13" font-weight="700" fill="${t.text}">Everything up-to-date</text>
  `;

  return wrapSvg({ width: W, height: H, title: 'git push origin main', css, body });
}

function buildReadme() {
  const pic = (name, alt, width) => `<picture>
  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="profile/cards/${name}-light.svg" />
  <img alt="${escapeXml(alt)}" src="profile/cards/${name}-dark.svg" width="${width}" />
</picture>`;

  const linkBtns = config.links
    .map((l) => `<a href="${l.url}">${pic(`link-${l.id}`, `${l.label} — ${l.value}`, '49.5%')}</a>`);

  return `<div align="center">

${pic('header', `${config.username} — ${config.role}`, '100%')}

${pic('about', 'About — git log', '100%')}

${pic('stack', 'VIBECODE', '100%')}

${pic('stats', 'GitHub Stats', '49.5%')}
${pic('languages', 'Languages Breakdown', '49.5%')}

${pic('streak', 'Contribution Streak', '100%')}

${linkBtns[0]}
${linkBtns[1]}

${pic('footer', 'git push origin main — Everything up-to-date', '100%')}

</div>
`;
}

async function main() {
  await fs.mkdir(cardsDir, { recursive: true });
  let gh;
  try {
    gh = JSON.parse(await fs.readFile(dataPath, 'utf8'));
  } catch {
    gh = sampleDataFallback();
    console.log('Using labeled sample data (profile/data/github.json not found).');
  }

  const avatarPixels = await readAvatarGrid();

  const writes = [];
  for (const mode of ['light', 'dark']) {
    const t = config.theme[mode];
    const push = (name, promise) =>
      promise.then((svg) => writes.push(fs.writeFile(path.join(cardsDir, `${name}-${mode}.svg`), svg, 'utf8')));

    await push('header', renderHeader(mode, t, avatarPixels));
    await push('about', renderAbout(mode, t));
    await push('stack', renderStack(mode, t));
    await push('stats', renderStats(mode, t, gh));
    await push('languages', renderLanguages(mode, t, gh));
    await push('streak', renderStreak(mode, t, gh));
    for (const l of config.links) {
      await push(`link-${l.id}`, renderLinkCard(mode, t, l));
    }
    await push('footer', renderFooter(mode, t));
  }

  await Promise.all(writes);
  await fs.writeFile(readmePath, buildReadme(), 'utf8');
  console.log(`Rendered ${writes.length} SVG cards into profile/cards/ and updated README.md`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
