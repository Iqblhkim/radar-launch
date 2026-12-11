'use strict';
const assets = { ...require('../lib/brand-assets'), ...require('../lib/screenshot-assets') };
// Sajikan PNG brand + screenshot README dari base64 tertanam.
// Diakses lewat rewrite vercel.json: /logo.png, /apple-touch-icon.png,
// /favicon-32.png, /screenshots/feed.png, /screenshots/filters.png, /screenshots/detail.png
module.exports = (req, res) => {
  const name = new URL(req.url, 'http://localhost').searchParams.get('name');
  const b64 = Object.prototype.hasOwnProperty.call(assets, name) ? assets[name] : null;
  if (!b64) { res.status(404).json({ error: 'asset tidak ditemukan' }); return; }
  const buf = Buffer.from(b64, 'base64');
  res.writeHead(200, {
    'content-type': 'image/png',
    'content-length': buf.length,
    'cache-control': 'public, max-age=86400, immutable',
  });
  res.end(buf);
};
