'use strict';
// Proxy Jupiter Swap V2: order (quote + unsigned tx) & execute (signed tx dari wallet user).
// JUPITER_REFERRAL_ACCOUNT / JUPITER_API_KEY hanya di Environment Variables Vercel.
// Server tidak pernah menerima seed/private key dan tidak menandatangani apa pun.
const { getOrder, executeOrder } = require('../lib/swap');
const { rateLimited } = require('../lib/ratelimit');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (rateLimited(req, 60)) return res.status(429).json({ error: 'Terlalu banyak permintaan. Tunggu sebentar.' });
  try {
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    if (b.action === 'order') return res.status(200).json(await getOrder(b));
    if (b.action === 'execute') return res.status(200).json(await executeOrder(b));
    return res.status(400).json({ error: 'action tidak dikenal' });
  } catch (e) {
    return res.status(400).json({ error: String((e && e.message) || e) });
  }
};
