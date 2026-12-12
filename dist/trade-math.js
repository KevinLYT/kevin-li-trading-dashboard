(() => {
  'use strict';
  const step = {'1H':3600000,'4H':14400000,'1D':86400000};
  const periods = [21,55,100,200];
  function study(series, options={}) {
    const {length=20,multiplier=2.5,low=30,high=70}=options;
    let first=0, second=0, center=null;
    const {bars,at,frame} = series;
    const rsi = BottomMath.rsiSeries(bars), sums = {}, ema = {}, output = [];
    let atr = 0;
    bars.forEach(([t,o,h,l,c,v],i) => {
      const prev = output.at(-1);
      const tr = prev ? Math.max(h-l,Math.abs(h-prev.c),Math.abs(l-prev.c)) : h-l;
      atr = i<14 ? atr+tr/14 : (atr*13+tr)/14;
      for(const p of periods) {
        if(i<p) sums[p]=(sums[p]||0)+c;
        if(i===p-1) ema[p]=sums[p]/p;
        else if(i>=p) ema[p]+=(c-ema[p])*2/(p+1);
      }
      const row = {t,o,h,l,c,v,i,time:t/1000,closed:t+step[frame]<=at,ema:{...ema},rsi:rsi[i],atr:i>=13?atr:null};
      // Freeze the channel at the previous close so this candle cannot move its own test level.
      if(i>0) {
        const movement=Math.abs(c-prev.c);
        first=i===1?movement:first+2/(length+1)*(movement-first);
        second=i===1?first:second+(first-second)/length;
        const width=second*multiplier;
        if(i>=2*length){
          row.mid=center;
          row.ceiling=center+prev.width;
          row.floor=center-prev.width;
          row.lowerTouch=l<=row.floor;
          row.upperTouch=h>=row.ceiling;
          const recent=output.slice(-5);
          row.wasLow=recent.some(b=>b.lowerTouch && b.rsi<=low);
          row.wasHigh=recent.some(b=>b.upperTouch && b.rsi>=high);
          row.inside=c>row.floor && c<row.ceiling;
          row.recovered=row.rsi>low && row.rsi<50;
          row.cooled=row.rsi<high && row.rsi>50;
          row.reversal=row.inside && row.recovered && row.wasLow && c>prev.c;
          row.warning=row.inside && row.cooled && row.wasHigh && c<prev.c;
          row.lowerSignal=row.closed && row.reversal && !recent.some(b=>b.lowerSignal);
          row.upperSignal=row.closed && row.warning && !recent.some(b=>b.upperSignal);
          row.lowWatch=[...recent.slice(-4),row].some(b=>b.lowerTouch && b.rsi<=low);
          row.highWatch=[...recent.slice(-4),row].some(b=>b.upperTouch && b.rsi>=high);
        }
        center=Math.max(c-width,Math.min(c+width,center??prev.c));
        row.width=width;
      }
      if(i>=20) {
        const past=output.slice(-20);
        row.upper=Math.max(...past.map(b=>b.h));
        row.lower=Math.min(...past.map(b=>b.l));
        row.avg=past.slice(-10).reduce((sum,b)=>sum+b.v,0)/10;
        row.rvol=row.avg>0?v/row.avg:null;
        row.previousHigh=prev.h;
        row.previousClose=prev.c;
        row.recentLow=Math.min(l,...past.slice(-5).map(b=>b.l));
      }
      if(i>=199) {
        row.direction=c>ema[21] && ema[21]>ema[55]?1:c<ema[21] && ema[21]<ema[55]?-1:0;
        row.stopLow=Math.min(...output.slice(-4).map(b=>b.l),l);
      }
      output.push(row);
    });
    return output;
  }
  function setup(row, strategy) {
    if(strategy==='range'){
      const checks=[!!row.wasLow,!!row.inside,!!row.recovered,row.c>row.previousClose];
      const stop=Math.min(row.floor,row.recentLow)-row.atr*.25;
      return {checks,trigger:row.floor,stop,confirmed:row.closed && row.i>=199 && stop>0 && !!row.lowerSignal};
    }
    const pullback=strategy==='retest';
    const checks=[
      row.ema[21]>row.ema[55] && row.c>row.ema[55],
      pullback ? row.l<=row.ema[21] && row.c>row.ema[21] : row.c>row.upper,
      pullback ? row.c>row.previousHigh : row.rvol!==null && row.rvol>=1.25,
      row.rsi>=50 && row.rsi<70
    ];
    const trigger=pullback ? Math.max(row.previousHigh,row.ema[21]) : row.upper;
    const stop=pullback ? row.stopLow-row.atr*.25 : row.upper-row.atr;
    return {checks, trigger, stop, confirmed:row.closed && row.i>=199 && stop>0 && checks.every(Boolean)};
  }
  function replay(rows,strategy) {
    const trades=[];
    const fee=.001;
    const closed=rows.filter(r=>r.closed);
    for(let i=199;i<closed.length;i++) {
      const plan=setup(closed[i],strategy);
      if(!plan.confirmed) continue;
      const next=closed[i+1];
      const item={index:i,signal:closed[i],stop:plan.stop};
      trades.push(item);
      if(!next) break;
      const entry=next.o, risk=entry-plan.stop;
      if(risk<=0){item.reason='skip'; continue;}
      item.entry=entry;
      item.target=entry+2*risk;
      for(let j=i+1;j<=i+10 && j<closed.length;j++) {
        const b=closed[j];
        // Gaps fill at the open for stops. Within a candle the adverse hit takes priority.
        if(b.o<=plan.stop){item.exit=b.o;item.reason='stop';}
        else if(b.o>=item.target){item.exit=item.target;item.reason='target';}
        else if(b.l<=plan.stop){item.exit=plan.stop;item.reason='stop';}
        else if(b.h>=item.target){item.exit=item.target;item.reason='target';}
        else if(j===i+10){item.exit=b.c;item.reason='time';}
        if(item.reason) {
          item.net=(item.exit*(1-fee)-entry*(1+fee))/(entry*(1+fee));
          item.exitTime=b.t;
          i=j-1;
          break;
        }
      }
      if(!item.reason) break;
    }
    return trades;
  }
  function size(plan,series) {
    const {entry,stop,target,capital,risk,fee}=plan;
    if(![entry,stop,target,capital,risk,fee].every(Number.isFinite) || capital<=0 || risk<=0 || risk>100 || fee<0 || fee>=100) return {error:'input'};
    if(!(0<stop && stop<entry && entry<target))return {error:'levels'};
    const cost=entry*(1+fee/100);
    const loss=cost-stop*(1-fee/100), gain=target*(1-fee/100)-cost;
    if(gain<=0)return {error:'fee'};
    const budget=capital*risk/100;
    const scale=10**series.digits;
    const units=Math.floor(Math.min(capital/cost,budget/loss)*scale)/scale;
    if(!Number.isFinite(units) || units<=0 || units<series.minQty || units*entry<series.minimum)return {error:'small'};
    return {units,cost:cost*units,maxLoss:loss*units,gain:gain*units,rr:gain/loss,budget,capped:capital/cost<budget/loss};
  }
  globalThis.TradeMath={step,study,setup,size,replay};
})();
