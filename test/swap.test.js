'use strict';
const test=require('node:test'),assert=require('node:assert');
const {validateSwap,toBaseUnits,orderParams,getOrder,SOL,REFERRAL_FEE_BPS}=require('../lib/swap');
const MINT='EUSmRu5n69LrNxKLQjWXp2vV499jjJTjMbD1djMhpump';
test('toBaseUnits presisi tanpa float',()=>{
 assert.equal(toBaseUnits('0.1',9),'100000000');
 assert.equal(toBaseUnits('1.234567',6),'1234567');
 assert.throws(()=>toBaseUnits('0.0000001',6));
 assert.throws(()=>toBaseUnits('-1',9));
});
test('validateSwap menolak mint SOL & jumlah nol',()=>{
 assert.throws(()=>validateSwap({side:'buy',mint:SOL,amountUi:1}));
 assert.throws(()=>validateSwap({side:'buy',mint:MINT,amountUi:0}));
 assert.throws(()=>validateSwap({side:'hold',mint:MINT,amountUi:1}));
});
test('orderParams buy SOL->mint, sell mint->SOL, referral 50bps bila env ada',()=>{
 delete process.env.JUPITER_REFERRAL_ACCOUNT;
 let p=orderParams({side:'buy',mint:MINT,amountBase:'100',taker:null},true);
 assert.equal(p.get('inputMint'),SOL);assert.equal(p.get('outputMint'),MINT);
 assert.equal(p.get('referralAccount'),null);
 process.env.JUPITER_REFERRAL_ACCOUNT='DkiqsTrw1u1bYFumumC7sCG2S8K25qc2vemJFHyW2wJc';
 p=orderParams({side:'sell',mint:MINT,amountBase:'100',taker:null},true);
 assert.equal(p.get('inputMint'),MINT);assert.equal(p.get('outputMint'),SOL);
 assert.equal(p.get('referralFee'),String(REFERRAL_FEE_BPS));
 delete process.env.JUPITER_REFERRAL_ACCOUNT;
});
test('getOrder fallback tanpa referral bila Jupiter menolak referral',async()=>{
 process.env.JUPITER_REFERRAL_ACCOUNT='DkiqsTrw1u1bYFumumC7sCG2S8K25qc2vemJFHyW2wJc';
 const calls=[];
 const fakeFetch=async(url)=>{
  if(String(url).includes('solana.com'))return{ok:true,status:200,json:async()=>({result:{value:{decimals:6}}})};
  calls.push(String(url));
  if(String(url).includes('referralAccount'))
   return{ok:false,status:400,json:async()=>({error:'referralAccount not initialized'})};
  return{ok:true,status:200,json:async()=>({inAmount:'100000000',outAmount:'5000000',feeBps:10,feeMint:SOL,requestId:'r1',transaction:null})};
 };
 const d=await getOrder({side:'buy',mint:MINT,amountUi:'0.1'},fakeFetch);
 assert.equal(calls.length,2);
 assert.equal(d.referralApplied,false);
 assert.match(d.referralNote,/belum aktif/);
 assert.equal(d.feeBps,10);
 delete process.env.JUPITER_REFERRAL_ACCOUNT;
});
test('getOrder tanpa env: tidak ada fee Radar, catatan jujur',async()=>{
 delete process.env.JUPITER_REFERRAL_ACCOUNT;
 const fakeFetch=async(url)=>String(url).includes('solana.com')?{ok:true,status:200,json:async()=>({result:{value:{decimals:6}}})}:{ok:true,status:200,json:async()=>({inAmount:'1',outAmount:'2',feeBps:5,feeMint:SOL,requestId:'r'})};
 const d=await getOrder({side:'buy',mint:MINT,amountUi:'0.1'},fakeFetch);
 assert.equal(d.referralApplied,false);
 assert.match(d.referralNote,/belum dikonfigurasi/);
});
