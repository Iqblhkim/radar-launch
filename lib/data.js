'use strict';
const {scoreToken}=require('./score');
const {socialsFromDexScreener,socialsFromCoinGecko,mergeSocials}=require('./socials');
const GT='https://api.geckoterminal.com/api/v2';
const CG='https://pro-api.coingecko.com/api/v3/onchain';
let cache=null,cacheAt=0,fastCache=null,fastAt=0,inflight=null;
const infoCache=new Map(),rugCache=new Map();
const BASE58=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const httpsImg=u=>{try{const x=new URL(u);return x.protocol==='https:'?x.href:''}catch{return ''}};
const capCache=m=>{if(m.size>500)m.delete(m.keys().next().value)};
async function getJson(url,headers={},ms=15000){
 const r=await fetch(url,{headers:{accept:'application/json',...headers},signal:AbortSignal.timeout(ms)});
 if(!r.ok)throw new Error(`upstream ${r.status}`);
 return r.json();
}
function base(){return process.env.COINGECKO_API_KEY?CG:GT}
function headers(){return process.env.COINGECKO_API_KEY?{'x-cg-pro-api-key':process.env.COINGECKO_API_KEY}:{}}
async function tokenInfo(mint){
 const hit=infoCache.get(mint); if(hit&&Date.now()-hit.at<5*60e3)return hit.v;
 try{
  const d=await getJson(`${base()}/networks/solana/tokens/${encodeURIComponent(mint)}/info`,headers(),10000);
  const a=d.data?.attributes||{};
  const socialSource=process.env.COINGECKO_API_KEY?'CoinGecko Onchain':'GeckoTerminal/CoinGecko';
  const v={mintAuthority:a.mint_authority||'unknown',freezeAuthority:a.freeze_authority||'unknown',holders:a.holders?.count??null,holderDistribution:a.holders?.distribution_percentage||null,devHoldingPct:a.developer_holding_percentage??null,gtScore:a.gt_score??null,graduated:!!a.launchpad_details?.completed,graduationPct:a.launchpad_details?.graduation_percentage??null,websites:a.websites||[],twitter:a.twitter_handle||null,telegram:a.telegram_handle||null,discord:a.discord_url||null,gtVerified:a.gt_verified===true,socials:socialsFromCoinGecko(a,socialSource),description:a.description||''};
  capCache(infoCache);infoCache.set(mint,{at:Date.now(),v}); return v;
 }catch{return{mintAuthority:'unknown',freezeAuthority:'unknown',holders:null,devHoldingPct:null,graduated:false,websites:[],socials:[],gtVerified:false}}
}
/* LP lock ringkas dari laporan publik RugCheck — hanya untuk kandidat teratas
   di tahap full, supaya feed awal tetap cepat. Gagal = null, tidak dikarang. */
