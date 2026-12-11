'use strict';

/*
 * Normalisasi link komunitas dari metadata pihak ketiga.
 *
 * Metadata token dapat diisi siapa saja, jadi link TIDAK pernah dianggap
 * terverifikasi hanya karena muncul di DexScreener/CoinGecko. Fungsi ini
 * hanya memastikan URL aman secara bentuk:
 * - HTTPS saja, tanpa kredensial tertanam / port aneh / host lokal / IP.
 * - X, Discord, dan Telegram harus memakai host resmi persis (bukan
 *   subdomain lookalike seperti x.com.evil.example).
 * - Website tidak boleh URL shortener atau halaman marketplace/explorer
 *   yang menyamar sebagai website proyek.
 * Query/hash dibuang untuk mengurangi tracking dan parameter jebakan.
 */

const LABELS = {x:'X', discord:'Discord', telegram:'Telegram', website:'Website'};
const ORDER = {x:0, discord:1, telegram:2, website:3};

const SHORTENERS = new Set([
  'bit.ly','tinyurl.com','t.co','goo.gl','ow.ly','is.gd','buff.ly','rebrand.ly',
  'shorturl.at','cutt.ly','rb.gy','s.id','linktr.ee','beacons.ai'
]);

/* Host ini adalah halaman data/market, bukan website resmi proyek. */
const NOT_PROJECT_WEBSITE = [
  'dexscreener.com','geckoterminal.com','coingecko.com','coinmarketcap.com',
  'rugcheck.xyz','solscan.io','pump.fun','jup.ag','raydium.io','orca.so',
  'birdeye.so','photon-sol.tinyastro.io','gmgn.ai','dexview.com','dextools.io'
];

function hostIs(host, domain) {
  return host === domain || host.endsWith('.' + domain);
}

function isIpOrLocal(host) {
  return host === 'localhost' || host.endsWith('.localhost') ||
    host.endsWith('.local') || host.endsWith('.internal') ||
    /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(':');
}

function parseHttpsUrl(raw) {
  if (typeof raw !== 'string') return null;
  const value = raw.trim();
  if (!value || value.length > 2048 || /[\u0000-\u0020\u007f]/.test(value)) return null;
  let url;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password) return null;
  if (url.port && url.port !== '443') return null;
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!host.includes('.') || isIpOrLocal(host)) return null;
  url.hostname = host;
  url.port = '';
  url.search = '';
  url.hash = '';
  return url;
}

function cleanPath(url) {
  const parts = url.pathname.split('/').filter(Boolean).map(part => {
    try { return decodeURIComponent(part); } catch { return part; }
  });
  return parts;
}

function makeLink(type, url, display, source) {
  return {
    type,
    label: LABELS[type],
    url,
    display,
    source: source || 'Metadata token',
    verified: false,
    verificationLabel: 'Belum terverifikasi'
  };
}

function normalizeX(url, source) {
  const parts = cleanPath(url);
  if (!parts.length) return null;
  const [first, second, third] = parts;

  if (first === 'i' && second === 'communities' && /^[A-Za-z0-9_-]{1,64}$/.test(third || '')) {
    return makeLink('x', `https://x.com/i/communities/${third}`, 'Komunitas X', source);
  }
  if (!/^[A-Za-z0-9_]{1,15}$/.test(first)) return null;
  const reserved = new Set(['home','explore','search','settings','login','signup','i','intent','share','hashtag']);
  if (reserved.has(first.toLowerCase())) return null;
  if (second === 'status' && /^\d{5,30}$/.test(third || '')) {
    return makeLink('x', `https://x.com/${first}/status/${third}`, `@${first} • post`, source);
  }
  return makeLink('x', `https://x.com/${first}`, `@${first}`, source);
}

function normalizeDiscord(url, source) {
  const host = url.hostname;
  const parts = cleanPath(url);
  let code = null;
  if (host === 'discord.gg') code = parts[0];
  else if ((hostIs(host, 'discord.com') || hostIs(host, 'discordapp.com')) &&
           (parts[0] === 'invite' || parts[0] === 'invites')) code = parts[1];
  if (!code || !/^[A-Za-z0-9-]{2,64}$/.test(code)) return null;
  return makeLink('discord', `https://discord.gg/${code}`, `discord.gg/${code}`, source);
}

function normalizeTelegram(url, source) {
  const parts = cleanPath(url);
  if (!parts.length) return null;
  if (parts[0] === 'joinchat' && /^[A-Za-z0-9_-]{5,64}$/.test(parts[1] || '')) {
    return makeLink('telegram', `https://t.me/joinchat/${parts[1]}`, 'Grup Telegram (undangan)', source);
  }
  const handle = parts[0].replace(/^@/, '');
  if (/^\+[A-Za-z0-9_-]{5,64}$/.test(handle)) {
    return makeLink('telegram', `https://t.me/${handle}`, 'Grup Telegram (undangan)', source);
  }
  if (!/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(handle)) return null;
  return makeLink('telegram', `https://t.me/${handle}`, `@${handle}`, source);
}

