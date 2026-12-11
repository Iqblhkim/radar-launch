'use strict';
const test=require('node:test'),assert=require('node:assert');
const {normalizeCandles,aggregateCandles,normalizeTrades,validate,TIMEFRAMES}=require('../lib/market');
const POOL='4KTfHbPBV8s74W4Hh2cCUSNqY96c5Jwa2urSqKVysxWG',MINT='EUSmRu5n69LrNxKLQjWXp2vV499jjJTjMbD1djMhpump';
test('candles: urut kronologis, buang yang rusak',()=>{
 const out=normalizeCandles([[200,2,3,1,2.5,10],[100,1,2,0.5,1.5,5],[300,0,0,0,0,0],['x',1,1,1,1,1]]);
 assert.deepEqual(out.map(c=>c.t),[100000,200000]);
 assert.equal(out[1].c,2.5);
});
test('trades: buy ambil to amount, sell ambil from amount',()=>{
 const mint='EUSmRu5n69LrNxKLQjWXp2vV499jjJTjMbD1djMhpump';
 const out=normalizeTrades([
  {attributes:{kind:'buy',from_token_amount:'0.5',to_token_amount:'1000',price_to_in_usd:'0.002',volume_in_usd:'2',block_timestamp:'2026-12-11T14:00:00Z',tx_hash:'abc',tx_from_address:'wallet1'}},
  {attributes:{kind:'sell',from_token_amount:'500',to_token_amount:'0.25',price_from_in_usd:'0.002',volume_in_usd:'1',block_timestamp:'2026-12-11T14:01:00Z',tx_hash:'def',tx_from_address:'wallet2'}},
 ],mint);
 assert.equal(out[0].kind,'buy');assert.equal(out[0].tokenAmount,1000);assert.equal(out[0].usd,2);
 assert.equal(out[1].kind,'sell');assert.equal(out[1].tokenAmount,500);
});
test('validate menolak pool/mint bukan base58, tf asing jatuh ke 1m',()=>{
 assert.throws(()=>validate('bukan pool!',MINT,'1m'));
 assert.equal(validate(POOL,MINT,'9x'),'1m');
});
test('timeframe persis daftar user + alias lama 1h=1 jam',()=>{
 assert.deepEqual(Object.keys(TIMEFRAMES),
  ['1m','2m','3m','4m','5m','10m','15m','30m','1jm','2jm','3jm','4jm','1hari','2hari','3hari','1bulan','1tahun']);
 for(const tf of Object.keys(TIMEFRAMES))assert.equal(validate(POOL,MINT,tf),tf);
 assert.equal(validate(POOL,MINT,'1h'),'1jm');
 /* Yang tidak didukung langsung sumber wajib punya candle dasar untuk agregasi. */
 for(const tf of ['2m','3m','4m','10m','30m','2jm','3jm','2hari','3hari','1bulan','1tahun'])
  assert.ok(TIMEFRAMES[tf].from,tf+' harus diagregasi dari candle dasar');
});
test('agregasi bucket: open pertama, high max, low min, close terakhir, volume jumlah',()=>{
 const M=6e4,base=Date.UTC(2026,11,11,14,0);
 const mins=[0,1,2,3].map(i=>({t:base+i*M,o:10+i,h:12+i,l:9+i,c:11+i,v:100}));
 const out=aggregateCandles(mins,2*M);
 assert.equal(out.length,2);
 assert.deepEqual(out[0],{t:base,o:10,h:13,l:9,c:12,v:200});
 assert.deepEqual(out[1],{t:base+2*M,o:12,h:15,l:11,c:14,v:200});
 /* Bucket parsial di ujung (token baru) tetap tampil apa adanya. */
 assert.equal(aggregateCandles(mins.slice(0,1),3*M).length,1);
});
test('agregasi bulan/tahun mengikuti kalender UTC',()=>{
 const days=[Date.UTC(2026,0,15),Date.UTC(2026,0,20),Date.UTC(2026,1,2),Date.UTC(2027,0,5)]
  .map((t,i)=>({t,o:i+1,h:i+2,l:i+0.5,c:i+1.5,v:10}));
 const months=aggregateCandles(days,'month');
 assert.deepEqual(months.map(c=>c.t),[Date.UTC(2026,0,1),Date.UTC(2026,1,1),Date.UTC(2027,0,1)]);
 assert.equal(months[0].v,20);assert.equal(months[0].c,2.5);
 const years=aggregateCandles(days,'year');
 assert.deepEqual(years.map(c=>c.t),[Date.UTC(2026,0,1),Date.UTC(2027,0,1)]);
 assert.equal(years[0].v,30);
});
