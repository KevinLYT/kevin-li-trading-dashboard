(()=>{
  'use strict';
  const DAY=86400000,periods=[21,55,100,200],genesis=Date.UTC(2009,0,3);
  const date=t=>new Date(t).toISOString().slice(0,10);
  const lastClosed=(now=Date.now())=>Math.floor(now/DAY)*DAY-DAY;
  function validate(bars){
    if(!Array.isArray(bars)||!bars.length)throw Error('日线缺失');
    for(let i=0;i<bars.length;i++){
      const b=bars[i];
      if(!Array.isArray(b)||b.length!==5||!b.every(Number.isFinite)||b[0]%DAY!==0||b[3]<=0||
        b[2]<Math.max(b[1],b[4])||b[3]>Math.min(b[1],b[4]))throw Error('日线 OHLC 异常');
      if(i&&b[0]!==bars[i-1][0]+DAY)throw Error('日线日期不连续');
    }
    return bars;
  }
  async function loadRange(first,last){
    const bars=[];
    for(let start=first; start<=last; start+=290*DAY){
      const end=Math.min(last,start+289*DAY);
      const params=new URLSearchParams({granularity:86400,start:new Date(start).toISOString(),end:new Date(end+DAY-1000).toISOString()});
      const res=await fetch('https://api.exchange.coinbase.com/products/BTC-USD/candles?'+params,{signal:AbortSignal.timeout(14000)});
      if(!res.ok)throw Error('Coinbase HTTP '+res.status);
      const raw=await res.json();
      if(!Array.isArray(raw))throw Error('日线格式异常');
      const batch=raw.map(([ts,l,h,o,c])=>[ts*1000,o,h,l,c]).filter(b=>b[0]>=start&&b[0]<=end).sort((a,b)=>a[0]-b[0]);
      validate(batch);
      if(batch[0][0]!==start||batch.at(-1)[0]!==end)throw Error('日线边界不完整');
      bars.push(...batch);
    }
    return validate(bars);
  }
  const labels=['继续观望','回撤观察','短线企稳','均线修复','严格条件齐备'];
  function rsiSeries(bars,period=14){
    let gain=0,loss=0;
    return bars.map((b,i)=>{
      if(!i)return null;
      const change=b[4]-bars[i-1][4],up=Math.max(0,change),down=Math.max(0,-change);
      if(i<=period){gain+=up;loss+=down;if(i<period)return null;gain/=period;loss/=period;}
      else {gain=(gain*(period-1)+up)/period;loss=(loss*(period-1)+down)/period;}
      return gain===0&&loss===0?50:loss===0?100:100-100/(1+gain/loss);
    });
  }
  function study(bars){
    validate(bars);
    const out=[],ema={},sums={},rsiValues=rsiSeries(bars);let sumLog=0;
    for(let i=0;i<bars.length;i++){
      const [t,o,h,l,c]=bars[i],current={};
      for(const p of periods){
        if(i<p)sums[p]=(sums[p]||0)+c;
        if(i===p-1)ema[p]=sums[p]/p;
        else if(i>=p)ema[p]+=(c-ema[p])*2/(p+1);
        current[p]=ema[p]??null;
      }
      sumLog+=Math.log(c);
      if(i>=200)sumLog-=Math.log(bars[i-200][4]);
      const cost=i>=199?Math.exp(sumLog/200):null;
      const growth=10**(5.84*Math.log10((t-genesis)/DAY)-17.01);
      const ahr=cost?c*c/(cost*growth):null;
      const r={i,t,o,h,l,c,ema:current,cost,growth,ahr,rsi:rsiValues[i],stage:null,checks:[]};
      out.push(r);
      // Full warm-up includes EMA200's 20-day slope and each low's prior 63-day high.
      if(i<219)continue;
      const window=out.slice(i-41,i+1);
      const trough=window.reduce((best,x)=>x.l<=best.l?x:best);
      const peak=Math.max(...out.slice(trough.i-63,trough.i).map(x=>x.h));
      const drawdown=1-trough.l/peak;
      const streak={};
      for(const p of [21,55]){
        streak[p]=0;
        for(let j=i;j>i-3&&out[j].c>out[j].ema[p];j--)streak[p]++;
      }
      const rising21=current[21]>out[i-5].ema[21],rising55=current[55]>out[i-5].ema[55];
      const stable=i-trough.i>=5 && streak[21]===3 && rising21;
      const middle=streak[55]===3 && rising55;
      const long100=c>current[100]&&current[100]>=out[i-10].ema[100];
      const long200=c>current[200]&&current[200]>=out[i-20].ema[200];
      const floor=Math.min(...window.map(x=>x.ahr??Infinity));
      const valuation=floor<.45&&ahr<1.2;
      const stretch=c/current[55]-1;
      const rsiConfirmed=rsiValues.slice(i-2,i+1).every(v=>v>=50&&v<=65);
      const rsiDays=rsiValues.slice(i-2,i+1).reverse().findIndex(v=>v<50||v>65);
      Object.assign(r,{troughDate:trough.t,trough:trough.l,drawdown,lowAge:i-trough.i,floor,stretch,streak,rising21,rising55,
        rsiConfirmed,rsiDays:rsiDays===-1?3:rsiDays,checks:[drawdown>=.15,stable,middle,long100,long200,valuation,stretch<=.12,rsiConfirmed]});
      r.stage=!r.checks[0]?0:!stable?1:!middle?2:r.checks.every(Boolean)?4:3;
    }
    return out;
  }
  function outcome(rows,i,asof){
    const r=rows[i],after=rows.slice(i+1,Math.min(i+30,asof)+1);
    const ret=n=>i+n<=asof?rows[i+n].c/r.c-1:null;
    return {i,ret7:ret(7),ret30:ret(30),ret90:ret(90),
      risk:after.length===30?Math.min(0,...after.map(x=>x.l/r.c-1)):null,
      broke:after.length===30?after.some(x=>x.l<r.trough):null};
  }
  function crossings(rows,asof=rows.length-1){
    const list=[];
    for(let i=219;i<=asof;i++){
      for(const level of [2,4]){
        if(rows[i].stage>=level&&(rows[i-1].stage??-1)<level)list.push({i,level});
      }
    }
    return list;
  }
  // The sample table suppresses closely spaced repeats. The candle chart shows every crossing.
  function episodes(rows,minStage,asof=rows.length-1){
    const list=[];let previous=-1000;
    for(let i=219;i<=asof;i++){
      if(rows[i].stage<minStage||(rows[i-1].stage??-1)>=minStage||i-previous<30)continue;
      previous=i;
      list.push(outcome(rows,i,asof));
    }
    return list;
  }
  function hindsight(rows,horizon,asof=rows.length-1){
    const rise={7:.05,21:.10,63:.20}[horizon],list=[];
    for(let i=Math.max(horizon,219);i+horizon<=asof;i++){
      const r=rows[i],past=rows.slice(i-horizon,i),future=rows.slice(i+1,i+horizon+1);
      if(past.some(x=>x.l<=r.l)||future.some(x=>x.l<r.l))continue;
      const gain=future.at(-1).c/r.c-1;
      if(gain>=rise)list.push({i,gain,known:rows[i+horizon].t});
    }
    return list;
  }
  function summarizeReturns(values){
    const sorted=values.filter(Number.isFinite).sort((a,b)=>a-b),count=sorted.length;
    const middle=Math.floor(count/2);
    return {count,median:count?(sorted[middle]+sorted[Math.floor((count-1)/2)])/2:null,
      losses:sorted.filter(x=>x<0).length};
  }
  function benchmark30(rows,asof){
    const returns=[];
    for(let i=219;i+30<=asof;i++)returns.push(rows[i+30].c/rows[i].c-1);
    return summarizeReturns(returns);
  }
  globalThis.BottomMath={DAY,periods,labels,date,lastClosed,validate,loadRange,study,rsiSeries,episodes,hindsight,outcome,crossings,summarizeReturns,benchmark30};
})();
