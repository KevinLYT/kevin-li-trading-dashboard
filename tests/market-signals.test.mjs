import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import '../dist/bottom-math.js';
import '../dist/flow-chart.js';

const { study, rsiSeries, outcome } = globalThis.BottomMath;
const history = JSON.parse(await readFile(new URL('../dist/btc-daily.json', import.meta.url)));
const analysis = study(history);
const HOUR = 3600000;

test('Wilder RSI seeds after 14 changes and uses the smoothed update', () => {
  const closes = [44.34,44.09,44.15,43.61,44.33,44.83,45.10,45.42,45.84,46.08,45.89,46.03,45.61,46.28,46.28,46.00];
  const rsi = prices => rsiSeries(prices.map(price => [0,0,0,0,price]));
  const values = rsi(closes);
  assert.ok(values.slice(0,14).every(value => value === null));
  assert.ok(Math.abs(values[14] - 70.464135) < 0.00001);
  assert.ok(Math.abs(values[15] - 66.249619) < 0.00001);
  for (const [step, expected] of [[0,50],[1,100],[-1,0]]) {
    assert.equal(rsi(closes.map((_, index) => 100 + index*step)).at(-1), expected);
  }
});

test('strict entries require all original criteria and three completed recovery readings', () => {
  const strict = analysis.filter(row => row.stage === 4);
  assert.ok(strict.length > 0);
  for (const row of strict) {
    assert.ok(row.checks.slice(0,7).every(Boolean));
    assert.ok(analysis.slice(row.i-2,row.i+1).every(day => day.rsi >= 50 && day.rsi <= 65));
  }
  assert.ok(analysis.some(row => row.stage === 3 && row.checks.slice(0,7).every(Boolean) && !row.rsiConfirmed));
});

test('replay at the signal close reproduces its stage and hides later returns', () => {
  const entry = analysis.find(row => row.stage === 4).i;
  const prefix = study(history.slice(0,entry+1));
  assert.deepEqual(prefix.at(-1), analysis[entry]);
  assert.equal(outcome(analysis,entry,entry+29).ret30,null);
  assert.equal(outcome(analysis,entry,entry+30).ret30,analysis[entry+30].c/analysis[entry].c-1);
});

test('heat expires, removes touched entries, resets at a gap and excludes future closes', () => {
  const spot = {bars:Array.from({length:72},(_,i)=>({t:(i+1)*HOUR,o:100,h:110,l:90,p:100,volume:2}))};
  const bars = spot.bars.map(({t})=>({t,h:100,l:100,p:100,v:6}));
  const sum = snapshot => snapshot.values.reduce((n,bin)=>n+bin.sum,0);
  const model = {at:72*HOUR,bars};
  assert.equal(sum(FlowChart.prepare(spot,model,72).latest),144);
  bars[70] = {...bars[70],h:110,l:90};
  const touched = FlowChart.prepare(spot,model,72,71*HOUR);
  assert.equal(touched.latest.t,71*HOUR);
  assert.equal(sum(touched.latest),6);
  const gap = FlowChart.prepare(spot,{...model,bars:bars.filter(bar=>bar.t!==40*HOUR)},72);
  assert.ok(gap.snapshots.every(s=>s.t<40*HOUR||s.t>=65*HOUR));
  assert.equal(gap.snapshots.find(s=>s.t>40*HOUR).t,65*HOUR);
});
