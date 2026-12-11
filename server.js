'use strict';
const http=require('http'),fs=require('fs'),path=require('path');
const {launches}=require('./lib/data');
const port=process.env.PORT||8791;
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://x');
 if(url.pathname==='/api/launches'){try{const d=await launches(url.searchParams.get('force')==='1',url.searchParams.get('stage')==='fast'?'fast':'full');res.writeHead(200,{'content-type':'application/json','cache-control':'public,max-age=30'});res.end(JSON.stringify(d))}catch(e){res.writeHead(502,{'content-type':'application/json'});res.end(JSON.stringify({error:String(e.message||e)}))}return}
 if(url.pathname==='/api/health'){res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({ok:true}));return}
 const pub=path.join(__dirname,'public');
 const rel=url.pathname==='/'?'index.html':decodeURIComponent(url.pathname.slice(1));
 const file=path.normalize(path.join(pub,rel));
 if(!file.startsWith(pub)){res.writeHead(403);return res.end('Forbidden')}
 const types={'.html':'text/html; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon','.css':'text/css','.js':'text/javascript'};
 fs.readFile(file,(err,buf)=>{if(err){res.writeHead(404,{'content-type':'text/plain; charset=utf-8'});return res.end('Tidak ditemukan')}res.writeHead(200,{'content-type':types[path.extname(file)]||'application/octet-stream'});res.end(buf)});
});
server.listen(port,()=>console.log(`Radar Launch http://localhost:${port}`));