async function rugSummary(mint){
 const hit=rugCache.get(mint); if(hit&&Date.now()-hit.at<5*60e3)return hit.v;
 try{
  const d=await getJson(`https://api.rugcheck.xyz/v1/tokens/${encodeURIComponent(mint)}/report/summary`,{},8000);
  const v={lpLockedPct:Number.isFinite(Number(d.lpLockedPct))?Number(d.lpLockedPct):null,
   metadataMutable:(d.risks||[]).some(r=>/mutable metadata/i.test(r.name||''))?true:null,
   rugged:(d.risks||[]).some(r=>/rugged/i.test(r.name||''))};
  capCache(rugCache);rugCache.set(mint,{at:Date.now(),v}); return v;
 }catch{return{lpLockedPct:null,metadataMutable:null,rugged:false}}
}
async function mapLimit(items,limit,fn){const out=[];let i=0;await Promise.all(Array.from({length:limit},async()=>{while(i<items.length){const j=i++;out[j]=await fn(items[j],j)}}));return out}
async function fetchRows(){
 const pages=await Promise.allSettled([1,2,3].map(p=>getJson(`${base()}/networks/solana/new_pools?page=${p}&include=base_token,quote_token,dex`,headers())));
 const pools=[],included=new Map();
 for(const p of pages){if(p.status!=='fulfilled')continue;for(const x of p.value.included||[])included.set(x.id,x);pools.push(...(p.value.data||[]))}
 if(!pools.length)throw new Error('Sumber new pools tidak merespons');
 let profiles=new Map();
 try{const ds=await getJson('https://api.dexscreener.com/token-profiles/latest/v1',{},8000);for(const x of ds)if(x.chainId==='solana')profiles.set(x.tokenAddress,x)}catch{}
 const seen=new Set(); const rows=[];
 for(const pool of pools){
  const a=pool.attributes||{},baseId=pool.relationships?.base_token?.data?.id,quoteId=pool.relationships?.quote_token?.data?.id,dexId=pool.relationships?.dex?.data?.id;
  const bt=included.get(baseId)?.attributes||{},qt=included.get(quoteId)?.attributes||{};
  const mint=bt.address||String(baseId||'').replace('solana_','');
  if(!BASE58.test(mint)||!BASE58.test(pool.id.replace('solana_',''))||seen.has(mint)||['SOL','USDC','USDT'].includes(bt.symbol))continue;seen.add(mint);
  const prof=profiles.get(mint);
  rows.push({mint,pool:pool.id.replace('solana_',''),name:bt.name||a.name||'Unknown',symbol:bt.symbol||'?',image:httpsImg(prof?.icon||bt.image_url||''),dex:included.get(dexId)?.attributes?.name||dexId||'DEX',quote:qt.symbol||'',createdAt:a.pool_created_at,priceUsd:Number(a.base_token_price_usd)||null,liquidityUsd:Number(a.reserve_in_usd)||null,fdvUsd:Number(a.fdv_usd)||null,marketCapUsd:Number(a.market_cap_usd)||null,volumeH1Usd:Number(a.volume_usd?.h1)||0,volumeM5Usd:Number(a.volume_usd?.m5)||0,priceChangeH1:Number(a.price_change_percentage?.h1)||0,priceChangeM5:Number(a.price_change_percentage?.m5)||0,buysH1:a.transactions?.h1?.buys||0,sellsH1:a.transactions?.h1?.sells||0,buyersH1:a.transactions?.h1?.buyers||0,sellersH1:a.transactions?.h1?.sellers||0,socials:socialsFromDexScreener(prof?.links||[]),socialLinks:socialsFromDexScreener(prof?.links||[]),profileDescription:prof?.description||''});
 }
 return rows.slice(0,40);
}
const sourceName=()=>process.env.COINGECKO_API_KEY?'CoinGecko Onchain new_pools + DexScreener profiles + RugCheck LP (kandidat teratas)':'GeckoTerminal (CoinGecko) new_pools + DexScreener profiles + RugCheck LP (kandidat teratas)';
function payload(rows,stage,stale=false){
 return{updatedAt:new Date().toISOString(),source:sourceName(),count:rows.length,tokens:rows,stale,stage,enriched:stage==='full'};
}
/* Tahap cepat: pool saja, skor awal (authority/holder belum dicek).
   UI menampilkan ini dulu, lalu mengganti dengan tahap full. */
async function launchesFast(){
 if(fastCache&&Date.now()-fastAt<30e3)return fastCache;
 const rows=(await fetchRows()).map(r=>scoreToken({...r,mintAuthority:'unknown',freezeAuthority:'unknown',holders:null,hasSocials:!!r.socials.length,partial:true}));
 fastCache=payload(rows,'fast');fastAt=Date.now();return fastCache;
}
async function buildFull(){
 let rows=await fetchRows();
 rows=await mapLimit(rows,8,async r=>{
  const info=await tokenInfo(r.mint);
  const socials=mergeSocials(r.socials||[],info.socials||[]);
  return scoreToken({...r,...info,socials,socialLinks:socials,hasSocials:!!socials.length});
 });
 /* Enrich LP lock hanya 12 kandidat teratas (skor aman+momentum) agar
    tidak membebani API publik; sisanya ditandai belum dicek. */
 const top=[...rows].sort((a,b)=>(b.safetyScore+b.momentumScore)-(a.safetyScore+a.momentumScore)).slice(0,12);
 const enriched=new Map(await mapLimit(top,6,async t=>[t.mint,await rugSummary(t.mint)]));
 rows=rows.map(t=>{
  const rug=enriched.get(t.mint);
  if(!rug)return{...t,lpLockedPct:null,lpChecked:false};
  return scoreToken({...t,...rug,lpChecked:true});
 });
 cache=payload(rows,'full');cacheAt=Date.now();return cache;
}
/**
 * stage 'fast' = pool saja (progresif), 'full' = + info token + LP kandidat.
 * Cache full 60 detik; lewat itu data lama dikembalikan langsung sambil
 * refresh jalan di belakang (stale-while-revalidate), kecuali force.
 */
async function launches(force=false,stage='full'){
 if(stage==='fast'&&!force){
  try{return await launchesFast()}catch(e){if(fastCache)return{...fastCache,stale:true};if(cache)return{...cache,stale:true};throw e}
 }
 if(!force&&cache&&Date.now()-cacheAt<60e3)return cache;
 if(!force&&cache){
  if(!inflight)inflight=buildFull().catch(()=>cache).finally(()=>{inflight=null});
  return{...cache,stale:true};
 }
 if(inflight&&!force)return inflight;
 inflight=buildFull().finally(()=>{inflight=null});
 try{return await inflight}catch(e){if(cache)return{...cache,stale:true};throw e}
}
module.exports={launches,launchesFast};
