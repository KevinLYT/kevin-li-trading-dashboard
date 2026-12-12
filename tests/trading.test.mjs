import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Spot } from '../worker/bitget.mjs';
import '../dist/bottom-math.js';
import '../dist/trade-math.js';

const {study,setup,replay,size}=globalThis.TradeMath;
const snapshots=JSON.parse(await readFile(new URL('../dist/desk-bars.json',import.meta.url)));
const hour=Spot.intervals['1H'];
const linear=Array.from({length:240},(_,i)=>[i*hour,100+i,102+i,99+i,101+i,i+1]);

test('Spot rejects gaps, incomplete histories and unsupported symbols',async()=>{
  assert.throws(()=>Spot.clean(linear.slice(0,211),hour,240*hour));
  assert.throws(()=>Spot.clean(linear.filter((_,i)=>i!==45),hour,240*hour));
  await assert.rejects(Spot.load('UNKNOWN','1D'));
  await assert.rejects(Spot.load('BTC','constructor'));
  for(const token of Spot.pairs)for(const frame of Object.keys(Spot.intervals)){
    const {at,bars}=snapshots[token+'-'+frame];
    assert.equal(bars.length,480);
    assert.deepEqual(Spot.clean(bars,Spot.intervals[frame],at),bars);
  }
});

test('a steady one-unit move gives 2.5-wide half bands, prior highs, prior volume, Wilder range',()=>{
  const r=study({frame:'1H',at:240*hour,bars:linear}).at(-1);
  assert.equal(r.atr,3);
  assert.equal(r.rvol,240/234.5);
  assert.equal(r.upper,340);
  assert.equal(r.lower,318);
  assert.equal(r.width,2.5);
  assert.equal(r.ceiling,339);
  assert.equal(r.mid,336.5);
  assert.equal(r.floor,334);
  assert.equal(study({frame:'1H',at:240*hour,bars:linear},{multiplier:4}).at(-1).floor,331);
});

test('current bar cannot move its test bands, and later prices cannot alter earlier readings',()=>{
  const data=snapshots['BTC-4H'], baseline=study(data);
  const changed=structuredClone(data);
  changed.bars[300][4]*=2;
  changed.bars[300][2]=changed.bars[300][4];
  const altered=study(changed);
  assert.deepEqual(altered.slice(0,300),baseline.slice(0,300));
  for(const name of ['floor','mid','ceiling','upper','lower','avg'])assert.equal(altered[300][name],baseline[300][name]);
  assert.notEqual(altered[301].floor,baseline[301].floor);
});

test('lower touch coincides with oversold, recovery must close, repeated signals are suppressed',()=>{
  let found=0, warnings=0;
  for(const source of Object.values(snapshots)){
    const rows=study(source);
    for(const b of rows.slice(199)){
      const prior=rows.slice(b.i-5,b.i);
      if(b.upperSignal){
        warnings++;
        assert.ok(prior.some(p=>p.h>=p.ceiling && p.rsi>=70));
        assert.ok(b.closed && b.rsi>50 && b.rsi<70 && b.c<b.previousClose && b.inside);
      }
      if(!setup(b,'range').confirmed)continue;
      assert.ok(prior.some(p=>p.l<=p.floor && p.rsi<=30));
      assert.ok(!prior.some(p=>p.lowerSignal));
      assert.ok(b.rsi>30 && b.rsi<50 && b.c>b.previousClose && b.inside);
      if(!found++){
        const beforeClose=study({...source,bars:source.bars.slice(0,b.i+1),at:b.t+Spot.intervals[source.frame]-1});
        assert.equal(beforeClose.at(-1).lowerSignal,false);
        assert.equal(setup(beforeClose.at(-1),'range').confirmed,false);
        assert.ok(!replay(beforeClose,'range').some(t=>t.index===b.i));
      }
    }
  }
  assert.ok(found && warnings);
});

test('replay waits for the next open, charges two fees, prioritizes stops, and handles gap risk',()=>{
  const rows=Array.from({length:201},(_,i)=>({i,t:i*hour,o:100,c:100,h:101,l:99,closed:true,atr:4,recentLow:96,floor:99,lowerSignal:i===199}));
  rows[199].c=98;
  rows[200].h=120;rows[200].l=94;
  const [trade]=replay(rows,'range');
  assert.equal(trade.entry,100);
  assert.equal(trade.target,110);
  assert.equal(trade.exit,95);
  assert.equal(trade.reason,'stop');
  assert.ok(Math.abs(trade.net-(95*.999-100.1)/100.1)<1e-12);
  rows[200].closed=false;
  assert.equal(replay(rows,'range')[0].net,undefined);
  rows[200].closed=true;
  rows[200].o=90;
  assert.equal(replay(rows,'range')[0].reason,'skip');
  rows[200].o=100;rows[200].h=101;rows[200].l=99;
  rows.push({...rows[200],i:201,t:201*hour,o:90,l:88});
  assert.equal(replay(rows,'range')[0].exit,90);
});

test('sizing rounds down and caps fee-inclusive loss and cash; impossible plans are rejected',()=>{
  const order={entry:100,stop:95,target:110,capital:10000,risk:.5,fee:.1};
  const market={digits:3,minimum:1,minQty:0};
  const sized=size(order,market);
  assert.equal(sized.units,Math.floor(50/5.195*1000)/1000);
  assert.ok(sized.maxLoss<=50 && sized.rr<2);
  const capped=size({...order,risk:99},market);
  assert.ok(capped.capped && capped.cost<=order.capital);
  assert.equal(size({...order,target:100.01},market).error,'fee');
  assert.equal(size({...order,stop:101},market).error,'levels');
  assert.equal(size({...order,capital:.1},market).error,'small');
  assert.equal(size({...order,entry:NaN},market).error,'input');
});
