import './dist/bottom-math.js';
import {writeFile,rename} from 'node:fs/promises';
const {date,lastClosed,loadRange}=BottomMath;
const bars=await loadRange(Date.UTC(2016,0,1),lastClosed());
const file=new URL('./dist/btc-daily.json',import.meta.url);
const tmp=new URL('./dist/btc-daily.tmp',import.meta.url);
await writeFile(tmp,JSON.stringify(bars));
await rename(tmp,file);
console.log({count:bars.length,first:date(bars[0][0]),last:date(bars.at(-1)[0])});
