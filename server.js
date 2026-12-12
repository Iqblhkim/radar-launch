'use strict';
const http=require('http'),fs=require('fs'),path=require('path');
const {launches}=require('./lib/data');
const {poolMarket}=require('./lib/market');
const {getOrder,executeOrder}=require('./lib/swap');
const statsHandler=require('./api/stats');
const brandAssets={...require('./lib/brand-assets'),...require('./lib/screenshot-assets')};
const BRAND_ROUTES={'/logo.png':'logo','/apple-touch-icon.png':'apple-touch-icon','/favicon-32.png':'favicon-32','/screenshots/feed.png':'screenshot-feed','/screenshots/filters.png':'screenshot-filters','/screenshots/detail.png':'screenshot-detail'};
const port=process.env.PORT||8791;
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://x');
 const brand=BRAND_ROUTES[url.pathname]||(url.pathname==='/api/asset'?url.searchParams.get('name'):null);
 if(brand&&brandAssets[brand]){const buf=Buffer.from(brandAssets[brand],'base64');res.writeHead(200,{'content-type':'image/png','content-length':buf.length,'cache-control':'public, max-age=86400, immutable'});res.end(buf);return}
 if(url.pathname==='/api/launches'){try{const d=await launches(url.searchParams.get('force')==='1',url.searchParams.get('stage')==='fast'?'fast':'full');res.writeHead(200,{'content-type':'application/json','cache-control':'public, max-age=15, s-maxage=30, stale-while-revalidate=120, stale-if-error=600'});res.end(JSON.stringify(d))}catch(e){res.writeHead(502,{'content-type':'application/json'});res.end(JSON.stringify({error:String(e.message||e)}))}return}
 if(url.pathname==='/api/market'){try{const d=await poolMarket(url.searchParams.get('pool'),url.searchParams.get('mint'),url.searchParams.get('tf')||'1m');res.writeHead(200,{'content-type':'application/json','cache-control':'public, max-age=10, s-maxage=20, stale-while-revalidate=60, stale-if-error=600'});res.end(JSON.stringify(d))}catch(e){res.writeHead(400,{'content-type':'application/json'});res.end(JSON.stringify({error:String(e.message||e)}))}return}
 if(url.pathname==='/api/swap'&&req.method==='POST'){let raw='';req.on('data',c=>{raw+=c;if(raw.length>300000)req.destroy()});req.on('end',async()=>{try{const b=JSON.parse(raw||'{}');const d=b.action==='order'?await getOrder(b):b.action==='execute'?await executeOrder(b):(()=>{throw new Error('action tidak dikenal')})();res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(d))}catch(e){res.writeHead(400,{'content-type':'application/json'});res.end(JSON.stringify({error:String(e.message||e)}))}});return}
 if(url.pathname==='/api/stats'){let raw='';req.on('data',c=>{raw+=c;if(raw.length>10000)req.destroy()});req.on('end',async()=>{try{req.body=raw?JSON.parse(raw):{}}catch{req.body=null}res.status=code=>{res.statusCode=code;return res};res.json=body=>{res.writeHead(res.statusCode||200,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(body))};await statsHandler(req,res)});return}
 if(url.pathname==='/api/health'){res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({ok:true}));return}
 const pub=path.join(__dirname,'public');
 let rel;try{rel=url.pathname==='/'?'index.html':decodeURIComponent(url.pathname.slice(1))}catch{res.writeHead(400);return res.end('Bad request')}
 const file=path.normalize(path.join(pub,rel));
 if(file!==pub&&!file.startsWith(pub+path.sep)){res.writeHead(403);return res.end('Forbidden')}
 const types={'.html':'text/html; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon','.css':'text/css','.js':'text/javascript'};
 fs.readFile(file,(err,buf)=>{if(err){res.writeHead(404,{'content-type':'text/plain; charset=utf-8'});return res.end('Tidak ditemukan')}const ext=path.extname(file);const cc=ext==='.html'?'public, max-age=60, s-maxage=300, stale-while-revalidate=86400':['.css','.js'].includes(ext)?'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400':'public, max-age=86400';res.writeHead(200,{'content-type':types[ext]||'application/octet-stream','cache-control':cc});res.end(buf)});
});
server.listen(port,()=>console.log(`Radar Launch http://localhost:${port}`));
