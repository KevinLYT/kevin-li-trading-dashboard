import './dist/calendar.js';
import './dist/radar-data.js';
import {Venues} from './worker/venues.mjs';
import {writeFile,rename} from 'node:fs/promises';
const source=globalThis.RadarData;
const snapshot={at:Date.now(),predictions:{},markets:{},feeds:{}};
const bea=await source.schedule('bea');
snapshot.feeds.bea=bea;
const calendar=RadarCalendar.merge(snapshot.feeds);
snapshot.fear=await source.fear();
for(const kind of Object.keys(source.specs))snapshot.predictions[kind]=await source.contract(kind,calendar);
for(const ticker of Object.keys(Venues.products)){
  for(const venue of ['binance','coinbase']){
    const [book,model,candles]=await Promise.all([Venues.book(ticker,venue),Venues.model(ticker,venue),Venues.candles(ticker,venue)]);
    snapshot.markets[venue+'-'+ticker]={book,model,candles};
  }
}
const tmp=new URL('./dist/radar-snapshot.tmp',import.meta.url);
await writeFile(tmp,'globalThis.RADAR_SNAPSHOT='+JSON.stringify(snapshot)+';\n');
await rename(tmp,new URL('./dist/radar-snapshot.js',import.meta.url));
console.log(JSON.stringify({at:new Date(snapshot.at),fear:snapshot.fear.history[0].value,contracts:Object.keys(snapshot.predictions).length,markets:Object.keys(snapshot.markets),bea:bea.length}));
