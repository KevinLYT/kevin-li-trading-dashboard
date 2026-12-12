import { Spot } from './worker/bitget.mjs';
import { writeFile, rename } from 'node:fs/promises';

const snapshot = {};
for (const ticker of Spot.pairs) {
  for (const frame of Object.keys(Spot.intervals)) {
    const result = await Spot.load(ticker, frame);
    snapshot[ticker+'-'+frame] = result;
    console.log(ticker,frame,result.bars.length,new Date(result.bars.at(-1)[0]).toISOString());
  }
}
await writeFile('dist/desk-bars.tmp',JSON.stringify(snapshot));
await rename('dist/desk-bars.tmp','dist/desk-bars.json');
