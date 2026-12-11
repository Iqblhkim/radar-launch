'use strict';
const http=require('http'),fs=require('fs'),path=require('path');
const {launches}=require('./lib/data');
const port=process.env.PORT||8791;
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://x');
 if(url.pathname==='/api/launches'){try{const d=await launches(url.searchParams.get('force')==='1',url.searchParams.get('stage')==='fast'?'fast':'full');res.writeHead(200,{'content-type':'application/json','cache-control':'public,max-age=30'});res.end(JSON.stringify(d))}catch(e){res.writeHead(502,{'content-type':'application/json'});res.end(JSON.stringify({error:String(e.message||e)}))}return}
 if(url.pathname==='/api/health'){res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({ok:true}));return}
 const file=path.join(__dirname,'public','index.html');
 res.writeHead(200,{'content-type':'text/html; charset=utf-8'});res.end(fs.readFileSync(file));
});
server.listen(port,()=>console.log(`Radar Launch http://localhost:${port}`));
