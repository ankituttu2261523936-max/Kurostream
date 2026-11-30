'use strict';

const fs = require('node:fs');
const path = require('node:path');

const POSTERS = [
  {
    file: 'crimson-blade.svg',
    title: 'CRIMSON BLADE',
    subtitle: 'ECLIPSE',
    tag: 'HINDI DUB',
    c1: '#1a0610',
    c2: '#b91c1c',
    accent: '#fb7185',
    kanji: '紅蓮の刃',
  },
  {
    file: 'neon-ronin.svg',
    title: 'NEON RONIN',
    subtitle: '2099',
    tag: 'CYBERPUNK',
    c1: '#041224',
    c2: '#0284c7',
    accent: '#22d3ee',
    kanji: 'ネオン浪人',
  },
  {
    file: 'astral-shrine.svg',
    title: 'ASTRAL SHRINE',
    subtitle: 'CHRONICLES',
    tag: 'MYSTERY',
    c1: '#170a2e',
    c2: '#7c3aed',
    accent: '#e879f9',
    kanji: '星辰の社',
  },
  {
    file: 'skyward-mecha.svg',
    title: 'SKYWARD MECHA',
    subtitle: 'HORIZON',
    tag: 'MECHA',
    c1: '#091926',
    c2: '#ea580c',
    accent: '#fbbf24',
    kanji: '蒼穹機甲',
  },
  {
    file: 'shadow-lotus.svg',
    title: 'SHADOW LOTUS',
    subtitle: 'ACADEMY',
    tag: 'MARTIAL ARTS',
    c1: '#071d18',
    c2: '#059669',
    accent: '#34d399',
    kanji: '影蓮学園',
  },
  {
    file: 'starlight-alchemist.svg',
    title: 'STARLIGHT',
    subtitle: 'ALCHEMIST',
    tag: 'FANTASY',
    c1: '#1f1129',
    c2: '#d97706',
    accent: '#fde047',
    kanji: '星光錬金',
  },
];

function buildPosterSvg(item) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" width="400" height="600">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${item.c1}"/>
      <stop offset="55%" stop-color="#0a0a12"/>
      <stop offset="100%" stop-color="${item.c2}"/>
    </linearGradient>
    <radialGradient id="moon" cx="50%" cy="32%" r="36%">
      <stop offset="0%" stop-color="${item.accent}" stop-opacity="0.95"/>
      <stop offset="55%" stop-color="${item.c2}" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="${item.c1}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="400" height="600" fill="url(#bg)"/>
  <circle cx="200" cy="195" r="150" fill="url(#moon)"/>
  <circle cx="200" cy="195" r="95" fill="none" stroke="${item.accent}" stroke-opacity="0.45" stroke-width="2" stroke-dasharray="10 6"/>
  <path d="M90 420 L200 130 L310 420 Z" fill="#08080f" fill-opacity="0.72"/>
  <path d="M168 420 L200 225 L232 420 Z" fill="${item.accent}" fill-opacity="0.24"/>
  <line x1="60" y1="350" x2="340" y2="145" stroke="${item.accent}" stroke-width="3" stroke-opacity="0.85"/>
  <circle cx="95" cy="95" r="2" fill="#fff" fill-opacity="0.8"/>
  <circle cx="315" cy="110" r="2.5" fill="#fff" fill-opacity="0.7"/>
  <circle cx="275" cy="70" r="1.5" fill="${item.accent}" fill-opacity="0.9"/>
  <rect x="24" y="24" width="128" height="28" rx="6" fill="#000" fill-opacity="0.6" stroke="${item.accent}" stroke-opacity="0.6"/>
  <text x="88" y="43" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="${item.accent}" letter-spacing="1.5">${item.tag}</text>
  <text x="200" y="475" text-anchor="middle" font-family="system-ui, sans-serif" font-size="18" font-weight="600" fill="${item.accent}" letter-spacing="4">${item.kanji}</text>
  <text x="200" y="518" text-anchor="middle" font-family="system-ui, sans-serif" font-size="30" font-weight="900" fill="#ffffff" letter-spacing="1.5">${item.title}</text>
  <text x="200" y="550" text-anchor="middle" font-family="system-ui, sans-serif" font-size="19" font-weight="700" fill="#cbd5e1" letter-spacing="5">${item.subtitle}</text>
</svg>`;
}

function buildBannerSvg(item) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 640" width="1280" height="640">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="0.9">
      <stop offset="0%" stop-color="#07070d"/>
      <stop offset="48%" stop-color="${item.c1}"/>
      <stop offset="100%" stop-color="${item.c2}"/>
    </linearGradient>
    <radialGradient id="orb" cx="72%" cy="42%" r="40%">
      <stop offset="0%" stop-color="${item.accent}" stop-opacity="0.85"/>
      <stop offset="50%" stop-color="${item.c2}" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="#000" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1280" height="640" fill="url(#bg)"/>
  <circle cx="910" cy="270" r="280" fill="url(#orb)"/>
  <circle cx="910" cy="270" r="175" fill="none" stroke="${item.accent}" stroke-opacity="0.4" stroke-width="2" stroke-dasharray="16 10"/>
  <path d="M560 640 L890 120 L1180 640 Z" fill="#07070d" fill-opacity="0.65"/>
  <line x1="600" y1="490" x2="1170" y2="120" stroke="${item.accent}" stroke-width="4" stroke-opacity="0.8"/>
  <line x1="650" y1="530" x2="1210" y2="175" stroke="#ffffff" stroke-width="1.5" stroke-opacity="0.35"/>
  <text x="910" y="540" text-anchor="middle" font-family="system-ui, sans-serif" font-size="38" font-weight="800" fill="${item.accent}" fill-opacity="0.4" letter-spacing="10">${item.kanji}</text>
</svg>`;
}

