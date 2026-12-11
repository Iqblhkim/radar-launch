# Radar Launch — Token Solana Terbaru

Web radar pool/token Solana yang baru launching untuk menemukan kandidat lebih awal, dengan risiko ditampilkan di depan. Bahasa Indonesia, mobile-first, benchmark visual RugCheck (dark terminal, skor langsung terbaca) tanpa meniru mentah.

## Fitur MVP
- Feed 40 pool Solana terbaru (3 halaman new pools), auto-refresh 60 detik, cache server 60 detik + stale fallback.
- Skor Aman 0–100 + Momentum 0–100 + verdict LAYAK PANTAU / WASPADA / RISIKO TINGGI.
- Filter: pencarian, likuiditas, umur, volume 1j, mint+freeze mati, sosial, graduated, sembunyikan risiko tinggi; preset + watchlist lokal.
- Detail token: likuiditas, FDV, volume, buy/sell, mint/freeze authority, holder, dev holding, graduation %, GT Score, flag risiko, link DexScreener/GeckoTerminal/RugCheck/Solscan/pump.fun, salin mint.
- Tanpa auto-trade, tanpa janji profit, tanpa connect wallet.

## Sumber data gratis (riset 11 Des 2026)
- **GeckoTerminal public API** `api.geckoterminal.com/api/v2/networks/solana/new_pools` — terverifikasi live 200. Cache ±1 menit, limit publik rendah (~10 req/menit) sehingga server meng-cache 60 detik.
- **Token info** `/networks/solana/tokens/{mint}/info` — mint/freeze authority, holder (sering null untuk token menit pertama), dev holding, graduation, GT Score, sosial. Di-cache 5 menit per mint, concurrency 4.
- **DexScreener** `api.dexscreener.com/token-profiles/latest/v1` — gratis tanpa key; dipakai untuk ikon/sosial token Solana terbaru. Catatan ToS: jangan jadikan klon DexScreener / jual ulang API.
- **CoinGecko Onchain** — bila `COINGECKO_API_KEY` di-set di server, otomatis memakai `pro-api.coingecko.com/api/v3/onchain` (key tidak pernah ke browser).
- **pump.fun frontend API** — endpoint coins yang beredar mengembalikan 404 saat dites 11 Des 2026; tidak dipakai sebagai sumber utama. Token pump tetap muncul lewat new pools (dex Pump.fun) + link pump.fun dari suffix mint.
- Jalur tercepat berikutnya bila perlu detik-pertama: Solana `logsSubscribe` program launchpad (public RPC tidak untuk produksi) — belum di MVP.

## Skor Aman (transparan)
Basis 18. Likuiditas s.d. +22, umur s.d. +12, mint mati +14 / aktif −18, freeze mati +10 / aktif −14, holder s.d. +12, dev rendah +6 / >10% −12, graduated +8, sosial +4, likuiditas <2% FDV −8, tekanan jual −8. Data hilang = flag, bukan dianggap aman.

## Jalan lokal
```bash
npm test
npm start   # http://localhost:8791
```
Opsional: `COINGECKO_API_KEY=... npm start`

## Batasan jujur
- Delay data ±1 menit; bukan feed detik-pertama.
- Holder token sangat baru sering belum tersedia dari sumber gratis.
- LP lock/burn dan konsentrasi top-10 belum termasuk (butuh RPC/indexer tambahan).
- Skor bukan jaminan aman; token baru tetap bisa rug.
