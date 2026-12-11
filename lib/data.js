'use strict';
const {scoreToken}=require('./score');
const GT='https://api.geckoterminal.com/api/v2';
const CG='https://pro-api.coingecko.com/api/v3/onchain';
let cache=null,cacheAt=0; const infoCache=new Map();
async function getJson(url,headers={}){
 const r=await fetch(url,{headers:{accept:'application/json',...headers},signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw new Error(`${r.status} ${url}`);
 return r.json();
}
function base(){return process.env.COINGECKO_API_KEY?CG:GT}
function headers(){return process.env.COINGECKO_API_KEY?{'x-cg-pro-api-key':process.env.COINGECKO_API_KEY}:{}}
async function tokenInfo(mint){
 const hit=infoCache.get(mint); if(hit&&Date.now()-hit.at<5*60e3)return hit.v;
 try{
  const d=await getJson(`${base()}/networks/solana/tokens/${mint}/info`,headers());
  const a=d.data?.attributes||{};
  const v={mintAuthority:a.mint_authority||'unknown',freezeAuthority:a.freeze_authority||'unknown',holders:a.holders?.count??null,holderDistribution:a.holders?.distribution_percentage||null,devHoldingPct:a.developer_holding_percentage??null,gtScore:a.gt_score??null,graduated:!!a.launchpad_details?.completed,graduationPct:a.launchpad_details?.graduation_percentage??null,websites:a.websites||[],twitter:a.twitter_handle||null,telegram:a.telegram_handle||null,description:a.description||''};
  infoCache.set(mint,{at:Date.now(),v}); return v;
 }catch{return{mintAuthority:'unknown',freezeAuthority:'unknown',holders:null,devHoldingPct:null,graduated:false,websites:[]}}
}
async function mapLimit(items,limit,fn){const out=[];let i=0;await Promise.all(Array.from({length:limit},async()=>{while(i<items.length){const j=i++;out[j]=await fn(items[j],j)}}));return out}
async function launches(force=false){
 if(!force&&cache&&Date.now()-cacheAt<60e3)return cache;
 const pages=await Promise.allSettled([1,2,3].map(p=>getJson(`${base()}/networks/solana/new_pools?page=${p}&include=base_token,quote_token,dex`,headers())));
 const pools=[],included=new Map();
 for(const p of pages){if(p.status!=='fulfilled')continue;for(const x of p.value.included||[])included.set(x.id,x);pools.push(...(p.value.data||[]))}
 if(!pools.length&&cache)return {...cache,stale:true};
 if(!pools.length)throw new Error('Sumber new pools tidak merespons');
 let profiles=new Map();
 try{const ds=await getJson('https://api.dexscreener.com/token-profiles/latest/v1');for(const x of ds)if(x.chainId==='solana')profiles.set(x.tokenAddress,x)}catch{}
 const seen=new Set(); let rows=[];
 for(const pool of pools){
  const a=pool.attributes||{},baseId=pool.relationships?.base_token?.data?.id,quoteId=pool.relationships?.quote_token?.data?.id,dexId=pool.relationships?.dex?.data?.id;
  const bt=included.get(baseId)?.attributes||{},qt=included.get(quoteId)?.attributes||{};
  const mint=bt.address||String(baseId||'').replace('solana_','');
  if(!mint||seen.has(mint)||['SOL','USDC','USDT'].includes(bt.symbol))continue;seen.add(mint);
  const prof=profiles.get(mint);
  rows.push({mint,pool:pool.id.replace('solana_',''),name:bt.name||a.name||'Unknown',symbol:bt.symbol||'?',image:prof?.icon||bt.image_url||'',dex:included.get(dexId)?.attributes?.name||dexId||'DEX',quote:qt.symbol||'',createdAt:a.pool_created_at,priceUsd:Number(a.base_token_price_usd)||null,liquidityUsd:Number(a.reserve_in_usd)||null,fdvUsd:Number(a.fdv_usd)||null,marketCapUsd:Number(a.market_cap_usd)||null,volumeH1Usd:Number(a.volume_usd?.h1)||0,volumeM5Usd:Number(a.volume_usd?.m5)||0,priceChangeH1:Number(a.price_change_percentage?.h1)||0,priceChangeM5:Number(a.price_change_percentage?.m5)||0,buysH1:a.transactions?.h1?.buys||0,sellsH1:a.transactions?.h1?.sells||0,buyersH1:a.transactions?.h1?.buyers||0,sellersH1:a.transactions?.h1?.sellers||0,socialLinks:prof?.links||[],profileDescription:prof?.description||''});
 }
 rows=rows.slice(0,40);
 rows=await mapLimit(rows,8,async r=>{const info=await tokenInfo(r.mint);const hasSocials=!!(r.socialLinks.length||info.websites?.length||info.twitter||info.telegram);return scoreToken({...r,...info,hasSocials})});
 cache={updatedAt:new Date().toISOString(),source:process.env.COINGECKO_API_KEY?'CoinGecko Onchain new_pools + DexScreener profiles':'GeckoTerminal (CoinGecko) new_pools + DexScreener profiles',count:rows.length,tokens:rows,stale:false};
 cacheAt=Date.now();return cache;
}
module.exports={launches};
