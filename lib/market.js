'use strict';
/* Chart + transaksi terbaru per pool dari CoinGecko Onchain (key di Vercel)
   atau GeckoTerminal publik (tanpa key) — endpoint & bentuk data sama.
   OHLCV:  GET /networks/solana/pools/{pool}/ohlcv/{minute|hour|day}?aggregate&limit&currency=usd&token={mint}
           Aggregate yang didukung langsung sumber (terverifikasi live 11 Des 2026):
           minute 1/5/15, hour 1/4, day 1. Timeframe lain (2m/3m/4m/10m/30m,
           2jm/3jm, 2/3 hari, 1 bulan, 1 tahun) diagregasi di server dari candle
           dasar terdekat: open=pertama, high=max, low=min, close=terakhir,
           volume=jumlah, bucket sejajar epoch (bulan/tahun = kalender UTC).
           Token baru datanya terbatas: candle yang ada saja yang ditampilkan.
   Trades: GET /networks/solana/pools/{pool}/trades?token={mint}
           -> 300 trade terakhir / 24 jam, kind buy|sell relatif ke mint.
   DexScreener tidak menyediakan API trades publik, jadi tidak dipakai di sini.
   Data yang gagal diambil dikembalikan kosong + catatan, tidak dikarang. */
const GT='https://api.geckoterminal.com/api/v2';
const CG='https://pro-api.coingecko.com/api/v3/onchain';
const BASE58=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
/* Timeframe persis permintaan user. bucket = lebar candle hasil (ms, atau
   'month'/'year' kalender UTC); from = candle dasar sumber bila diagregasi.
   Alias lama tf=1h (=1 jam, versi terdeploy sebelumnya) tetap diterima. */
const M=6e4,H=36e5,D=864e5;
const TIMEFRAMES={
 '1m':{unit:'minute',agg:1,limit:120,bucket:1*M},
 '2m':{unit:'minute',agg:1,limit:240,bucket:2*M,from:'1 menit'},
 '3m':{unit:'minute',agg:1,limit:360,bucket:3*M,from:'1 menit'},
 '4m':{unit:'minute',agg:1,limit:480,bucket:4*M,from:'1 menit'},
 '5m':{unit:'minute',agg:5,limit:120,bucket:5*M},
 '10m':{unit:'minute',agg:5,limit:240,bucket:10*M,from:'5 menit'},
 '15m':{unit:'minute',agg:15,limit:120,bucket:15*M},
 '30m':{unit:'minute',agg:15,limit:240,bucket:30*M,from:'15 menit'},
 '1jm':{unit:'hour',agg:1,limit:72,bucket:1*H},
 '2jm':{unit:'hour',agg:1,limit:144,bucket:2*H,from:'1 jam'},
 '3jm':{unit:'hour',agg:1,limit:216,bucket:3*H,from:'1 jam'},
 '4jm':{unit:'hour',agg:4,limit:72,bucket:4*H},
 '1hari':{unit:'day',agg:1,limit:120,bucket:1*D},
 '2hari':{unit:'day',agg:1,limit:240,bucket:2*D,from:'1 hari'},
 '3hari':{unit:'day',agg:1,limit:360,bucket:3*D,from:'1 hari'},
 '1bulan':{unit:'day',agg:1,limit:400,bucket:'month',from:'1 hari'},
 '1tahun':{unit:'day',agg:1,limit:1000,bucket:'year',from:'1 hari'},
};
const TF_ALIASES={'1h':'1jm','4h':'4jm','1j':'1jm','4j':'4jm','1d':'1hari'};
const cache=new Map();
const base=()=>process.env.COINGECKO_API_KEY?CG:GT;
const headers=()=>process.env.COINGECKO_API_KEY?{'x-cg-pro-api-key':process.env.COINGECKO_API_KEY}:{};
async function getJson(url,ms=12000){
 const r=await fetch(url,{headers:{accept:'application/json',...headers()},signal:AbortSignal.timeout(ms)});
 if(!r.ok)throw new Error(`${r.status}`);
 return r.json();
}
/* ohlcv_list: [ts,open,high,low,close,volume] urut terbaru dulu -> balik kronologis. */
function normalizeCandles(list){
 if(!Array.isArray(list))return[];
 return list
  .map(c=>({t:Number(c[0])*1000,o:Number(c[1]),h:Number(c[2]),l:Number(c[3]),c:Number(c[4]),v:Number(c[5])||0}))
  .filter(c=>Number.isFinite(c.t)&&[c.o,c.h,c.l,c.c].every(x=>Number.isFinite(x)&&x>0))
  .sort((a,b)=>a.t-b.t);
}
/* Gabungkan candle dasar kronologis ke bucket lebih lebar. Bucket terakhir
   boleh parsial (candle berjalan). Bulan/tahun mengikuti kalender UTC. */
