export const Spot = (() => {
  const intervals = { '1H':3600000, '4H':14400000, '1D':86400000 };
  const pairs = ['BTC','ETH','SOL','XRP','DOGE'];
  async function get(path, params) {
    const response = await fetch('https://api.bitget.com/api/v3/market/' + path + '?' + new URLSearchParams({category:'SPOT', ...params}),
      {signal:AbortSignal.timeout(9000)});
    if (!response.ok) throw Error('Bitget HTTP ' + response.status);
    const result = await response.json();
    if (result.code !== '00000' || !Array.isArray(result.data)) throw Error('Unavailable Bitget market');
    return result;
  }
  function clean(bars, step, at) {
    const unique = new Map();
    for (const bar of bars) {
      const [t,o,h,l,c,v] = bar;
      if (bar.length!==6 || !bar.every(Number.isFinite) || t%step || t>at || l<=0 || l>Math.min(o,c) || h<Math.max(o,c) || v<0) continue;
      unique.set(t,bar);
    }
    const sorted = [...unique.values()].sort((a,b)=>a[0]-b[0]).slice(-480);
    if (sorted.length<220 || sorted.some((b,i)=>i>0 && b[0]-sorted[i-1][0]!==step)) throw Error('Incomplete candles');
    return sorted;
  }
  async function load(ticker, frame, seed=[]) {
    if (!pairs.includes(ticker) || !Object.hasOwn(intervals,frame)) throw Error('Unsupported pair or interval');
    const symbol=ticker+'USDT', interval=frame==='1D'?'1Dutc':frame;
    const [market, fresh] = await Promise.all([
      get('instruments',{symbol}),
      get('candles',{symbol,interval,limit:500})
    ]);
    const instrument=market.data.find(m=>m.symbol===symbol && m.status==='online' && m.quoteCoin==='USDT');
    if (!instrument || !fresh.data.length) throw Error('Pair unavailable');
    const data=fresh.data.slice();
    const seedEnd=seed.at(-1)?.[0] || 0;
    for (let i=0; i<6 && data.length<480; i++) {
      const before=Math.min(...data.map(b=>Number(b[0])));
      if (before<=seedEnd) break;
      const page=await get('history-candles',{symbol,interval,endTime:before,limit:100});
      if (!page.data.some(b=>Number(b[0])<before)) break;
      data.push(...page.data.filter(b=>Number(b[0])<before));
    }
    const bars=clean([...seed,...data.map(b=>b.slice(0,6).map(Number))],intervals[frame],fresh.requestTime);
    return {ticker,frame,at:fresh.requestTime,bars,priceDigits:+instrument.pricePrecision,
      digits:+instrument.quantityPrecision,minimum:+instrument.minOrderAmount||0,minQty:+instrument.minOrderQty||0};
  }
  return {load,intervals,pairs,clean};
})();