function ensureDemoAssets(publicDir) {
  const postersDir = path.join(publicDir, 'media', 'posters');
  const bannersDir = path.join(publicDir, 'media', 'banners');
  const subsDir = path.join(publicDir, 'media', 'subtitles');
  fs.mkdirSync(postersDir, { recursive: true });
  fs.mkdirSync(bannersDir, { recursive: true });
  fs.mkdirSync(subsDir, { recursive: true });

  for (const item of POSTERS) {
    const posterPath = path.join(postersDir, item.file);
    if (!fs.existsSync(posterPath)) {
      fs.writeFileSync(posterPath, buildPosterSvg(item), 'utf8');
    }
    const bannerFile = item.file.replace('.svg', '-banner.svg');
    const bannerPath = path.join(bannersDir, bannerFile);
    if (!fs.existsSync(bannerPath)) {
      fs.writeFileSync(bannerPath, buildBannerSvg(item), 'utf8');
    }
  }

  const subtitles = {
    'demo-en.vtt': `WEBVTT

00:00:01.000 --> 00:00:04.500
[Wind howling over Kyoto-9 Sector]
The eclipse barrier is fracturing faster than expected!

00:00:05.000 --> 00:00:09.000
Hold your stance. When the Crimson Seal ignites, strike the core.

00:00:09.500 --> 00:00:14.000
KuroStream Demo Audio — English Track Active
`,
    'demo-hi.vtt': `WEBVTT

00:00:01.000 --> 00:00:04.500
[Kyoto-9 ke aasman mein toofan]
Grahan ka suraksha kawach ummeed se zyada tezi se toot raha hai!

00:00:05.000 --> 00:00:09.000
Apni jagah mat chhodna. Jaise hi Crimson Seal chamke, waar karo!

00:00:09.500 --> 00:00:14.000
KuroStream Demo Audio — Hindi Dubbed Track Active
`,
    'demo-ja.vtt': `WEBVTT

00:00:01.000 --> 00:00:04.500
[第9京都の上空に吹き荒れる嵐]
蝕の結界が予想以上の速さで崩れている！

00:00:05.000 --> 00:00:09.000
構えろ。紅蓮の印が灯った瞬間、核を貫け！

00:00:09.500 --> 00:00:14.000
KuroStream Demo Audio — 日本語音声トラック有効
`,
  };

  for (const [name, body] of Object.entries(subtitles)) {
    const filePath = path.join(subsDir, name);
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, body, 'utf8');
    }
  }
}

module.exports = { ensureDemoAssets };