function aggregateCandles(candles,bucket){
 if(!Array.isArray(candles)||!bucket)return candles||[];
 const out=[];let cur=null;
 for(const c of candles){
  let start;
  if(bucket==='month'||bucket==='year'){
   const d=new Date(c.t);
   start=bucket==='month'?Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1):Date.UTC(d.getUTCFullYear(),0,1);
  }else start=Math.floor(c.t/bucket)*bucket;
  if(!cur||cur.t!==start){cur={t:start,o:c.o,h:c.h,l:c.l,c:c.c,v:c.v||0};out.push(cur)}
  else{cur.h=Math.max(cur.h,c.h);cur.l=Math.min(cur.l,c.l);cur.c=c.c;cur.v+=c.v||0}
 }
 return out;
}
/* kind buy = wallet menerima mint (to), sell = wallet mengirim mint (from). */
function normalizeTrades(data,mint,limit=30){
 if(!Array.isArray(data))return[];
 return data.slice(0,limit).map(x=>{
  const a=x.attributes||{};
  const buy=a.kind==='buy';
  const tokenAmount=Number(buy?a.to_token_amount:a.from_token_amount);
  const priceUsd=Number(buy?a.price_to_in_usd:a.price_from_in_usd);
  return{
   kind:buy?'buy':'sell',
   usd:Number(a.volume_in_usd)||null,
   tokenAmount:Number.isFinite(tokenAmount)?tokenAmount:null,
   priceUsd:Number.isFinite(priceUsd)&&priceUsd>0?priceUsd:null,
   at:a.block_timestamp||null,
   tx:a.tx_hash||null,
   wallet:a.tx_from_address||null,
  };
 }).filter(t=>t.at);
}
function validate(pool,mint,tf){
 if(!BASE58.test(String(pool||'')))throw new Error('Pool tidak valid');
 if(!BASE58.test(String(mint||'')))throw new Error('Mint tidak valid');
 tf=TF_ALIASES[tf]||tf;
 return TIMEFRAMES[tf]?tf:'1m';
}
async function poolMarket(pool,mint,tf='1m'){
 tf=validate(pool,mint,tf);
 const key=`${pool}:${tf}`;
 const hit=cache.get(key);
 if(hit&&Date.now()-hit.at<25e3)return hit.v;
 const spec=TIMEFRAMES[tf];
 const notes=[];
 const [ohlcv,trades]=await Promise.allSettled([
  getJson(`${base()}/networks/solana/pools/${pool}/ohlcv/${spec.unit}?aggregate=${spec.agg}&limit=${spec.limit}&currency=usd&token=${mint}`),
  getJson(`${base()}/networks/solana/pools/${pool}/trades?token=${mint}`),
 ]);
 let candles=[];
 if(ohlcv.status==='fulfilled'){
  candles=aggregateCandles(normalizeCandles(ohlcv.value.data?.attributes?.ohlcv_list),spec.bucket);
  if(spec.from&&candles.length)notes.push(`Candle diagregasi dari candle dasar ${spec.from} sumber.`);
 }
 else notes.push('Chart OHLCV tidak tersedia dari sumber saat ini.');
 let tradeRows=[];
 if(trades.status==='fulfilled')tradeRows=normalizeTrades(trades.value.data,mint);
 else notes.push('Transaksi terbaru tidak tersedia dari sumber saat ini.');
 if(candles.length&&candles.length<3)notes.push(`Data pool belum cukup untuk timeframe ini: baru ${candles.length} candle, chart belum berarti.`);
 if(!candles.length&&tradeRows.some(t=>t.priceUsd))notes.push('Chart memakai harga dari transaksi terakhir (sparkline), bukan candle.');
 if(!candles.length&&!tradeRows.length&&hit&&Date.now()-hit.at<10*60e3){
  return{...hit.v,stale:true,staleAgeSec:Math.round((Date.now()-hit.at)/1000),notes:[...(hit.v.notes||[]),'Sumber sedang membatasi permintaan/gangguan: menampilkan data terakhir.']};
 }
 const v={
  pool,mint,timeframe:tf,candles,trades:tradeRows,notes,
  source:process.env.COINGECKO_API_KEY?'CoinGecko Onchain OHLCV + trades':'GeckoTerminal (CoinGecko) OHLCV + trades',
  fetchedAt:new Date().toISOString(),
 };
 if(cache.size>500)cache.delete(cache.keys().next().value);cache.set(key,{at:Date.now(),v});
 return v;
}
module.exports={poolMarket,normalizeCandles,aggregateCandles,normalizeTrades,validate,TIMEFRAMES,TF_ALIASES};
