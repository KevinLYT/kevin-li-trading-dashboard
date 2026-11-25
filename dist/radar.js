(()=>{
  'use strict';
  const R=RadarData,C=RadarCalendar,{ico,esc,fmt,price,volume}=UI;
  const tickers=['BTC','ETH','SOL','XRP','DOGE'],venues={binance:'Binance',coinbase:'Coinbase'},minute=60000,day=86400000;
  const seed=globalThis.RADAR_SNAPSHOT;
  const read=(key,alt)=>{try{return JSON.parse(localStorage.getItem(key))??alt;}catch{return alt;}};
  const store=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));}catch{}};
  const cache=read('ml-radar-v4',{}),state={t:'BTC',v:'binance',kind:'fed',when:'upcoming',category:'全部',limit:6,cell:null,levels:5,modelNote:false};
  const data={fear:seed.fear,predictions:{...seed.predictions},feeds:{...seed.feeds},markets:structuredClone(seed.markets)};
  if(cache.saved>=seed.at){
    data.fear=cache.fear||data.fear;Object.assign(data.predictions,cache.predictions);Object.assign(data.feeds,cache.feeds);
    for(const [k,m] of Object.entries(cache.markets||{}))data.markets[k]={...data.markets[k],...m};
  }
  let events=C.merge(data.feeds);
  const lastTry=new Map(),busy=new Set(),errors=new Set();
  const persist=()=>store('ml-radar-v4',{...data,saved:Date.now()});
  const et=(t,opt={})=>new Intl.DateTimeFormat(I18n.locale,{timeZone:'America/New_York',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23',...opt}).format(t);
  const time=t=>new Intl.DateTimeFormat('en-GB',{timeZone:'America/New_York',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(t);
  const stamp=t=>Number.isFinite(t)?et(t,{year:'numeric'})+' ET':'时间待核';
  const pval=v=>v==null?'—':fmt(v*100,2)+'%';
  const money=v=>v==null?'—':'$'+volume(v);
  const active=k=>{const m=data.predictions[k];return m&&R.cutoff(m,events)>Date.now()?m:null;};
  const marketKey=()=>state.v+'-'+state.t;
  const source=(url,name)=>`<a class="source-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(name)} ↗</a>`;
  const datasetLabel={fed:'Fed',ppi:'PPI',pce:'PCE',cpi:'CPI',nfp:'NFP',gdp:'GDP',jolts:'JOLTS',ecb:'ECB',boj:'BOJ',boe:'BoE',presser:'Fed',minutes:'Fed',election:'美国',fiscal:'美国'};
  const credit={fed:'美联储',presser:'美联储',minutes:'美联储',jolts:'美国劳工统计局',nfp:'美国劳工统计局',ppi:'美国劳工统计局',cpi:'美国劳工统计局',pce:'美国经济分析局',gdp:'美国经济分析局',boe:'英国央行',boj:'日本央行',ecb:'欧洲央行',election:'美国联邦选举委员会',fiscal:'美国联邦法律'};
  function eventTime(e){
    if(e.zone)return `${e.when} · ${e.zone==='Asia/Tokyo'?'东京':'纽约'}日期（时刻未定）`;
    return stamp(Date.parse(e.when));
  }
  function countdown(e){
    if(e.zone)return C.upcoming(e)?'日期已排定':'日期已过';
    const minutes=Math.ceil((Date.parse(e.when)-Date.now())/minute);
    if(minutes<=0)return '时点已过';
    if(minutes<60)return `距今 ${minutes} 分钟`;
    if(minutes<1440)return `距今 ${Math.ceil(minutes/60)} 小时`;
    return `距今 ${Math.floor(minutes/1440)} 天 ${Math.floor(minutes%1440/60)} 小时`;
  }
  const lead=m=>m?.rows?.length?m.rows.reduce((a,b)=>a.p>=b.p?a:b):null;
  function hikes(m){
    if(!m?.complete)return null;
    const ups=m.rows.filter(r=>/bps increase$/i.test(r.raw));
    if(ups.length!==2||m.rows.length!==5)return null;
    const sum=ups.reduce((s,r)=>s+r.p,0);
    return sum<=1?sum:null;
  }
  function summary(){
    const now=Date.now(),e=events.find(x=>C.upcoming(x,now)),m=active('fed'),best=lead(m),f=data.fear?.history?.[0];
    const hike=hikes(m);
    const names={'Extreme Fear':'极度恐惧',Fear:'恐惧',Neutral:'中性',Greed:'贪婪','Extreme Greed':'极度贪婪'};
    const fprev=data.fear?.history?.find(x=>f&&Math.abs(f.time-x.time-day)<3600000);
    return `<div class="radar-strip"><section class="signal upcoming"><div class="signal-cap"><span>下一宏观节点</span><b>${e?esc(datasetLabel[e.type]):'—'}</b></div><div class="signal-main">${e?esc(C.types[e.type][0]):'暂无已核实排期'}</div><div class="signal-meta">${e?esc(eventTime(e)):'请查阅官方日历'}</div><div class="signal-bottom"><small>${e?esc(countdown(e)):''}</small><button data-r-go="events">事件日历 ↗</button></div></section>
      <section class="signal"><div class="signal-cap"><span>美联储利率预期</span><b>Polymarket</b></div><div class="signal-main number">${hike!==null?pval(hike):best?pval(best.p):'—'} <small>${hike!==null?'任意加息 · 两档合计':best?esc(best.label):'暂无开放合约'}</small></div><div class="signal-meta">${m?esc(m.title):'等待下一期合约'}</div><div class="signal-bottom"><small>${m?'报价快照 '+esc(et(m.at))+' ET':''}</small><button data-r-go="odds">全部概率 ↗</button></div></section>
      <section class="signal sentiment"><div class="signal-cap"><span>BTC 恐惧与贪婪</span>${source('https://alternative.me/crypto/fear-and-greed-index/','Alternative.me')}</div><div class="signal-main number">${f?fmt(f.value,0):'—'}<small>/ 100　${esc(names[f?.label]||'')}</small></div><div class="fear-bar" aria-hidden="true"><i style="left:${f?.value||0}%"></i></div><div class="signal-bottom"><small>${f?new Date(f.time).toISOString().slice(0,10)+' UTC · 日值':''}</small><small>${fprev?'较前日 '+(f.value>=fprev.value?'+':'')+(f.value-fprev.value)+' 点':''}</small></div></section></div>`;
  }
  function calendarPanel(){
    const now=Date.now(),future=state.when==='upcoming';
    const filtered=events.filter(e=>C.upcoming(e,now)===future&&(state.category==='全部'||C.types[e.type][1]===state.category));
    if(!future)filtered.reverse();
    return `<section class="panel radar-panel" id="event-calendar"><div class="section-title"><h2>宏观事件日历</h2><span class="micro">纽约时间 ET</span></div>
      <div class="radar-tools"><div class="tabs">${[['upcoming','即将到来'],['past','已过节点']].map(([k,l])=>`<button class="tab-btn ${k===state.when?'on':''}" data-r-when="${k}">${l}</button>`).join('')}</div><select aria-label="事件类型" data-r-category>${['全部','通胀','就业','增长','央行','政治'].map(k=>`<option ${state.category===k?'selected':''}>${k}</option>`).join('')}</select></div>
      <div class="event-list">${filtered.slice(0,state.limit).map(e=>`<article><div class="event-time"><b>${esc(e.zone?e.when:et(Date.parse(e.when),{year:'numeric',hour:undefined,minute:undefined}))}</b><span>${e.zone?(e.zone==='Asia/Tokyo'?'东京 · 时刻未定':'纽约 · 时刻未定'):time(Date.parse(e.when))+' ET'}</span></div><div class="event-copy"><div class="event-title"><span class="tag">${esc(C.types[e.type][1])}</span><h3>${esc(C.types[e.type][0])}</h3></div><small>${esc(e.period)}${e.prior?' · '+esc(e.prior):''}</small><p>${esc(C.types[e.type][2])}</p>${source(e.url,credit[e.type])}</div></article>`).join('')||'<p class="empty">该分类暂无已核实的排期。</p>'}</div>
      <div class="radar-footer"><small>央行和政治排期核对至 ${C.verified}。美国统计日历会尝试读取官方订阅，机构可能改期。</small>${filtered.length>state.limit?`<button class="btn" data-r-more>更多 ${filtered.length-state.limit} 项 ↓</button>`:''}</div></section>`;
  }
  function oddsPanel(){
    const kind=state.kind,m=active(kind);
    let body='<div class="empty">暂无可核验的开放合约，已截止的报价不再展示。</div>';
    if(m){
      const top=lead(m),rows=m.rows,wide=rows.some(x=>x.bid!==null&&x.ask!==null&&x.ask-x.bid>=.1);
      const latest=Math.max(...rows.map(r=>r.updated||0));
      body=`<div class="odds-heading"><div><h3>${esc(m.title)}</h3><small>${esc(R.specs[kind].measure)}</small></div><b>${money(m.volume)}<small>合约累计成交额</small></b></div>
        <div class="odd-col-head"><span>结算分档</span><span>Yes 隐含概率</span><span>买价 / 卖价</span></div><div class="odd-list">${rows.map(r=>`<div class="odd-row ${r===top?'top':''}"><span>${esc(I18n.english?r.raw:r.label)}</span><div class="odd-bar"><i style="width:${r.p*100}%"></i><b>${pval(r.p)}</b></div><span>${pval(r.bid)} / ${pval(r.ask)}</span></div>`).join('')}</div>
        <p class="odds-note">${wide?'至少一档买卖价差超过或等于 10 个百分点，概率读数对成交较敏感。 ':''}各档取独立 Yes 报价，合计 ${pval(rows.reduce((a,r)=>a+r.p,0))}；${m.complete?'保留原始报价。':'当前仅展示可交易且有报价的分档。'}</p>
        <div class="radar-footer"><small>获取 ${stamp(m.at)}${latest?' · 最新合约更新 '+stamp(latest):''}<br>合约截止 ${stamp(m.end)}。经济数据公布时间见日历。</small>${source('https://polymarket.com/event/'+m.slug,'合约与结算规则')}</div>`;
    }
    return `<section class="panel radar-panel" id="prediction-odds"><div class="section-title"><h2>预测市场定价</h2><span class="micro">POLYMARKET</span></div><div class="tabs odds-tabs">${Object.entries(R.specs).map(([k,s])=>`<button class="tab-btn ${k===kind?'on':''}" data-r-kind="${k}">${esc(s.label)}</button>`).join('')}</div>${body}</section>`;
  }
  function bookPanel(b){
    if(!b)return '<div class="empty">该场所盘口暂缺。</div>';
    const depth=Math.min(100,b.bids.length,b.asks.length),bids=b.bids.slice(0,depth),asks=b.asks.slice(0,depth);
    const sum=arr=>arr.reduce((s,[p,q])=>s+p*q,0),buy=sum(bids),sell=sum(asks),share=buy/(buy+sell)*100;
    const max=Math.max(...[...bids,...asks].map(([p,q])=>p*q));
    function side(arr,label){return `<div class="book-side"><div class="book-label"><b>${label}价</b><span>数量 · ${state.t}</span></div>${arr.slice(0,state.levels).map(([p,q])=>`<div class="book-line"><i style="width:${Math.max(.5,p*q/max*100)}%"></i><b>${price(p)}</b><span>${fmt(q,5)}</span></div>`).join('')}</div>`;}
    return `<div class="book-stats"><b>${fmt(share,1)}% <small>买盘占比</small></b><span>前 ${depth} 档 · 价差 ${fmt((asks[0][0]-bids[0][0])/((asks[0][0]+bids[0][0])/2)*10000,4)} bp</span></div><div class="book-meter"><i style="width:${share}%"></i></div>
      <div class="book-values"><span>买 ${volume(buy)}</span><span>卖 ${volume(sell)} ${esc(b.quote)}</span></div><div class="book-grid">${side(bids,'买')}${side(asks,'卖')}</div>
      <div class="radar-footer"><small>${Date.now()-b.at>90000||errors.has('book'+marketKey())?'盘口快照':'盘口更新'} ${stamp(b.at)}<br>${esc(b.pair)} 现货 · 挂单可随时撤销</small><button class="small-link" data-r-levels>${state.levels===5?'展开 20 档':'收起'} ${state.levels===5?'↓':'↑'}</button></div>`;
  }
  function heatPanel(m){
    if(!m)return '<div class="empty">该合约的可核验日内数据暂缺。</div>';
    const g=R.scenarioBins(m),ny=g.cells.length,nx=g.cells[0].length;
    const color=v=>{if(!v||!g.max)return '#292839';const stops=['#35334a','#464361','#5f587a','#807395','#ad8caa','#d6a497','#f1cc91'];return stops[Math.min(stops.length-1,Math.floor(Math.sqrt(v/g.max)*stops.length))];};
    let r=state.cell?.r,c=state.cell?.c;
    if(r==null||c==null){c=nx-1;r=g.cells.reduce((best,row,i)=>row[c].sum>g.cells[best][c].sum?i:best,0);}
    const val=g.cells[r][c],p0=g.lo+r*(g.hi-g.lo)/ny,p1=g.lo+(r+1)*(g.hi-g.lo)/ny;
    const ref=(g.hi-g.price)/(g.hi-g.lo)*100;
    return `<div class="heat-label"><span>${esc(m.label)}</span><b>${Date.now()-m.at>2*3600000?"历史快照 · ":""}情景估算</b></div>
      <div class="heat-board"><div class="scale-y"><span>${price(g.hi)}</span><span>${price((g.hi+g.lo)/2)}</span><span>${price(g.lo)}</span></div><div class="heat-map" tabindex="0" role="group" aria-label="潜在清算区热图，方向键可逐格查看">${[...g.cells].reverse().map((row,iy)=>row.map((cell,x)=>`<i data-r-cell="${ny-1-iy},${x}" class="${r===ny-1-iy&&c===x?'picked':''}" style="background:${color(cell.sum)}"></i>`).join('')).join('')}<div class="mark-price" style="top:${ref}%"></div></div><div class="heat-axis"><span>${et(g.start)}</span><span>${time(g.start+12*3600000)}</span><span>${time(g.end)} ET</span></div></div>
      <div class="heat-readout"><span>${price(p0)}–${price(p1)} ${esc(m.quote)} · ${time(g.start+(c+1)*2*3600000)} ET</span><b>强度 ${fmt(g.max?val.sum/g.max*100:0,0)} / 100</b></div>
      <div class="radar-footer"><small>${esc(m.source)} · 末根收盘 ${stamp(m.at)}</small><button class="small-link" data-r-method>${state.modelNote?'收起口径':'估算口径'} ${state.modelNote?'↑':'↓'}</button></div>
      ${state.modelNote?`<p class="model-note">横轴为最近 24 小时的两小时时点，纵轴为价格，虚线为末根收盘。每根小时线假设多空在收盘价开仓，各自距追保价 1%、3%、6% 三档等权，以成交额加权（Coinbase 按合约乘数折算）。触及的价位和超过 24 小时的假设仓位退出。亮度表示窗口内相对集中度。真实开仓价、保证金和跨仓抵押不可见，此图用来做压力情景，不提供账户强平量。 ${source(m.url,'合约数据来源')}</p>`:''}
      ${m.oi!=null||m.rate!=null?`<div class="deriv-line">${m.oi!=null?`合约持仓 ${fmt(m.oi,2)} ${state.t}`:''}${m.rate!=null?`　资金费率 ${fmt(m.rate*100,5)}%${m.rateHours?' / '+fmt(m.rateHours)+'h':''}`:''} · ${stamp(m.metaAt)}</div>`:''}`;
  }
  function flow(){
    const mk=data.markets[marketKey()]||{};
    return `<section class="flow-section"><div class="flow-control"><div class="section-title"><h2>盘口与清算热图</h2></div><div class="flow-filters"><div class="tabs">${Object.entries(venues).map(([k,v])=>`<button class="tab-btn ${k===state.v?'on':''}" data-r-venue="${k}">${v}</button>`).join('')}</div><select aria-label="盘口与清算标的" data-r-ticker>${tickers.map(t=>`<option ${t===state.t?'selected':''}>${t}</option>`).join('')}</select></div></div>
      <div class="flow-grid"><section class="panel flow-card"><div class="panel-head"><h3>现货挂单深度</h3><span class="micro">${venues[state.v]} · ${state.t}</span></div>${bookPanel(mk.book)}</section><section class="panel flow-card"><div class="panel-head"><h3>潜在清算区热图</h3><span class="micro">24H · 模型</span></div>${heatPanel(mk.model)}</section></div></section>`;
  }
  function replace(id,fn){const el=document.getElementById(id);if(el)I18n.setHTML(el,fn());}
  function render(){
    replace('market-signals',summary);replace('event-radar',()=>calendarPanel()+oddsPanel());replace('market-flow',flow);
  }
  function queue(key,ttl,load,onDone,force=false){
    if(busy.has(key)||(!force&&Date.now()-(lastTry.get(key)||0)<ttl))return;
    busy.add(key);lastTry.set(key,Date.now());
    load().then(value=>{onDone(value);errors.delete(key);persist();}).catch(()=>errors.add(key)).finally(()=>{
      busy.delete(key);
      if(key.startsWith('book')||key.startsWith('model')){if(key.endsWith(marketKey()))replace('market-flow',flow);}
      else {replace('market-signals',summary);if(!document.querySelector('#event-radar :focus'))replace('event-radar',()=>calendarPanel()+oddsPanel());}
    });
  }
  let binanceRegionLimited=false;
  async function liveBinance(t){
    if(binanceRegionLimited)return null;
    const api='https://fapi.binance.com/fapi/v1/',sym=t+'USDT';
    const res=await fetch(api+'klines?symbol='+sym+'&interval=1h&limit=73',{signal:AbortSignal.timeout(4500)});
    if(res.status===451||res.status===403)binanceRegionLimited=true;
    if(!res.ok)return null;
    const raw=await res.json(),now=Date.now();
    const bars=raw.filter(c=>+c[6]<now).map(c=>({t:+c[6]+1,h:+c[2],l:+c[3],p:+c[4],v:+c[7]})).filter(c=>c.h>=c.p&&c.p>=c.l&&c.l>0&&Number.isFinite(c.v)&&c.v>=0);
    if(bars.length<48||now-bars.at(-1).t>2*3600000)return null;
    const [oi,mark]=await Promise.allSettled(['openInterest','premiumIndex'].map(path=>fetch(api+path+'?symbol='+sym,{signal:AbortSignal.timeout(3500)}).then(r=>r.ok?r.json():null)));
    return {bars,at:bars.at(-1).t,source:'Binance 合约小时线',label:'Binance USDⓈ-M · '+sym,quote:'USDT',
      oi:oi.value?.openInterest?Number(oi.value.openInterest):null,rate:mark.value?.lastFundingRate?Number(mark.value.lastFundingRate):null,metaAt:now,
      url:'https://developers.binance.com/docs/derivatives/usds-margined-futures/market-data/rest-api/Kline-Candlestick-Data'};
  }
  function refreshFlow(force=false){
    if(!document.getElementById('market-flow'))return;
    const v=state.v,t=state.t,key=marketKey(),current=data.markets[key]||={};
    for(const [name,ttl] of [['book',20000],['model',10*minute]]){
      queue(name+key,ttl,async()=>{
        if(v==='binance'&&name==='model'){const live=await liveBinance(t).catch(()=>null);if(live)return live;}
        const res=await fetch('/api/venue/'+v+'/'+t+'/'+name,{signal:AbortSignal.timeout(18000)});
        if(!res.ok)throw Error('服务暂不可用');
        return res.json();
      },x=>{if(x.at>=(current[name]?.at||0))current[name]=x;},force);
    }
  }
  function refresh(force=false){
    if(document.visibilityState==='hidden')return;
    refreshFlow(force);
    if(!document.getElementById('market-signals'))return;
    queue('fear',15*minute,R.fear,x=>data.fear=x,force);
    for(const k of Object.keys(R.specs))queue('pred'+k,5*minute,()=>R.contract(k,events),x=>data.predictions[k]=x,force);
    for(const s of Object.keys(C.feedSources))queue('schedule'+s,6*60*minute,()=>R.schedule(s),x=>{data.feeds[s]=x;events=C.merge(data.feeds);});
  }
  function drawFlow(focus=false){replace('market-flow',flow);if(focus)document.querySelector('.heat-map')?.focus({preventScroll:true});}
  document.addEventListener('click',e=>{
    const b=e.target.closest('button,[data-r-cell]');if(!b)return;
    const d=b.dataset;
    if(d.rGo){
      const target=d.rGo==='events'?'event-calendar':'prediction-odds';state.kind='fed';state.when='upcoming';state.category='全部';
      if(location.hash!=='#radar')location.hash='radar';else render();
      setTimeout(()=>document.getElementById(target)?.scrollIntoView({block:'start',behavior:'smooth'}),100);return;
    }
    if(d.rWhen){state.when=d.rWhen;state.limit=6;replace('event-radar',()=>calendarPanel()+oddsPanel());return;}
    if('rMore'in d){state.limit+=8;replace('event-radar',()=>calendarPanel()+oddsPanel());return;}
    if(d.rKind){state.kind=d.rKind;replace('event-radar',()=>calendarPanel()+oddsPanel());return;}
    if(d.rVenue){state.v=d.rVenue;state.cell=null;state.levels=5;drawFlow();refreshFlow();return;}
    if(d.rCell){const [r,c]=d.rCell.split(',').map(Number);state.cell={r,c};drawFlow(true);return;}
    if('rMethod'in d){state.modelNote=!state.modelNote;drawFlow();return;}
    if('rLevels'in d){state.levels=state.levels===5?20:5;drawFlow();}
  });
  document.addEventListener('change',e=>{
    const d=e.target.dataset;
    if('rTicker'in d){state.t=e.target.value;state.cell=null;state.levels=5;drawFlow();refreshFlow();}
    if('rCategory'in d){state.category=e.target.value;state.limit=6;replace('event-radar',()=>calendarPanel()+oddsPanel());}
  });
  document.addEventListener('keydown',e=>{
    if(!e.target.classList.contains('heat-map')||!['ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].includes(e.key))return;
    const [r,c]=e.target.querySelector('.picked').dataset.rCell.split(',').map(Number);
    e.preventDefault();state.cell={r:Math.max(0,Math.min(17,r+(e.key==='ArrowUp'?1:e.key==='ArrowDown'?-1:0))),c:Math.max(0,Math.min(11,c+(e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0)))};drawFlow(true);
  });
  setInterval(()=>{if(document.visibilityState==='visible')refresh();},20000);
  document.addEventListener('visibilitychange',()=>refresh());
  const nextImpact=()=>{
    const e=events.find(x=>C.upcoming(x));if(!e)return '';
    return '<h3>下一个宏观节点</h3><p class="analysis-line"><b>'+esc(C.types[e.type][0])+'</b> · '+esc(eventTime(e))+'<br>'+esc(C.types[e.type][2])+' '+source(e.url,credit[e.type])+'</p>';
  };
  globalThis.Radar={render,refresh,tickers,nextImpact};
})();
