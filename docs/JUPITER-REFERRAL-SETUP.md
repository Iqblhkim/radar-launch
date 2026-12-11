# Setup Jupiter Referral untuk Radar Launch (komisi 50 bps)

Kode swap sudah siap: setiap swap di dalam Radar memasang
`referralAccount` + `referralFee=50` (0,50%) ke Jupiter Swap V2.
Jupiter mengambil 20% dari fee itu, jadi bagian Radar = 0,40% dari nilai swap,
dibayar dalam token fee (prioritas Jupiter: biasanya SOL/USDC/USDT).
Fee tampil transparan di panel Beli/Jual sebelum user sign.

Yang belum bisa dilakukan kode: **membuat referral account on-chain** —
itu wajib ditandatangani wallet pemilik (Phantom kamu). Jangan pernah
memberikan seed phrase/private key ke siapa pun, termasuk Novi.

## Satu langkah untuk kamu (±5 menit, siapkan ±0,02 SOL untuk rent+fee)

1. Buka **https://referral.jup.ag/** di browser Phantom (HP), connect wallet
   yang mau menerima komisi.
2. Buat **Referral Account** (project: Jupiter Ultra Referral Project,
   `DkiqsTrw1u1bYFumumC7sCG2S8K25qc2vemJFHyW2wJc`) — sign transaksi di Phantom.
3. Di dashboard yang sama, buat **Referral Token Account** untuk tiga mint:
   - SOL `So11111111111111111111111111111111111111112`
   - USDC `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`
   - USDT `Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB`
   (tiap akun = 1 transaksi sign + rent ±0,002 SOL; mint lain bisa ditambah nanti)
4. Salin alamat **Referral Account** dari dashboard, kirim ke Novi
   (alamat publik, aman dibagikan).
5. Novi pasang sebagai Environment Variable Vercel
   `JUPITER_REFERRAL_ACCOUNT=<alamat itu>` lalu redeploy. Selesai —
   komisi mulai masuk, bisa di-claim dari dashboard referral kapan pun.

## Perilaku sebelum setup selesai

- `JUPITER_REFERRAL_ACCOUNT` kosong → swap tetap jalan, tanpa fee Radar
  (hanya fee standar Jupiter), UI menampilkan catatan jujur.
- Env terisi tapi akun belum terinisialisasi → Jupiter menolak order
  referral (400); server otomatis retry tanpa referral agar swap user
  tidak gagal, dan UI menandai fee Radar belum aktif.
- Referral token account untuk fee mint tertentu belum dibuat → swap jalan
  tanpa komisi untuk swap itu. Karena itu SOL/USDC/USDT dibuat di awal.

## Catatan jujur

- Fee 50 bps adalah batas minimum Jupiter (rentang 50–255 bps).
- Komisi hanya dari swap yang benar-benar dieksekusi di dalam Radar;
  link "Buka di Jupiter" tidak menghasilkan komisi.
- Opsional: API key gratis Jupiter (developers.jup.ag/portal) sebagai env
  `JUPITER_API_KEY` untuk rate limit lebih longgar; tanpa key tetap jalan
  dengan limit keyless.
