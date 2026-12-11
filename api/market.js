'use strict';
// Chart OHLCV + transaksi terbaru per pool. COINGECKO_API_KEY hanya di env Vercel.
// tf: 1m|2m|3m|4m|5m|10m|15m|30m|1jm|2jm|3jm|4jm|1hari|2hari|3hari|1bulan|1tahun
// (yang tidak didukung langsung sumber diagregasi di lib/market.js dari candle dasar;
// alias lama 1h/1j/4h/4j/1d diterima, tf asing jatuh ke 1m).
const { poolMarket } = require('../lib/market');
const { rateLimited } = require('../lib/ratelimit');
module.exports = async (req, res) => {
  if (rateLimited(req, 120)) return res.status(429).json({ error: 'Terlalu banyak permintaan. Tunggu sebentar.' });
  try {
    const q = req.query || {};
    const d = await poolMarket(q.pool, q.mint, q.tf || '1m');
    res.setHeader('cache-control', 'public, max-age=10, s-maxage=20, stale-while-revalidate=60, stale-if-error=600');
    res.status(200).json(d);
  } catch (e) {
    res.status(400).json({ error: String((e && e.message) || e) });
  }
};
