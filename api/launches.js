'use strict';
// Adapter serverless Vercel. COINGECKO_API_KEY (opsional) hanya di Environment Variables Vercel, tidak pernah ke browser/repo.
const { launches } = require('../lib/data');
const { rateLimited } = require('../lib/ratelimit');
module.exports = async (req, res) => {
  if (rateLimited(req, 60)) return res.status(429).json({ error: 'Terlalu banyak permintaan. Tunggu sebentar.' });
  try {
    const d = await launches(req.query && req.query.force === '1', req.query && req.query.stage === 'fast' ? 'fast' : 'full');
    res.setHeader('cache-control', 'public, max-age=15, s-maxage=30, stale-while-revalidate=120, stale-if-error=600');
    res.status(200).json(d);
  } catch (e) {
    res.status(502).json({ error: 'Sumber data tidak merespons. Coba lagi sebentar.' });
  }
};
