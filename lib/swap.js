'use strict';
/* Swap di dalam Radar via Jupiter Swap V2 /order + /execute (managed landing).
   Referral fee 50 bps (0,50%) ke referral account pemilik Radar; Jupiter
   mengambil 20% dari fee integrator itu. Fee hanya dipasang bila env
   JUPITER_REFERRAL_ACCOUNT terisi DAN akunnya sudah terinisialisasi on-chain
   (lihat docs/JUPITER-REFERRAL-SETUP.md) — referral tidak valid membuat
   Jupiter menolak order (400), jadi ada fallback order tanpa referral agar
   swap user tetap jalan dan UI menampilkan fee apa adanya.
   Server TIDAK pernah memegang private key: transaksi ditandatangani wallet
   user (Phantom) di browser, server hanya meneruskan order/execute. */
const JUP='https://api.jup.ag/swap/v2';
const RPC='https://api.mainnet-beta.solana.com';
const SOL='So11111111111111111111111111111111111111112';
const USDC='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const USDT='Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB';
const REFERRAL_FEE_BPS=50;
const BASE58=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const KNOWN_DECIMALS={[SOL]:9,[USDC]:6,[USDT]:6};
const decCache=new Map();
const referralAccount=()=>process.env.JUPITER_REFERRAL_ACCOUNT||null;
const jupHeaders=()=>process.env.JUPITER_API_KEY?{'x-api-key':process.env.JUPITER_API_KEY}:{};
async function decimals(mint,fetchFn=fetch){
 if(KNOWN_DECIMALS[mint]!=null)return KNOWN_DECIMALS[mint];
 const hit=decCache.get(mint);if(hit!=null)return hit;
 const r=await fetchFn(RPC,{method:'POST',headers:{'content-type':'application/json'},
  body:JSON.stringify({jsonrpc:'2.0',id:1,method:'getTokenSupply',params:[mint]}),
  signal:AbortSignal.timeout(10000)});
 const j=await r.json();
 const d=j.result?.value?.decimals;
 if(!Number.isInteger(d))throw new Error('Desimal token tidak ditemukan');
 decCache.set(mint,d);return d;
}
/* side buy: SOL -> mint; sell: mint -> SOL. amountUi dalam satuan manusia. */
function validateSwap({side,mint,amountUi,taker}){
 if(!['buy','sell'].includes(side))throw new Error('Side tidak valid');
 if(!BASE58.test(String(mint||''))||mint===SOL)throw new Error('Mint tidak valid');
 const amt=Number(amountUi);
 if(!Number.isFinite(amt)||amt<=0||amt>1e9)throw new Error('Jumlah tidak valid');
 if(taker&&!BASE58.test(String(taker)))throw new Error('Wallet tidak valid');
 return{side,mint,amountUi:amt,taker:taker||null};
}
function toBaseUnits(amountUi,dec){
 const s=String(amountUi);
 if(!/^\d+(\.\d+)?$/.test(s))throw new Error('Jumlah tidak valid');
 const[whole,frac='']=s.split('.');
 if(frac.length>dec)throw new Error(`Maksimal ${dec} angka desimal`);
 const v=BigInt(whole)*10n**BigInt(dec)+BigInt((frac+'0'.repeat(dec)).slice(0,dec)||'0');
 if(v<=0n)throw new Error('Jumlah terlalu kecil');
 return v.toString();
}
function orderParams({side,mint,amountBase,taker},withReferral){
 const p=new URLSearchParams({
  inputMint:side==='buy'?SOL:mint,
  outputMint:side==='buy'?mint:SOL,
  amount:amountBase,
 });
 if(taker)p.set('taker',taker);
 if(withReferral&&referralAccount()){
  p.set('referralAccount',referralAccount());
  p.set('referralFee',String(REFERRAL_FEE_BPS));
 }
 return p;
}
async function jupOrder(params,fetchFn){
 const r=await fetchFn(`${JUP}/order?${params}`,{headers:{accept:'application/json',...jupHeaders()},signal:AbortSignal.timeout(20000)});
 const j=await r.json().catch(()=>({}));
 if(!r.ok)throw Object.assign(new Error(j.error||j.errorMessage||`Jupiter ${r.status}`),{status:r.status});
 return j;
}
async function getOrder(input,fetchFn=fetch){
 const v=validateSwap(input);
 const inMint=v.side==='buy'?SOL:v.mint,outMint=v.side==='buy'?v.mint:SOL;
 const[inDec,outDec]=await Promise.all([decimals(inMint,fetchFn),decimals(outMint,fetchFn)]);
 const amountBase=toBaseUnits(v.amountUi,inDec);
 let order,referralApplied=false,referralNote=null;
 if(referralAccount()){
  try{
   order=await jupOrder(orderParams({...v,amountBase},true),fetchFn);
   referralApplied=Number(order.feeBps)===REFERRAL_FEE_BPS;
   if(!referralApplied)referralNote='Fee referral tidak terpasang pada quote ini (akun fee mint mungkin belum dibuat) — fee yang berlaku sesuai feeBps di bawah.';
  }catch(e){
   /* Referral belum terinisialisasi / ditolak: swap tetap jalan tanpa fee Radar. */
   referralNote='Referral belum aktif on-chain, quote dibuat tanpa fee Radar. Selesaikan setup referral untuk mengaktifkan komisi.';
   order=await jupOrder(orderParams({...v,amountBase},false),fetchFn);
  }
 }else{
  referralNote='Referral Radar belum dikonfigurasi (JUPITER_REFERRAL_ACCOUNT kosong) — tidak ada fee Radar, hanya fee standar Jupiter.';
  order=await jupOrder(orderParams({...v,amountBase},false),fetchFn);
 }
 return{
  side:v.side,mint:v.mint,inputMint:inMint,outputMint:outMint,
  amountUi:v.amountUi,inDecimals:inDec,outDecimals:outDec,
  inAmount:order.inAmount,outAmount:order.outAmount,
  otherAmountThreshold:order.otherAmountThreshold||null,
  slippageBps:order.slippageBps??null,
  priceImpactPct:order.priceImpactPct??null,
  feeBps:order.feeBps??null,feeMint:order.feeMint||null,
  referralFeeBps:REFERRAL_FEE_BPS,referralApplied,referralNote,
  requestId:order.requestId||null,
  transaction:order.transaction||null, /* unsigned; ditandatangani wallet user */
  router:order.router||null,mode:order.mode||null,
 };
}
async function executeOrder({signedTransaction,requestId},fetchFn=fetch){
 if(!signedTransaction||typeof signedTransaction!=='string'||signedTransaction.length>200000)throw new Error('Transaksi bertanda tangan tidak valid');
 if(!requestId||typeof requestId!=='string')throw new Error('requestId tidak valid');
 const r=await fetchFn(`${JUP}/execute`,{method:'POST',
  headers:{'content-type':'application/json',accept:'application/json',...jupHeaders()},
  body:JSON.stringify({signedTransaction,requestId}),signal:AbortSignal.timeout(60000)});
 const j=await r.json().catch(()=>({}));
 if(!r.ok)throw new Error(j.error||j.errorMessage||`Jupiter execute ${r.status}`);
 return{status:j.status||null,signature:j.signature||null,code:j.code??null,error:j.error||null};
}
module.exports={getOrder,executeOrder,validateSwap,toBaseUnits,orderParams,decimals,
 SOL,USDC,USDT,REFERRAL_FEE_BPS,referralAccount};
