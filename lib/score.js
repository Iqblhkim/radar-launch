'use strict';
const clamp=(n,a=0,b=100)=>Math.max(a,Math.min(b,n));
const num=v=>{const n=Number(v);return Number.isFinite(n)?n:null};
function scoreToken(t,now=Date.now()){
 const ageMin=t.createdAt?Math.max(0,(now-Date.parse(t.createdAt))/60000):null;
 const liq=num(t.liquidityUsd), vol=num(t.volumeH1Usd)||0, fdv=num(t.fdvUsd)||0;
 const buys=num(t.buysH1)||0,sells=num(t.sellsH1)||0,buyers=num(t.buyersH1)||0;
 let safety=18; const flags=[],good=[];
 if(liq===null)flags.push('Masih bonding curve, likuiditas pool belum ada');else if(liq>=50000){safety+=22;good.push('Likuiditas kuat')}else if(liq>=10000){safety+=16;good.push('Likuiditas cukup')}else if(liq>=3000){safety+=8;flags.push('Likuiditas masih tipis')}else flags.push('Likuiditas sangat tipis');
 if(ageMin!==null){ if(ageMin>=360){safety+=12;good.push('Sudah bertahan 6 jam+')}else if(ageMin>=60){safety+=8;good.push('Umur 1 jam+')}else if(ageMin>=15)safety+=4; else flags.push('Baru lahir <15 menit'); }
 if(t.mintAuthority==='no'){safety+=14;good.push('Mint authority mati')}else if(t.mintAuthority==='yes'){safety-=18;flags.push('Mint authority AKTIF')}else flags.push('Mint authority belum diketahui');
 if(t.freezeAuthority==='no'){safety+=10;good.push('Freeze authority mati')}else if(t.freezeAuthority==='yes'){safety-=14;flags.push('Freeze authority AKTIF')}else flags.push('Freeze authority belum diketahui');
 const holders=num(t.holders);
 if(holders!==null){ if(holders>=500){safety+=12;good.push('Holder 500+')}else if(holders>=100){safety+=8;good.push('Holder 100+')}else if(holders>=30)safety+=4; else flags.push('Holder masih sedikit'); }
 else flags.push('Jumlah holder belum tersedia');
 const dev=num(t.devHoldingPct);
 if(dev!==null){ if(dev<=1){safety+=6;good.push('Dev holding rendah')}else if(dev>10){safety-=12;flags.push('Dev holding >10%')}else if(dev>5)safety-=5; }
 if(t.graduated){safety+=8;good.push('Sudah graduated')} 
 if(t.hasSocials){safety+=4;good.push('Ada sosial/website')}else flags.push('Sosial belum lengkap');
 if(fdv>0&&liq&&liq>0&&liq/fdv<0.02){safety-=8;flags.push('Likuiditas <2% FDV')}
 if(sells>buys*1.5&&sells>=20){safety-=8;flags.push('Tekanan jual dominan')}
 const lp=num(t.lpLockedPct);
 if(t.rugged){safety-=40;flags.push('DITANDAI RUGGED di RugCheck')}
 else if(lp!==null&&liq!==null&&liq>=3000){
  if(lp>=50){safety+=6;good.push('LP terkunci '+Math.round(lp)+'%')}
  else if(lp>=25){safety+=2;flags.push('LP baru terkunci '+Math.round(lp)+'%')}
  else if(lp>0)flags.push('LP terkunci hanya '+lp.toFixed(1)+'%');
  else{safety-=6;flags.push('LP belum terkunci (RugCheck)')}
 }
 if(t.metadataMutable===true)flags.push('Metadata masih bisa diubah');
 if(t.partial)flags.push('Skor awal — authority/holder/LP menyusul');
 safety=Math.round(clamp(safety));
 let momentum=0;
 momentum+=clamp(Math.log10(vol+1)*13,0,35);
 momentum+=clamp(buyers*0.7,0,25);
 momentum+=buys+sells?clamp((buys/(buys+sells))*25,0,25):0;
 const ch=num(t.priceChangeH1); if(ch!==null)momentum+=clamp(ch/4,-15,15);
 momentum=Math.round(clamp(momentum));
 const verdict=safety>=70?'LAYAK PANTAU':safety>=50?'WASPADA':'RISIKO TINGGI';
 return {...t,ageMin:ageMin===null?null:Math.round(ageMin),safetyScore:safety,momentumScore:momentum,verdict,flags,good};
}
function passes(t,f={}){
 if(f.minLiquidity&& (num(t.liquidityUsd)||0)<f.minLiquidity)return false;
 if(f.maxAgeMin&& (t.ageMin===null||t.ageMin>f.maxAgeMin))return false;
 if(f.minVolume&& (num(t.volumeH1Usd)||0)<f.minVolume)return false;
 if(f.maxFdv&& (num(t.fdvUsd)||Infinity)>f.maxFdv)return false;
 if(f.authoritySafe&&!(t.mintAuthority==='no'&&t.freezeAuthority==='no'))return false;
 if(f.socials&&!t.hasSocials)return false;
 if(f.graduated&&!t.graduated)return false;
 if(f.minSafety&&t.safetyScore<f.minSafety)return false;
 return true;
}
module.exports={scoreToken,passes,clamp};
