# Radar Launch — Solana New-Token Risk Radar

**Live demo:** https://radar-launch.vercel.app  
**Repository:** https://github.com/Iqblhkim/radar-launch  
**Track:** CoinGecko Long Tail — Analytics, Data & Media

Radar Launch turns Solana's newest DEX pools into a readable, shareable risk feed for Indonesian users. Instead of showing a raw list of launches and inviting FOMO, it ranks the newest pools by transparent safety and momentum signals, explains the main risk flags in plain Indonesian, validates community links against common phishing patterns, and lets users share a warning that deep-links to a full token audit.

| Live risk feed | Filters + social icons | Token detail + community links |
|---|---|---|
| <img src="https://radar-launch.vercel.app/screenshots/feed.png" width="260" alt="Radar Launch live Solana new-pool risk feed"> | <img src="https://radar-launch.vercel.app/screenshots/filters.png" width="260" alt="Radar Launch filters and validated social icons"> | <img src="https://radar-launch.vercel.app/screenshots/detail.png" width="260" alt="Radar Launch token detail with anti-phishing community links"> |

## Why this is Analytics, not a reskin of Cek Dulu

| Radar Launch (Analytics) | Cek Dulu (Consumer Apps) |
|---|---|
| Starts from the market: the newest Solana pools as a live feed | Starts from one token link pasted by a user |
| Compares and filters many launches at once | Audits one token before a swap |
| Produces a risk/momentum view of launch conditions | Produces a green/yellow/red pre-swap verdict |
| Helps readers decide what deserves attention or a warning | Helps a buyer decide whether to proceed |
| Share output is a launch warning with an audit deep link | Share output is a verdict card for a chat group |

The products link to each other, but their user job, interface, data flow, and output are different.

## How Coingecko API is used

CoinGecko/GeckoTerminal onchain data is the core of the feed:

- `GET /onchain/networks/solana/new_pools` discovers the newest Solana pools, including pool creation time, DEX, price, reserves/liquidity, FDV, volume, price change, and buy/sell transactions.
- `GET /onchain/networks/solana/tokens/{address}/info` enriches each launch with mint/freeze authority, holders, developer holding, launchpad graduation, GT Score, description, and community metadata.
- When `COINGECKO_API_KEY` is present in the server environment, the app calls CoinGecko Onchain at `https://pro-api.coingecko.com/api/v3/onchain` with the key in a server-side header. The key is never sent to the browser or committed to this repository.
- Without a key, local development falls back to the public GeckoTerminal API, which is CoinGecko's onchain DEX data product. **Production has the server key configured: verified 11 Dec 2026, the live `/api/launches` response reports `CoinGecko Onchain new_pools` as its source.**
- DexScreener token profiles supplement icons/social metadata, and RugCheck's public summary supplements LP-lock data for the top candidates. These are supporting sources; pool discovery and token enrichment are CoinGecko/GeckoTerminal-driven.
- Safety and momentum scores are Radar Launch's own transparent calculations from the source data, not CoinGecko fields. Missing data is shown as a risk/unknown flag instead of being invented.

Attribution is shown in the live UI source line and in this README.

## How Solana is used

- The entire feed is Solana-native: Solana DEX pools, base-token mint addresses, pump.fun and other Solana launch venues, and Solana-specific risks such as mint authority, freeze authority, developer holding, launchpad graduation, and LP lock.
- Token detail links out to Solscan, GeckoTerminal, DexScreener, RugCheck, pump.fun when applicable, and Cek Dulu's full Solana token audit.
- No wallet connection, signing, custody, or auto-trading is required. This is an analytics and warning tool, not a trading bot or financial-advice product.

## Built during the hackathon

Radar Launch was built from scratch on 11 Dec 2026, during the 1–15 Dec build window: live new-pool ingestion, progressive loading, safety/momentum scoring, filters and watchlist, token detail, LP-lock enrichment for top candidates, anti-phishing community-link validation, shareable warnings, branding, tests, and Vercel deployment.

## Run locally

Requirements: Node.js 18 or newer. No npm dependencies.

```bash
npm test
npm start
# open http://localhost:8791
```

Optional CoinGecko Onchain mode:

```bash
cp .env.example .env
# set COINGECKO_API_KEY in your shell or hosting environment; never commit a real key
COINGECKO_API_KEY=your_server_key npm start
```

On Vercel, set `COINGECKO_API_KEY` under Project Settings → Environment Variables for Production, then redeploy. Verify `https://radar-launch.vercel.app/api/launches?stage=full` reports `CoinGecko Onchain new_pools` in its `source` field.

## Honest limitations

- Data can lag by about a minute; this is not a first-second launch feed.
- Holder data is often unavailable for tokens that are only minutes old.
- LP lock is enriched for the top 12 candidates per refresh to respect public API limits; other tokens are explicitly marked unchecked and linked to a full audit.
- Community links are URL-validated but not ownership-verified; token metadata can be spoofed.
- Scores summarize observable risk. They do not guarantee safety, survival, or profit.

---


Web radar pool/token Solana yang baru launching untuk menemukan kandidat lebih awal, dengan risiko ditampilkan di depan. Bahasa Indonesia, mobile-first, benchmark visual RugCheck (dark terminal, skor langsung terbaca) tanpa meniru mentah.

