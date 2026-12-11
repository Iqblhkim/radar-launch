const test=require('node:test'),assert=require('node:assert');
const {
  normalizeSocialUrl,
  socialsFromDexScreener,
  socialsFromCoinGecko,
  mergeSocials
}=require('../lib/socials');

test('DexScreener: X Discord Telegram website dinormalisasi + belum terverifikasi',()=>{
  const links=socialsFromDexScreener([
    {type:'twitter',url:'https://twitter.com/ProjectSOL?utm_source=phish#x'},
    {type:'discord',url:'https://discord.com/invite/abcDEF-123?x=1'},
    {type:'telegram',url:'https://t.me/ProjectSOL'},
    {label:'Website',url:'https://www.project.example/launch?ref=evil'}
  ]);
  assert.deepEqual(links.map(x=>x.type),['x','discord','telegram','website']);
  assert.deepEqual(links.map(x=>x.url),[
    'https://x.com/ProjectSOL',
    'https://discord.gg/abcDEF-123',
    'https://t.me/ProjectSOL',
    'https://www.project.example/launch'
  ]);
  assert.ok(links.every(x=>x.verified===false&&x.verificationLabel==='Belum terverifikasi'));
  assert.equal(links[3].display,'project.example');
});

test('CoinGecko: handle X/Telegram, discord_url, websites',()=>{
  const links=socialsFromCoinGecko({
    twitter_handle:'@ProjectSOL/status/1234567890',
    discord_url:'https://discord.gg/project',
    telegram_handle:'ProjectSOL',
    websites:['https://project.example']
  },'CoinGecko Onchain');
  assert.deepEqual(links.map(x=>x.type),['x','discord','telegram','website']);
  assert.equal(links[0].url,'https://x.com/ProjectSOL/status/1234567890');
  assert.ok(links.every(x=>x.source==='CoinGecko Onchain'));
});

test('anti-phishing: lookalike, http, kredensial, IP, shortener ditolak',()=>{
  const bad=[
    'https://x.com.evil.example/Project',
    'https://x-login.example/Project',
    'https://discord-login.example/invite',
    'https://discord.gg.evil.example/invite',
    'https://t.me.evil.example/Project',
    'http://x.com/Project',
    'https://x.com@evil.example/Project',
    'https://user:pass@project.example',
    'https://127.0.0.1/admin',
    'https://localhost:3000',
    'https://bit.ly/claim-airdrop',
    'javascript:alert(1)',
    'https://dexscreener.com/solana/pool',
    'https://pump.fun/coin/abc'
  ];
  for(const url of bad)assert.equal(normalizeSocialUrl(url,'test'),null,url);
});

test('label metadata tidak dipercaya, host resmi yang menentukan',()=>{
  const links=socialsFromDexScreener([
    {type:'twitter',url:'https://discord.gg/realcode'},
    {label:'Website',url:'https://x.com/ProjectSOL'}
  ]);
  assert.deepEqual(links.map(x=>x.type),['x','discord']);
});

test('merge dua sumber dedupe dan mencatat sumber',()=>{
  const dex=socialsFromDexScreener([{type:'twitter',url:'https://x.com/ProjectSOL'}]);
  const cg=socialsFromCoinGecko({twitter_handle:'ProjectSOL'},'CoinGecko Onchain');
  const merged=mergeSocials(dex,cg);
  assert.equal(merged.length,1);
  assert.deepEqual(merged[0].sources,['DexScreener','CoinGecko Onchain']);
  assert.equal(merged[0].source,'DexScreener + CoinGecko Onchain');
});

test('handle invalid dan website sosial lain tidak lolos',()=>{
  assert.equal(socialsFromCoinGecko({twitter_handle:'bad handle!'}).length,0);
  assert.equal(socialsFromCoinGecko({telegram_handle:'ab'}).length,0);
  assert.equal(normalizeSocialUrl('https://instagram.com/project','test'),null);
});
