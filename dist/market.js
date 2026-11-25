(() => {
  'use strict';
  const DAY = 86400000;
  const groups = {
    '公链': 'BTC ETH SOL SUI AVAX ADA NEAR XRP BNB',
    'Meme': 'DOGE SHIB PEPE BONK WIF FLOKI PENGU TRUMP MEW',
    'AI': 'TAO RENDER FET VIRTUAL WLD',
    'DeFi': 'JUP RAY ORCA JTO AAVE UNI LDO',
    '基础设施': 'LINK ARB OP PYTH',
    '平台币': 'BGB',
    '半导体': 'RNVDA RAMD RINTC',
    '科技': 'RAAPL RMSFT RAMZN RMETA RGOOGL RPLTR',
    '汽车': 'RTSLA',
    '数字资产': 'RCOIN RMSTR'
  };
  const ecosystems = {
    Solana: 'SOL BONK WIF TRUMP MEW RENDER JUP JTO RAY ORCA PYTH PENGU',
    Ethereum: 'ETH SHIB PEPE FLOKI LINK LDO AAVE UNI ARB OP WLD',
    Base: 'VIRTUAL', Bittensor: 'TAO', Dogecoin: 'DOGE', Bitcoin: 'BTC'
  };
  const sector = {}, chains = {};
  for (const [label, tickers] of Object.entries(groups)) for (const t of tickers.split(' ')) sector[t] = label;
  for (const [label, tickers] of Object.entries(ecosystems)) for (const t of tickers.split(' ')) chains[t] = label;
  const symbols = Object.keys(sector);
  const source = 'https://api.bitget.com/api/v3/';
  async function api(path, params, attempt=0) {
    const res = await fetch(source + path + '?' + new URLSearchParams(params), {signal: AbortSignal.timeout(14000)});
    if (res.status===429 && attempt<3) {
      await new Promise(resolve=>setTimeout(resolve, (attempt+1)*1400+Math.random()*400));
      return api(path,params,attempt+1);
    }
    if (!res.ok) throw Error('Bitget HTTP ' + res.status);
    const json = await res.json();
    if (json.code !== '00000' || !Array.isArray(json.data)) throw Error('Bitget ' + json.code);
    return json;
  }
  const positive = x => Number.isFinite(+x) && +x > 0;
  const numeric = x => x != null && x !== '' && Number.isFinite(+x) ? +x : null;
  async function market() {
    const [instruments, quotes] = await Promise.all([api('market/instruments', {category:'SPOT'}), api('market/tickers', {category:'SPOT'})]);
    const ticks = new Map(quotes.data.map(q => [q.symbol,q]));
    const rows = [];
    for (const i of instruments.data) {
      const t = i.baseCoin.toUpperCase(), q = ticks.get(i.symbol);
      if (!sector[t] || i.status !== 'online' || i.quoteCoin !== 'USDT' || !q || !positive(q.lastPrice)) continue;
      const stock = i.symbolType === 'stock' && i.marketRegion === 'US' && i.instrumentType === 'stock';
      if (!stock && i.symbolType !== 'crypto') continue;
      const bid = +q.bid1Price, ask = +q.ask1Price;
      rows.push({t, base:i.baseCoin, symbol:i.symbol, name:i.fullName || i.baseCoin, stock, price:+q.lastPrice,
        change:numeric(q.price24hPcnt), volume:numeric(stock ? q.platformTurnover24h : q.turnover24h),
        spread:bid > 0 && ask >= bid ? (ask-bid)/((ask+bid)/2) : null, time:+q.ts});
    }
    if (!rows.length) throw Error('无可核验的交易对');
    return {at:quotes.requestTime, rows};
  }
  async function history(symbol) {
    const res = await api('market/candles', {category:'SPOT',symbol,interval:'1D',limit:'140'});
    let candles=res.data;
    const first=Math.min(...candles.map(c=>+c[0]));
    if(Number.isFinite(first) && first>res.requestTime-95*DAY) {
      const older=await api('market/history-candles',{category:'SPOT',symbol,interval:'1D',endTime:String(first-1),limit:20});
      candles=[...older.data,...candles];
    }
    return [...new Map(candles.filter(c=>positive(c[0]) && positive(c[4])).map(c=>[+c[0]+DAY,+c[4]])).entries()]
      .filter(c=>c[0]<=res.requestTime).sort((a,b)=>a[0]-b[0]);
  }
  async function announcements() {
    const types = ['coin_listings','maintenance_system_updates','symbol_delisting','latest_news'];
    const [results, englishResults] = await Promise.all([
      Promise.all(types.map(annType=>api('public/annoucements',{language:'zh_CN',annType,limit:10}))),
      Promise.all(types.map(annType=>api('public/annoucements',{language:'en_US',annType,limit:10}).catch(()=>({data:[]}))))
    ]);
    const english = new Map(englishResults.flatMap(r=>r.data).map(n=>[String(n.annId),n]));
    const items = new Map();
    for (const res of results) for (const n of res.data) {
      if (!/^https:\/\/www\.bitget\.com\//.test(n.annUrl) || !positive(n.cTime)) continue;
      const title = n.annTitle;
      const subject=n.annSubType==='asset_maintenance' ? title.split(/\s+-\s+/)[0] : title;
      const related = symbols.filter(t=>{
        const re = new RegExp('(^|[^a-zA-Z0-9])'+t+'(?=USDT|[^a-zA-Z0-9]|$)','i');
        return re.test(subject);
      });
      if (!related.length) continue;
      const derivative = /合约|杠杆|跟单|期货|futures|margin|copy trading/i.test(title);
      let direction=0, impact='公告涉及该标的。请核对原文的产品范围与生效时间。';
      let caveat='公告本身不能确定后续价格方向。';
      if (!derivative && /下架|下线|delist/i.test(title)) {
        direction=-1; impact='交易渠道可能收窄，需核对公告涉及的具体交易对。'; caveat='部分报价币种下架时，其他交易对可能仍可交易。';
      } else if (!derivative && /暂停|suspend/i.test(title)) {
        direction=-1; impact='链上资金进出暂时受限，跨平台调拨可能变慢。'; caveat='维护影响取决于具体网络、业务范围和恢复时间。';
      } else if (!derivative && /恢复|resume/i.test(title)) {
        direction=1; impact='受影响的资金通道恢复，有助于资产调拨。'; caveat='技术服务恢复对买盘的影响需结合成交额观察。';
      } else if (!derivative && n.annSubType==='spot' && n.annType==='coin_listings') {
        direction=1; impact='新增现货渠道有助于扩大交易可及性。'; caveat='上市初期的价差和波动可能较大。';
      }
      const translation=english.get(String(n.annId));
      const validEnglish=translation && /^https:\/\/www\.bitget\.com\//.test(translation.annUrl);
      items.set(n.annId,{title, url:n.annUrl, titleEn:validEnglish?translation.annTitle:null, urlEn:validEnglish?translation.annUrl:null, date:new Date(+n.cTime).toISOString(), tickers:related,
        source:'Bitget 公告', direction, impact,caveat});
    }
    return [...items.values()];
  }
  // Both legs must have a closed bar at the same timestamp. Weekends allow up to three days of lag.
  function paired(a,b,series,at) {
    if (!a || !b) return [];
    const limit = Math.min(at,a.time,b.time), right = new Map(series[b.t] || []);
    return (series[a.t] || []).filter(([ts])=>ts<=limit && right.has(ts)).map(([ts,v])=>[ts,v/right.get(ts)]);
  }
  function before(series, target, tolerance=DAY) {
    const item = series.findLast(p=>p[0]<=target);
    return item && target-item[0]<=tolerance ? item : null;
  }
  function pairInfo(a,b,series,at) {
    const end=Math.min(a.time,b.time,at), sync=Math.abs(a.time-b.time)<=15*60000 && at-end<=15*60000;
    const bars=paired(a,b,series,at), last=bars.at(-1);
    const anchor=sync ? end : last?.[0], ratio=sync ? a.price/b.price : last?.[1];
    const periods={};
    for(const d of [7,30,90]) {
      const point=before(bars,anchor-d*DAY, a.stock||b.stock ? 3*DAY : DAY);
      periods[d]=point && ratio ? {date:point[0], ratio:point[1], change:ratio/point[1]-1} : null;
    }
    return {bars,ratio,anchor,sync,periods};
  }
  const clamp = (v,min,max)=>Math.max(min,Math.min(max,v));
  function evidence(items,t,at) {
    return items.filter(n=>n.tickers.includes(t) && Date.parse(n.date)<=at).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
  }
  function metrics(r,series,at,stories) {
    const bars=(series[r.t] || []).filter(c=>c[0]<=r.time);
    const tolerance=r.stock?3*DAY:DAY;
    const ret=d=>{const p=before(bars,r.time-d*DAY,tolerance);return p?r.price/p[1]-1:null;};
    const vals=bars.filter(c=>c[0]>=r.time-30*DAY).map(c=>c[1]);
    let high=0, dd=0;
    for(const price of [...vals,r.price]) {high=Math.max(high,price);dd=Math.max(dd,1-price/high);}
    const news=evidence(stories,r.t,at);
    const recent=news.filter(n=>at-Date.parse(n.date)<14*DAY && n.direction!==0);
    const net=recent.reduce((s,n)=>s+n.direction*(1-(at-Date.parse(n.date))/(14*DAY)),0);
    return {...r,week:ret(7),month:ret(30),drawdown:vals.length>=15&&ret(30)!==null?dd:null,
      news, recent, newsScore:clamp(5+2.5*net,0,10), stale:at-r.time>15*60000, bars};
  }
  const median=vs=>{const a=vs.filter(Number.isFinite).sort((x,y)=>x-y);return a.length?(a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2:null;};
  function rank(data,stories) {
    const rows=data.rows.map(r=>metrics(r,data.history,data.at,stories));
    const medians=[false,true].map(s=>median(rows.filter(r=>r.stock===s&&!r.stale).map(r=>r.month)));
    for (const r of rows) {
      const base=medians[Number(r.stock)];
      if(r.stale || [r.week,r.month,r.drawdown,r.volume,r.spread,base].some(v=>!Number.isFinite(v))) {r.score=null;continue;}
      r.relative=r.month-base;
      r.parts=[
        ['相对强度',clamp(15+75*r.relative,0,30),30],
        ['价格动量',clamp(12.5+50*r.week+25*r.month,0,25),25],
        ['交易流动性',clamp(2.5*(Math.log10(Math.max(1,r.volume))-3),0,10)+clamp(10-2000*r.spread,0,10),20],
        ['回撤控制',clamp(15-50*r.drawdown,0,15),15],['消息影响',r.newsScore,10]
      ];
      r.score=Math.round(r.parts.reduce((sum,p)=>sum+p[1],0));
    }
    return rows;
  }
  globalThis.MarketLens={DAY,sector,chains,symbols,market,history,announcements,pairInfo,before,rank,evidence};
})();