## Fitur MVP
- Feed 40 pool Solana terbaru (3 halaman new pools), auto-refresh 60 detik. **Progressive loading:** snapshot lokal → tahap cepat pool saja (`?stage=fast`, ~2,5 dtk terukur) → tahap full (+info token + LP lock kandidat teratas); cache server 60 detik + stale-while-revalidate.
- Skor Aman 0–100 + Momentum 0–100 + verdict LAYAK PANTAU / WASPADA / RISIKO TINGGI.
- Filter: pencarian, likuiditas, umur, volume 1j, mint+freeze mati, sosial, graduated, sembunyikan risiko tinggi; preset + watchlist lokal.
- Detail token: likuiditas, FDV, volume, buy/sell, mint/freeze authority, holder, dev holding, graduation %, GT Score, **LP terkunci (RugCheck, 12 kandidat teratas)**, metadata mutable, flag risiko, link DexScreener/GeckoTerminal/RugCheck/Solscan/pump.fun, salin mint.
- **Akses komunitas:** ikon X, Discord, Telegram, dan website di list + tombol lengkap di detail, digabung dari metadata DexScreener dan CoinGecko/GeckoTerminal. URL divalidasi anti-phishing (HTTPS, host sosial resmi persis, tanpa kredensial/IP/localhost/shortener, query tracking dibuang), tetapi selalu ditandai **belum terverifikasi** karena metadata token bisa dipalsukan.
- **Loop ke Cek Dulu:** tombol "🛡️ Cek Dulu — audit penuh" (deep link `cek-dulu-two.vercel.app/?q=<mint>`) + "Bagikan peringatan" (teks siap tempel ke grup berisi verdict, risiko, dan link audit).
- **Detail ala DexScreener:** logo token besar di header detail (fallback inisial bila gambar kosong/gagal; logo kecil juga di list), chart candlestick besar dengan chips timeframe scroll horizontal **1m 2m 3m 4m 5m 10m 15m 30m 1jm 2jm 3jm 4jm 1 hari 2 hari 3 hari 1 bulan 1 tahun** (OHLCV CoinGecko Onchain/GeckoTerminal per pool; timeframe yang tidak didukung langsung sumber diagregasi dari candle dasar, token baru tampil sejujur datanya, fallback sparkline dari harga transaksi), statistik likuiditas/FDV/volume/buy-sell, dan **transaksi terbaru** buy/sell (300 terakhir/24 jam, USD + jumlah token + wallet + link Solscan), refresh 30 detik saat detail terbuka.
- **Panel Beli/Jual di dalam Radar** via Jupiter Swap V2 (`/order` + `/execute`): connect semua wallet Solana injected (Phantom, Bitget/BitKeep, Solflare, Backpack, OKX, Trust, provider umum `window.solana`, dan Wallet Standard) lewat picker, quote dengan fee transparan, user sign sendiri di wallet pilihannya. Fee referral Radar 50 bps (0,50%; Jupiter mengambil 20% darinya) aktif setelah setup `docs/JUPITER-REFERRAL-SETUP.md`; sebelum itu swap jalan tanpa fee Radar dan UI menandainya jujur. Server tidak pernah menerima seed/private key.
- Tanpa auto-trade, tanpa janji profit. Connect wallet hanya saat user memilih swap.

## Sumber data gratis (riset 11 Des 2026)
- **GeckoTerminal public API** `api.geckoterminal.com/api/v2/networks/solana/new_pools` — terverifikasi live 200. Cache ±1 menit, limit publik rendah (~10 req/menit) sehingga server meng-cache 60 detik.
- **Token info** `/networks/solana/tokens/{mint}/info` — mint/freeze authority, holder (sering null untuk token menit pertama), dev holding, graduation, GT Score, sosial. Di-cache 5 menit per mint, concurrency 4.
- **DexScreener** `api.dexscreener.com/token-profiles/latest/v1` — gratis tanpa key; dipakai untuk ikon/sosial token Solana terbaru. Catatan ToS: jangan jadikan klon DexScreener / jual ulang API.
- **CoinGecko Onchain** — bila `COINGECKO_API_KEY` di-set di server, otomatis memakai `pro-api.coingecko.com/api/v3/onchain` (key tidak pernah ke browser).
- **pump.fun frontend API** — endpoint coins yang beredar mengembalikan 404 saat dites 11 Des 2026; tidak dipakai sebagai sumber utama. Token pump tetap muncul lewat new pools (dex Pump.fun) + link pump.fun dari suffix mint.
- Jalur tercepat berikutnya bila perlu detik-pertama: Solana `logsSubscribe` program launchpad (public RPC tidak untuk produksi) — belum di MVP.

## Skor Aman (transparan)
Basis 18. Likuiditas s.d. +22, umur s.d. +12, mint mati +14 / aktif −18, freeze mati +10 / aktif −14, holder s.d. +12, dev rendah +6 / >10% −12, graduated +8, sosial +4, likuiditas <2% FDV −8, tekanan jual −8, LP terkunci ≥50% +6 / 0% −6, ditandai rugged −40, metadata mutable = flag. Data hilang = flag, bukan dianggap aman.

## Jalan lokal
```bash
npm test
npm start   # http://localhost:8791
```
Opsional: `COINGECKO_API_KEY=... npm start`

## Batasan jujur
- Delay data ±1 menit; bukan feed detik-pertama.
- Holder token sangat baru sering belum tersedia dari sumber gratis.
- LP lock hanya untuk 12 kandidat teratas per refresh (hemat API publik); token lain ditandai "belum dicek" dan diarahkan ke audit Cek Dulu. Konsentrasi top-10 belum termasuk.
- Skor bukan jaminan aman; token baru tetap bisa rug.
- Link komunitas bukan bukti resmi: validasi hanya memeriksa bentuk/host URL, bukan kepemilikan akun atau domain. Jangan connect wallet atau menandatangani transaksi dari link tersebut.
