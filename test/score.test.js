const test=require('node:test'),assert=require('node:assert');
const {scoreToken,passes}=require('../lib/score');
const base={createdAt:new Date(Date.now()-30*60e3).toISOString(),liquidityUsd:20000,volumeH1Usd:5000,fdvUsd:100000,buysH1:50,sellsH1:20,buyersH1:40,priceChangeH1:10,mintAuthority:'no',freezeAuthority:'no',holders:200,devHoldingPct:0,hasSocials:true};
test('token sehat skor lebih tinggi',()=>{const a=scoreToken(base),b=scoreToken({...base,liquidityUsd:100,mintAuthority:'yes',freezeAuthority:'yes',holders:2});assert.ok(a.safetyScore>b.safetyScore+30);assert.equal(a.verdict,'LAYAK PANTAU')});
test('filter bekerja',()=>{const a=scoreToken(base);assert.ok(passes(a,{minLiquidity:10000,maxAgeMin:60,authoritySafe:true}));assert.ok(!passes(a,{minLiquidity:50000}))});
test('data hilang tidak mengarang aman',()=>{const a=scoreToken({...base,mintAuthority:'unknown',holders:null});assert.ok(a.flags.some(x=>x.includes('belum')));assert.ok(a.safetyScore<scoreToken(base).safetyScore)});

test('LP lock menaikkan, LP nol menurunkan',()=>{
 const locked=scoreToken({...base,lpLockedPct:90});
 const unlocked=scoreToken({...base,lpLockedPct:0});
 assert.ok(locked.safetyScore>unlocked.safetyScore);
 assert.ok(locked.good.some(x=>x.includes('LP terkunci')));
 assert.ok(unlocked.flags.some(x=>x.includes('belum terkunci')));
});
test('rugged dan metadata mutable jadi flag',()=>{
 const a=scoreToken({...base,rugged:true,metadataMutable:true});
 assert.ok(a.flags.some(x=>x.includes('RUGGED')));
 assert.ok(a.flags.some(x=>x.includes('Metadata')));
 assert.ok(a.safetyScore<scoreToken(base).safetyScore-20);
});
