import './dist/market.js';
import {writeFile,rename} from 'node:fs/promises';
const {market,history,announcements}=globalThis.MarketLens;
const data=await market();
data.history={};
for(let i=0;i<data.rows.length;i+=2) {
  const batch=data.rows.slice(i,i+2);
  await Promise.all(batch.map(async r=>{data.history[r.t]=await history(r.symbol);}));
  await new Promise(resolve=>setTimeout(resolve,600));
}
data.news=await announcements();
data.newsAt=data.at;
const file=new URL('./dist/snapshot.js',import.meta.url);
const tmp=new URL('./dist/snapshot.tmp',import.meta.url);
await writeFile(tmp,'globalThis.MARKET_SNAPSHOT='+JSON.stringify(data)+';\n');
await rename(tmp,file);
console.log(JSON.stringify({assets:data.rows.length,news:data.news.length,at:new Date(data.at),bars:Object.fromEntries(['SOL','ETH','RNVDA'].map(t=>[t,data.history[t]?.length]))}));
