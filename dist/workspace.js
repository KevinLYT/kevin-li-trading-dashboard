(() => {
  'use strict';
  const {price,fmt,pct,volume,coin,esc,ico,delta,spark}=UI;
  const {study,step,setup,size,replay}=TradeMath;
  const tr=(zh,en)=>I18n.english?en:zh;
  const frames=['1H','4H','1D'];
  const strategies={range:tr('通道过滤 + RSI','Range Filter + RSI'),breakout:tr('放量突破','Volume breakout'),retest:tr('均线回踩','EMA retest')};
  const settings={strategy:'range',range:true,channel:false,volume:true,rsi:true,signals:true,ema:[21,55],low:30,high:70,length:20,multiplier:2.5};
  const cache={}, pending=new Set(), drafts={};
  let replayTime=null;
  let root, chart, ticker='BTC',frame='4H', tab='signal', assets={},snapshot,seedPromise,btc,btcAt=0,timer;
  const key=()=>ticker+'-'+frame;
  const $=selector=>root?.querySelector(selector);
  const stamp=t=>new Date(t).toISOString().slice(0,16).replace('T',' ')+' UTC';
  const number=(v,p=2)=>Number.isFinite(v)?v.toLocaleString('en-US',{maximumFractionDigits:p,minimumFractionDigits:p}):'—';
  const p=(v)=>number(v,cache[key()]?.priceDigits??2);
  const label=dir=>dir===1?tr('偏多','Bullish'):dir===-1?tr('偏空','Bearish'):tr('震荡','Mixed');
  const tone=dir=>dir===1?'up':dir===-1?'down':'muted';
  const stale=s=>Date.now()-s.at>180000 || s.bars.at(-1)[0]+step[s.frame]<=Date.now();
  const draftKey=()=>key()+'-'+settings.strategy+(settings.strategy==='range'?'-'+[settings.length,settings.multiplier,settings.low].join('-'):'');
  const labels={range:tr('通道过滤','Range Filter'),channel:tr('唐奇安','Donchian'),volume:tr('成交量','Volume'),rsi:'RSI 14',signals:tr('信号','Signals')};
  const btn=(action,name,active=false)=>`<button type="button" class="desk-btn ${active?'selected':''}" data-desk="${action}" aria-pressed="${active}">${name}</button>`;
  function tickerTape(){
    return Radar.tickers.filter(t=>assets[t]).map(t=>{
      const asset=assets[t];
      const source=cache[t+'-'+frame];
      const quote=source && !stale(source)?number(source.bars.at(-1)[4],source.priceDigits):price(asset.price);
      return `<button data-symbol="${t}" aria-pressed="${ticker===t}" class="pair-tile ${t===ticker?'selected':''}">
        ${coin(t)}<span><strong>${t}</strong> ${delta(asset.change)}<b>${quote}</b></span>${spark(snapshot.history[t]||[],snapshot.at)}
      </button>`;
    }).join('');
  }
  function layout(){
    root.innerHTML=`<div class="pair-tape" aria-label="${tr('Bitget 现货 · 24 小时','Bitget spot · 24 hours')}"></div>
      <div class="desk-main">
        <section class="graph-panel">
          <div class="desk-title"></div>
          <div class="graph-tools"></div>
          <div class="graph-config" hidden></div>
          <div class="replay-focus" hidden></div>
          <div class="desk-legend"></div>
          <div class="price-box"><div class="desk-canvas"></div><span class="osc-label"></span></div>
          <div class="graph-foot"></div>
        </section>
        <aside class="decision"></aside>
      </div>
      <div class="desk-context"><button data-view="bottom" class="bottom-link"></button><div id="market-signals" class="terminal-risk-strip"></div></div>
      <section class="desk-review"></section>`;
    root.querySelector('.pair-tape').innerHTML=tickerTape();
    Radar.render();Radar.refresh();
    renderBTC();
  }
  async function loadBTC(){
    if(Date.now()-btcAt<300000)return;
    btcAt=Date.now();
    try{
      const bars=BottomMath.validate(await (await fetch('btc-daily.json')).json());
      const end=BottomMath.lastClosed(), start=bars.at(-1)[0]+86400000;
      if(start<=end){
        try{bars.push(...await BottomMath.loadRange(start,end));}catch{}
      }
      btc=BottomMath.study(bars).at(-1);
      renderBTC();
    }catch{renderBTC();}
  }
  function renderBTC(){
    if(!$('.bottom-link'))return;
    $('.bottom-link').innerHTML=`<span>${tr('BTC 抄底指标','BTC Bottom Monitor')} <small>${btc?UI.date(btc.t):''}</small></span>
      <b>${btc?I18n.t(BottomMath.labels[btc.stage]):tr('查看日线','Open daily chart')}</b>
      <span class="stage-meter">${BottomMath.labels.map((l,i)=>`<i class="${i<=btc?.stage?'lit':''}"></i>`).join('')}</span>
      <small>${btc?'RSI '+btc.rsi.toFixed(1)+' · AHR999 '+btc.ahr.toFixed(3):'Coinbase BTC/USD'}</small>`;
  }
  function tools(){
    const groups=frames.map(f=>btn('frame-'+f,f,frame===f)).join('');
    const toggle=(id,title)=>btn('toggle-'+id,title,settings[id]);
    $('.graph-tools').innerHTML=`<div class="desk-segment">${groups}</div><div class="layer-tools">
      ${toggle('range',labels.range)}${toggle('rsi','RSI')}${toggle('volume',tr('量','Vol'))}
      ${btn('settings',ico('filter')+tr('指标','Indicators'),!$('.graph-config').hidden)}</div>
      <button data-desk="latest" class="desk-btn reset-chart" title="${tr('重置缩放','Reset zoom')}">${tr('回到最新','Latest')}</button>`;
    const choices=Object.keys(labels).map(k=>toggle(k,labels[k])).join('');
    const ema=[21,55,100,200].map(n=>btn('ema-'+n,'EMA '+n,settings.ema.includes(n))).join('');
    $('.graph-config').innerHTML=`<div>${choices}</div><div>${ema}</div>
      <div class="sensitivity"><label>${tr('通道周期','Lookback')} ${select('length',[10,20,50,100],settings.length)}</label>
      <label>${tr('宽度倍数','Multiplier')} ${select('multiplier',[1.5,2,2.5,3,4],settings.multiplier)}</label>
      <label>RSI ${select('low',[20,25,30,35],settings.low,n=>n+' / '+(100-n))}</label></div>`;
  }
  function select(id,values,current,name=v=>v){
    return `<select data-setting="${id}">${values.map(n=>`<option value="${n}" ${current===n?'selected':''}>${name(n)}</option>`).join('')}</select>`;
  }
  function read(row){
    const readout=$('.desk-legend');
    if(!readout)return;
    const entries=settings.ema.map(n=>`<span style="color:${TradeChart.lineColors[n]}">EMA${n} ${price(row.ema[n])}</span>`);
    if(settings.range) entries.push(`<span class="range-key">RF ${settings.length} ×${settings.multiplier}　<b>${price(row.ceiling)}</b>　${price(row.mid)}　<i>${price(row.floor)}</i></span>`);
    if(settings.channel) entries.push('<span>DC 20　'+p(row.upper)+'　'+p(row.lower)+'</span>');
    if(settings.volume) entries.push('Vol '+volume(row.v));
    readout.innerHTML=`<div><time>${stamp(row.t)}</time> <span class="${row.c>=row.o?'up':'down'}">O ${price(row.o)}　H ${price(row.h)}　L ${price(row.l)}　C ${price(row.c)}</span>
      <small>${row.closed?'':tr('形成中','Forming')}</small></div><div>${entries.join('')}</div>`;
    $('.osc-label').textContent=settings.rsi?'RSI 14   '+(row.rsi?.toFixed(1)??'—')+'   ·   '+settings.low+' / '+settings.high:'';
  }
  function graphHead(series,rows){
    const last=rows.at(-1);
    $('.desk-title').innerHTML=`<div class="symbol-heading">${coin(ticker)}<div><h1>${ticker}<span> / USDT</span></h1><small>Bitget · ${tr('现货','Spot')}</small></div></div>
      <div class="live-quote"><b>${p(last.c)}</b><small>${delta(assets[ticker]?.change)} 24h</small></div>
      <div class="sync-quote"><span class="${stale(series)?'old':''}">${stale(series)?tr('历史快照','Saved snapshot'):tr('报价更新','Quote updated')} · ${stamp(series.at).slice(5)}</span>
      <button data-desk="refresh" title="${tr('刷新行情','Refresh data')}" aria-label="${tr('刷新行情','Refresh data')}">${ico('refresh')}</button></div>`;
    $('.graph-foot').innerHTML=`${settings.range && settings.rsi && settings.signals?'<span class="test-key"><i>●</i> '+tr('触轨超卖','Oversold test')+'　<b>●</b> '+tr('触轨超买','Overbought test')+'</span>':''}
      <span>${settings.signals?'<i>▲</i> '+tr('点箭头复盘','Select arrow to review'):tr('标记已隐藏','Markers hidden')}</span>
      ${settings.signals && settings.strategy==='range'?'<span class="risk-mark">▼ '+tr('超买回落','Overbought reversal')+'</span>':''}
      <span>${tr('按收盘确认','Confirmed at close')}</span>
      <button data-desk="rules">${tr('查看计算口径','Methodology')}</button>`;
  }
  function inspectSignal(index){
    if(!settings.signals){settings.signals=true;render(true);}
    if(setReview(data(),index,true))$('.graph-panel').scrollIntoView({block:'start',behavior:'instant'});
  }
  function data(){
    const series=cache[key()];
    const rows=study(series,settings), last=rows.findLast(b=>b.closed);
    return {series,rows,last,trades:replay(rows,settings.strategy),plan:setup(last,settings.strategy)};
  }
  function setReview(current,index,locate=false){
    const row=current.rows[index], trade=current.trades.find(t=>t.index===index);
    const box=$('.replay-focus');
    if(!row || !settings.signals || (!trade && !(settings.strategy==='range' && row.upperSignal))){
      box.hidden=true;
      replayTime=null;
      return false;
    }
    replayTime=row.t;tab='signal';
    box.hidden=false;
    box.innerHTML='<strong>'+tr('历史复盘','Replay')+' · '+stamp(row.t+step[frame])+'</strong><span>'+
      (trade?strategies[settings.strategy]+'　'+(trade.exit?tr('退出价 ','Exit ')+p(trade.exit)+'　'+delta(trade.net):tr('无已结算收益','No settled return')):tr('超买回落','Overbought reversal'))+
      '</span><button data-desk="latest">'+tr('退出复盘','Exit replay')+' ×</button>';
    decision({...current,rows:current.rows.slice(0,index+1),last:row,plan:setup(row,settings.strategy),historical:true});
    if(locate)chart.locate(index);else chart.highlight(index);
    return true;
  }
  function render(keep=false){
    if(!root)return;
    if(!keep)replayTime=null;
    const oldRange=keep?chart?.range():null;
    chart?.destroy();chart=null;
    $('.pair-tape').innerHTML=tickerTape();
    if(!cache[key()]){
      $('.desk-title').innerHTML=`<h1>${ticker} / USDT · ${frame}</h1>`;
      $('.desk-canvas').innerHTML=`<div class="empty">${pending.has(key())?tr('载入交易数据…','Loading candles…'):tr('此周期数据暂缺','No data for this interval')} ${btn('refresh',tr('刷新','Reload'))}</div>`;
      for(const id of ['.decision','.desk-review','.desk-legend','.graph-foot','.osc-label'])$(id).innerHTML='';
      tools();return;
    }
    $('.replay-focus').hidden=true;
    const current=data();
    const {series,rows,trades}=current;
    graphHead(series,rows);tools();read(rows.at(-1));
    $('.desk-canvas').replaceChildren();
    chart=TradeChart.create($('.desk-canvas'),series,rows,trades,settings,read,inspectSignal);
    if(oldRange)chart.restore(oldRange);
    if(replayTime===null || !setReview(current,rows.findIndex(r=>r.t===replayTime)))decision(current);
    history(current);
  }
  function decision(current){
    const {last:b,plan,series,historical=false}=current;
    $('.decision').innerHTML=`<div class="decision-tabs">${btn('signal',tr('信号分析','Signals'),tab==='signal')}${btn('plan',tr('仓位计划','Trade plan'),tab==='plan')}</div><div class="decision-body"></div>`;
    if(tab==='plan'){planner(current);return;}
    chart?.levels([]);
    const range=settings.strategy==='range', pullback=settings.strategy==='retest';
    const tf=frames.map(f=>{
      const source=cache[ticker+'-'+f];
      const direction=source&&!stale(source)?study(source).findLast(r=>r.closed).direction:null;
      return `<button data-desk="frame-${f}" class="${frame===f?'focus-frame':''}"><span>${f}</span><strong class="${tone(direction)}">${direction==null?'—':label(direction)}</strong></button>`;
    }).join('');
    const active=current.rows.at(-1);
    const washed=b.lowWatch, hot=b.highWatch;
    const waiting=range && washed && !plan.confirmed;
    let headline=plan.confirmed?tr('条件已确认','Setup confirmed'):tr('等待确认','Awaiting confirmation');
    let explanation='';
    const low=settings.low,high=settings.high;
    if(range){
      if(b.upperSignal){
        headline=tr('超买回落','Overbought reversal');
        explanation=tr('上轨外的冲高已回落，RSI 降温。检查持仓风险。','Price returned from above the band as RSI cooled. Review exposure.');
      }else if(plan.confirmed){
        headline=tr('超卖修复','Oversold recovery');
        explanation=tr('收盘已回到通道内，RSI 同步回升。下一步看能否站上中轨。','The close returned inside the filter as RSI recovered. Watch the center line.');
      }else if(waiting){
        headline=tr('超卖观察','Oversold watch');
        explanation=tr('已出现下轨超卖。等待收回通道，RSI 回到 '+low+' 至 50 之间，收盘抬高。','Lower band tested. Wait for a higher close inside the channel with RSI between '+low+' and 50.');
      }else if(hot){
        headline=tr('超买观察','Overbought watch');
        explanation=tr('上轨附近动能过热。若跌回通道且 RSI 回落至 50–'+high+'，关注回撤。','Watch for a lower close back inside the channel with RSI cooling into 50–'+high+'.');
      }else{
        headline=tr('等待通道信号','No channel signal');
        explanation=tr('先等触及下轨且收盘 RSI ≤ '+low+'，再看随后 5 根内能否收回通道。','Watch for a lower-band test with closing RSI ≤ '+low+', then a recovery within five bars.');
      }
    }else if(pullback){
      explanation=tr('关注回踩 EMA21 后能否收复上一根高点 '+p(active.previousHigh)+'。','Watch for an EMA21 retest and a close above the previous high of '+p(active.previousHigh)+'.');
    }else{
      explanation=tr('收盘突破前 20 根高点 '+p(active.upper)+'，量比需达到 1.25 倍。','Look for a close above the prior 20-bar high of '+p(active.upper)+' with at least 1.25× volume.');
    }
    if(!range && plan.confirmed)explanation=tr('四项条件已通过。模拟失效位 '+p(plan.stop)+'，关注波动风险。','All four conditions passed. Simulated invalidation at '+p(plan.stop)+'.');
    if(range && b.reversal && !b.lowerSignal){headline=tr('重复信号已过滤','Repeat filtered');explanation=tr('前 5 根已有修复信号，等待新的超卖区间。','A recovery fired within five bars. Wait for a fresh oversold test.');}
    if(!historical && stale(series)){headline=tr('等待行情更新','Awaiting fresh data');explanation=tr('以下为历史快照，刷新后再判断当前信号。','Historical readings below. Refresh before evaluating a new setup.');}
    const tests=range?[
      tr('前 5 根触下轨且超卖','Lower touch + oversold in prior 5'),
      tr('收盘在通道内','Close inside channel'),low+' < RSI < 50',tr('收盘高于前收','Higher close')
    ]:[
      tr('均线多头，收于 EMA55 上方','Bullish EMAs, close above EMA55'),
      pullback?tr('回踩并收复 EMA21','Reclaim EMA21'):tr('收盘突破前 20 根高点','Break 20-bar high'),
      pullback?tr('收盘高于前高','Close above prior high'):tr('量比 ≥ 1.25','Relative volume ≥ 1.25×'),
      '50 ≤ RSI < 70'
    ];
    const checks=tests.map((title,i)=>`<li class="${plan.checks[i]?'pass':''}"><i>${plan.checks[i]?'✓':'–'}</i>${title}</li>`).join('');
    const osc=b.rsi<=low?tr('超卖','Oversold'):b.rsi>=high?tr('超买','Overbought'):tr('中性','Neutral');
    const end=b.t+step[frame];
    const inBand=active.ceiling>active.floor?Math.min(100,Math.max(0,100*(active.c-active.floor)/(active.ceiling-active.floor))):50;
    const bandStrip=range?`<div class="channel-read">
      <div><b>${tr('下轨','Lower')}</b><b>${tr('中轨','Center')}</b><b>${tr('上轨','Upper')}</b></div>
      <div class="rsi-track"><i style="left:${inBand}%"></i></div>
      <div><span class="up">${p(active.floor)}</span><span>${p(active.mid)}</span><span class="down">${p(active.ceiling)}</span></div>
    </div>`:'';
    const closeCaption=historical?tr('触发时','at signal'):tr('已收盘','closed');
    $('.decision-body').innerHTML=`
      <div class="mode-picker"><label><span class="mode-caption">${tr('信号策略','Signal strategy')}</span>${select('strategy',Object.keys(strategies),settings.strategy,n=>strategies[n])}</label></div>
      <div class="decision-state"><h2 class="${!historical && stale(series)?'old':plan.confirmed?'up':b.upperSignal&&range?'down':''}">${headline}</h2>
        <p>${explanation}</p></div>${bandStrip}
      ${historical?'<div class="replay-source">'+tr('历史读数 · 仅截至触发当根','Historical readings at signal close')+'</div>':`<div class="timeframes" title="${tr('按已收盘价、EMA21 与 EMA55 的排列判断','Closed price vs EMA21 and EMA55')}">${tf}</div>`}
      <div class="close-line"><b>${frame} ${closeCaption}</b><span>${stamp(end).slice(5)}</span></div>
      <div class="rsi-summary"><div><b>RSI 14</b><strong>${b.rsi.toFixed(1)} · ${osc}</strong></div>
        <div class="rsi-track" style="--low:${low}%;--high:${high}%"><i style="left:${b.rsi}%"></i></div>
        <div class="rsi-scale"><span>${tr('超卖','Oversold')} ≤ ${low}</span><span>${tr('超买','Overbought')} ≥ ${high}</span></div>
      </div>
      <ul class="condition-rows">${checks}</ul>
      <div class="volatility"><span>ATR 14 <b>${price(b.atr)}</b></span><span>${tr('量比','RVOL')} <b>${number(b.rvol)}×</b></span></div>
      <button class="plan-link" data-desk="${historical?'latest':'plan'}">${historical?tr('返回最新行情','Return to latest'):tr('测算仓位与风险','Calculate position size')}</button>`;
  }
  function preset({last:b,series,plan}){
    const round=v=>+v.toFixed(series.priceDigits);
    const entry=round(b.c);
    const stop=round(plan.confirmed?plan.stop:entry-1.5*b.atr);
    return {capital:10000,risk:.5,entry,stop,target:round(entry+2*(entry-stop)),fee:.1,at:b.t};
  }
  function planner(current){
    const d=drafts[draftKey()]??=preset(current);
    const input=(name,label,unit)=>`<label><span>${label} <small>${unit}</small></span><input inputmode="decimal" type="number" step="any" min="0" data-field="${name}" value="${esc(d[name])}"></label>`;
    $('.decision-body').innerHTML=`<div class="plan-heading"><b>${ticker}/USDT · ${frame}</b><button data-desk="reset">${tr('重填示例','Reset example')}</button></div>
      <p class="plan-caption">${tr('现货做多模拟 · 可编辑示例','Spot long · Editable example')} · ${stamp(d.at+step[frame]).slice(5)}</p>
      <div class="plan-grid">
        ${input('capital',tr('可用资金','Capital'),'USDT')}${input('risk',tr('单笔风险','Risk'),'%')}
        ${input('entry',tr('计划入场','Entry'),'USDT')}${input('stop',tr('止损','Stop'),'USDT')}
        ${input('target',tr('目标价','Target'),'USDT')}${input('fee',tr('单边费率','Fee/side'),'%')}
      </div>
      <div class="plan-picks">${btn('quote',tr('用最新价','Last price'))}${btn('atr',tr('1.5 ATR 止损','1.5 ATR stop'))}${btn('target',tr('2R 目标','2R target'))}</div>
      <div class="plan-output" aria-live="polite"></div>
      <p class="plan-caption">${tr('按单笔风险和可用资金取较小仓位，计入双边手续费。跳空、滑点可能扩大亏损。','Size is capped by cash and risk, including both fees. Gaps and slippage can increase losses.')}</p>`;
    calculate();
  }
  function calculate(){
    const values=Object.fromEntries([...root.querySelectorAll('[data-field]')].map(el=>[el.dataset.field,el.valueAsNumber]));
    const result=size(values,cache[key()]);
    const out=$('.plan-output');
    if(result.error){
      chart.levels([]);
      out.innerHTML='<p class="down">'+({
        levels:tr('价格需满足 0 < 止损 < 入场 < 目标。','Use 0 < stop < entry < target.'),
        input:tr('检查资金、风险比例及费率。','Check capital, risk and fees.'),
        fee:tr('目标收益不足以覆盖手续费。','Target does not cover both fees.'),
        small:tr('估算仓位低于交易对最低下单限制。','Below the minimum order size.')
      })[result.error]+'</p>';return;
    }
    const row=(title,value,cl='')=>`<div><span>${title}</span><b class="${cl}">${value}</b></div>`;
    out.innerHTML=`<small>${tr('模拟数量','Simulated quantity')}</small><strong>${fmt(result.units,cache[key()].digits)} ${ticker}</strong>
      ${row(tr('含费资金占用','Cash incl. fee'),number(result.cost)+' USDT')}
      ${row(tr('止损预计亏损','Loss at stop'),'−'+number(result.maxLoss),'down')}
      ${row(tr('目标预计盈利','Gain at target'),'+'+number(result.gain),'up')}
      ${row(tr('净盈亏比','Net reward / risk'),number(result.rr)+' : 1')}
      ${result.capped?'<small>'+tr('仓位已按可用资金封顶','Capped by available cash')+'</small>':''}`;
    chart.levels([{price:values.entry,title:tr('入场','Entry'),color:'#d2b275'},{price:values.stop,title:tr('止损','Stop'),color:'#e4777d'},
      {price:values.target,title:tr('目标','Target'),color:'#528de2'}]);
  }
  function history({trades,rows,series}){
    const closed=trades.filter(t=>Number.isFinite(t.net)), wins=closed.filter(t=>t.net>0).length;
    const mean=closed.reduce((n,t)=>n+t.net,0)/closed.length;
    const reason={stop:tr('止损','Stop'),target:tr('目标','Target'),time:tr('持有到期','Time exit'),skip:tr('跳空跳过','Gap skipped')};
    const records=trades.slice().reverse().map(item=>`<tr>
      <td><button data-locate="${item.index}">${stamp(item.signal.t+step[frame]).slice(0,16)}</button></td>
      <td>${number(item.signal.rsi,1)}</td><td>${p(item.entry)}</td><td>${p(item.stop)}</td><td>${p(item.target)}</td>
      <td>${reason[item.reason]||tr('未结束','Open')}</td><td>${delta(item.net)}</td></tr>`).join('');
    const alertRows=settings.strategy==='range'?rows.filter(b=>b.closed && b.i>=199 && b.upperSignal):[];
    const lastAlert=alertRows.at(-1);
    $('.desk-review').innerHTML=`<div class="review-head"><h2>${tr('信号复盘','Signal replay')}</h2><span>${strategies[settings.strategy]} · ${ticker} · ${frame}</span>
      <div>${tr('已结束','Closed')} <b>${closed.length}</b>　${tr('盈利','Profitable')} <b>${wins}</b>　${tr('平均净收益','Avg. net return')} ${delta(mean)}</div></div>
      <p class="desk-note">${tr('按下一根开盘模拟做多，单边费率 0.1%，持有最多 10 根。点击信号时间在图上定位。','Simulated spot longs enter at the next open with 0.1% fees per side and a ten-bar limit. Select a time to locate the signal.')}
      ${closed.length<20?tr('样本少于 20 次。','Fewer than 20 completed samples.'):''}</p>
      ${lastAlert?`<button class="last-warning" data-locate="${lastAlert.i}">${tr('最近超买回落','Last overbought reversal')} · ${stamp(lastAlert.t+step[frame])}</button>`:''}
      ${records?`<div class="desk-table"><table><thead><tr>${[tr('信号收盘时间 · UTC','Signal close · UTC'),'RSI',tr('入场','Entry'),tr('止损','Stop'),tr('目标','Target'),tr('退出','Exit'),tr('扣费后','Net')].map(h=>'<th>'+h+'</th>').join('')}</tr></thead><tbody>${records}</tbody></table></div>`:`<p class="desk-note">${tr('当前周期没有符合这套条件的历史样本。','No matching historical signals in this interval.')}</p>`}
      <details class="study-notes"><summary>${tr('信号、通道与回测口径','Signal, channel and simulation rules')}</summary>
      <p>${tr('Bitget 现货，UTC 时间。使用最近 '+rows.length+' 根 K 线，前 199 根预热。图上显示最新一根走势，信号仅用已收盘数据。趋势由收盘价、EMA21、EMA55 的排列判定。','Bitget spot in UTC. The first 199 of '+rows.length+' bars warm up the indicators. The chart includes the forming candle. Signals use closed bars only. Trend checks the order of close, EMA21 and EMA55.')}</p>
      <p>${tr('通道过滤器以收盘变化绝对值的双重 EMA（N 和 2N−1）乘宽度倍数。价格越过波动带才移动中轨，每根使用上一根已确定的上下轨。前 5 根内同一根触及下轨且 RSI 进入超卖区，随后收回通道、RSI 离开超卖且低于 50、收盘抬高，记作修复。上轨按相反条件标记风险。5 根内同向去重。','Range Filter uses double-smoothed absolute close changes (EMA N then 2N−1) times the multiplier. Its center only moves beyond that range. Bands are fixed at the prior close. A lower touch and oversold RSI on the same bar within the prior five precede a higher close back inside, with RSI above oversold and below 50. The reverse flags upper-band risk. Repeats are suppressed for five bars.')}</p>
      <p>${tr('突破参照此前 20 根最高价，量比为本根成交量除以前 10 根均量。ATR14 按 Wilder 平滑真实波幅。回踩需当根最低价触及 EMA21 并收回。阈值为本站假设。','Breakouts use the high of the previous 20 bars. RVOL divides base volume by its prior ten-bar average. ATR14 uses Wilder smoothing of true range. Retests require a touch and reclaim of EMA21. Thresholds are site-defined.')}</p>
      <p>${tr('RSI 上的蓝点和红点分别表示触下轨且超卖、触上轨且超买。黄标对应可复盘的做多条件，红标仅提示超买回落。通道止损为下轨与近 6 根最低价中的较低值再减 0.25 ATR，回踩取近 5 根最低价减 0.25 ATR，突破取前高减 1 ATR。以入场到止损的价差为 1R，目标为 2R。持仓期内忽略新入场，同根撞线先算止损，跳空低开按开盘止损，入场已失效则跳过。未结束样本不计入平均值。仓位计划的手动调整只用于测算。','Blue and red dots on RSI show lower/oversold and upper/overbought tests. Gold markers identify simulated long setups, red markers flag overheating risk. Range stops use the lower of the band and six-bar low minus 0.25 ATR. Retests use the five-bar low minus 0.25 ATR. Breakouts use the prior high minus 1 ATR. Targets use twice the entry-to-stop distance. Trades do not overlap. A same-bar tie takes the stop first. Gap-down stops fill at the open. Invalid entries are skipped. Incomplete trades are excluded. Plan edits apply to sizing only.')}</p>
      <div class="study-sources"><a href="https://www.tradingview.com/script/lut7sBgG-Range-Filter-DW/" target="_blank" rel="noopener">Range Filter [DW]</a>
      <a href="https://www.tradingview.com/support/solutions/43000502253-donchian-channels-dc/" target="_blank" rel="noopener">Donchian</a>
      <a href="https://www.tradingview.com/support/solutions/43000501823-average-true-range-atr/" target="_blank" rel="noopener">ATR</a>
      <a href="https://www.tradingview.com/support/solutions/43000635874-how-do-we-calculate-relative-volume-and-relative-volume-at-time/" target="_blank" rel="noopener">RVOL</a>
      <a href="https://www.bitget.com/docs/catalog/market/market-data" target="_blank" rel="noopener">Bitget</a></div>
      <p>${stamp(rows[199].t)} – ${stamp(series.at)}</p></details>`;
  }
  async function refresh(force=false){
    if(!root)return;
    const selected=ticker;
    const todo=frames.filter(f=>!pending.has(selected+'-'+f));
    const refreshButton=$('[data-desk="refresh"]');
    if(refreshButton)refreshButton.disabled=true;
    await Promise.allSettled(todo.map(async f=>{
      const id=selected+'-'+f;
      pending.add(id);
      try{
        const res=await fetch('/api/study/'+selected+'/'+f,{signal:AbortSignal.timeout(16000),cache:force?'reload':'default'});
        if(!res.ok)throw Error('Missing');
        const value=await res.json();
        if(value.at>=(cache[id]?.at||0))cache[id]=value;
      }finally{pending.delete(id);}
    }));
    if(!root || selected!==ticker)return;
    if(tab==='plan' && chart && root.contains(document.activeElement) && document.activeElement.matches('input')){
      const current=data(), oldRange=chart.range();
      graphHead(current.series,current.rows);
      $('.pair-tape').innerHTML=tickerTape();
      chart.destroy();read(current.rows.at(-1));
      chart=TradeChart.create($('.desk-canvas'),current.series,current.rows,current.trades,settings,read,inspectSignal);
      if(oldRange)chart.restore(oldRange);
      calculate();history(current);return;
    }
    render(true);
  }
  function changePair(symbol){
    if(!Radar.tickers.includes(symbol))return;
    ticker=symbol;
    if(root){render();refresh();}
  }
  function click(e){
    const b=e.target.closest('button');if(!b)return;
    const {desk:action,symbol,locate}=b.dataset;
    if(symbol){changePair(symbol);return;}
    if(locate!==undefined){inspectSignal(+locate);return;}
    if(!action)return;
    if(replayTime!==null && ['latest','signal','plan'].includes(action)){
      replayTime=null;$('.replay-focus').hidden=true;chart?.latest();
      if(action==='latest'){decision(data());return;}
    }
    if(action==='latest'){chart?.latest();return;}
    if(action==='refresh'){refresh(true);Radar.refresh(true);return;}
    if(action==='settings'){$('.graph-config').hidden=!$('.graph-config').hidden;tools();return;}
    if(action==='rules'){$('.study-notes').open=true;$('.study-notes').scrollIntoView({block:'start'});return;}
    if(action.startsWith('frame-')){frame=action.slice(6);render();return;}
    if(action.startsWith('toggle-')){const id=action.slice(7);settings[id]=!settings[id];render(true);return;}
    if(action.startsWith('ema-')){
      const n=Number(action.slice(4));
      settings.ema=settings.ema.includes(n)?settings.ema.filter(p=>p!==n):[...settings.ema,n].sort((a,b)=>a-b);
      render(true);return;
    }
    if(['signal','plan'].includes(action)){tab=action;decision(data());return;}
    const current=data(),d=drafts[draftKey()];
    if(!d)return;
    const rounded=n=>+n.toFixed(current.series.priceDigits);
    if(action==='reset')delete drafts[draftKey()];
    if(action==='quote')d.entry=current.rows.at(-1).c;
    if(action==='atr')d.stop=rounded(+d.entry-1.5*current.last.atr);
    if(action==='target')d.target=rounded(+d.entry+2*(d.entry-d.stop));
    planner(current);
  }
  function change(e){
    const key=e.target.dataset.setting;
    if(!key)return;
    if(replayTime!==null){replayTime=null;chart?.latest();}
    if(key==='strategy'){
      settings.strategy=e.target.value;
      settings.range=settings.strategy==='range';
      settings.channel=settings.strategy==='breakout';
      settings.rsi=true;settings.signals=true;
    }else{
      settings[key]=Number(e.target.value);
      settings.high=100-settings.low;
      if(key==='low')settings.rsi=true;
      else settings.range=true;
    }
    render(true);
  }
  function mount(content,byTicker,market){
    assets=byTicker;snapshot=market;
    if(root && root.isConnected){
      $('.pair-tape').innerHTML=tickerTape();
      if($('.live-quote small'))$('.live-quote small').innerHTML=delta(assets[ticker]?.change)+' 24h';
      return;
    }
    content.innerHTML='<div class="trading-workspace"></div>';
    root=content.firstElementChild;
    layout();
    root.onclick=click;root.onchange=change;
    root.oninput=e=>{
      if(e.target.dataset.field){drafts[draftKey()][e.target.dataset.field]=e.target.value;calculate();}
    };
    if(!assets[ticker])ticker=Radar.tickers.find(t=>assets[t])||'BTC';
    seedPromise??=fetch('desk-bars.json').then(r=>r.json()).then(map=>{
      for(const [id,item] of Object.entries(map))if(!cache[id]||item.at>cache[id].at)cache[id]=item;
    }).catch(()=>{seedPromise=null;});
    seedPromise.then(()=>{if(root)render(!!chart);});
    if(cache[key()])render();
    loadBTC();refresh();
    timer=setInterval(()=>{if(document.visibilityState==='visible'){refresh();loadBTC();}},60000);
  }
  function unmount(){
    clearInterval(timer);replayTime=null;chart?.destroy();chart=null;root=null;
  }
  globalThis.Workspace={mount,unmount,choose:changePair};
})();