function normalizeWebsite(url, source) {
  const host = url.hostname;
  if (SHORTENERS.has(host)) return null;
  if (NOT_PROJECT_WEBSITE.some(domain => hostIs(host, domain))) return null;
  /* Tampilkan host persis agar user bisa memeriksa ejaan domain. */
  const display = host.replace(/^www\./, '');
  return makeLink('website', url.toString(), display, source);
}

/**
 * Klasifikasikan URL berdasarkan host resmi, bukan label dari metadata.
 * Label "Twitter" yang menunjuk discord.gg tetap menjadi Discord; label
 * "Website" yang menunjuk x.com.evil.example ditolak.
 */
function normalizeSocialUrl(raw, source) {
  const url = parseHttpsUrl(raw);
  if (!url) return null;
  const host = url.hostname;
  if (host === 'x.com' || host === 'www.x.com' || host === 'twitter.com' ||
      host === 'www.twitter.com' || host === 'mobile.twitter.com') {
    return normalizeX(url, source);
  }
  if (host === 'discord.gg' || hostIs(host, 'discord.com') || hostIs(host, 'discordapp.com')) {
    return normalizeDiscord(url, source);
  }
  if (host === 't.me' || host === 'www.t.me' || host === 'telegram.me' ||
      host === 'www.telegram.me' || host === 'telegram.dog') {
    return normalizeTelegram(url, source);
  }
  /* Lookalike brand sosial ditolak total, bukan diturunkan jadi website:
     x.com.evil.example, discord-login.example, telegram-claim.example, dll. */
  if (['x.com.','twitter.com.','discord.gg.','discord.com.','discordapp.com.','t.me.','telegram.me.']
      .some(prefix => host.startsWith(prefix))) return null;
  if (host.split('.').some(label =>
      /(?:twitter|discord|telegram)/.test(label) || /^x[-_]/.test(label) || /[-_]x$/.test(label))) return null;
  /* Host sosial lain tidak dipromosikan menjadi "website proyek". */
  if (['instagram.com','facebook.com','youtube.com','youtu.be','tiktok.com','douyin.com','xiaohongshu.com','weibo.com','bilibili.com','reddit.com','medium.com','github.com']
      .some(domain => hostIs(host, domain))) return null;
  return normalizeWebsite(url, source);
}

function fromTwitterHandle(raw, source) {
  if (typeof raw !== 'string') return null;
  const value = raw.trim().replace(/^@/, '');
  if (/^https:\/\//i.test(value)) return normalizeSocialUrl(value, source);
  const match = value.match(/^([A-Za-z0-9_]{1,15})(?:\/status\/(\d{5,30}))?$/);
  if (!match) return null;
  return normalizeSocialUrl(
    `https://x.com/${match[1]}${match[2] ? `/status/${match[2]}` : ''}`, source);
}

function fromTelegramHandle(raw, source) {
  if (typeof raw !== 'string') return null;
  const value = raw.trim().replace(/^@/, '');
  if (/^https:\/\//i.test(value)) return normalizeSocialUrl(value, source);
  if (!/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(value)) return null;
  return normalizeSocialUrl(`https://t.me/${value}`, source);
}

function dedupeAndSort(links) {
  const byKey = new Map();
  for (const link of links.filter(Boolean)) {
    const key = `${link.type}:${link.url.toLowerCase()}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, {...link, sources:[link.source]});
    } else if (!existing.sources.includes(link.source)) {
      existing.sources.push(link.source);
      existing.source = existing.sources.join(' + ');
    }
  }
  return [...byKey.values()]
    .sort((a,b) => ORDER[a.type] - ORDER[b.type] || a.display.localeCompare(b.display))
    .slice(0, 12);
}

/** Link DexScreener: [{type:'twitter'|'telegram'|'discord',url}, {label:'Website',url}] */
function socialsFromDexScreener(links) {
  if (!Array.isArray(links)) return [];
  return dedupeAndSort(links.map(link =>
    normalizeSocialUrl(link && link.url, 'DexScreener')));
}

/** Metadata CoinGecko Onchain / GeckoTerminal token info. */
function socialsFromCoinGecko(info, source = 'CoinGecko/GeckoTerminal') {
  if (!info || typeof info !== 'object') return [];
  const links = [
    fromTwitterHandle(info.twitter_handle ?? info.twitter, source),
    normalizeSocialUrl(info.discord_url ?? info.discord, source),
    fromTelegramHandle(info.telegram_handle ?? info.telegram, source)
  ];
  for (const website of Array.isArray(info.websites) ? info.websites : []) {
    links.push(normalizeSocialUrl(website, source));
  }
  return dedupeAndSort(links);
}

function mergeSocials(...groups) {
  return dedupeAndSort(groups.flat());
}

module.exports = {
  normalizeSocialUrl,
  socialsFromDexScreener,
  socialsFromCoinGecko,
  mergeSocials
};
