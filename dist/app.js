(()=>{
  'use strict';
  const {DAY,sector,chains,pairInfo,rank}=MarketLens;
  const {ico,esc,fmt,price,ratio,pct,sign,delta,volume,date,clock,coin,spark,plot,newsCard}=UI;
  const $=s=>document.querySelector(s), content=$('#content'), modal=$('#modal');
  const read=(k,otherwise)=>{try {return JSON.parse(localStorage.getItem(k))??otherwise;}catch{return otherwise;}};
  const save=(k,value)=>{try{localStorage.setItem(k,JSON.stringify(value));}catch{/* Storage may be disabled. */}};
  const initial=globalThis.MARKET_SNAPSHOT;
  const stored=read('ml-market-v1',null);
  let data=stored?.at>initial.at && Array.isArray(stored.rows)&&stored.history&&Array.isArray(stored.news)?stored:initial;
  let rows=[],assets={},stories=[],syncText='行情快照',refreshing=false, chartPoints=[],activeDetail=null;
  let pendingTimer=0;
  const watch=new Set(read('ml-stars',[]));
  const state={view:'overview',a:'BTC',b:'ETH',period:30,type:'focus',search:'',tag:'',chain:'',minVol:0,
    advanced:false,order:'score',descending:true,page:1,newsText:'',newsDir:'all',newsSource:'all'};
  const screens={
    bottom:['BTC 抄底工作台',''],
    liquidity:['清算与盘口','现货走势、成交量与合约清算情景'],
    overview:['交易工作台',''],
    markets:['资产筛选','Bitget 现货研究池'],
    radar:['宏观雷达','公布时间采用纽约时间，预测概率取自对应市场。'],
    compare:['比率研究','按共同交易日收盘价对齐'],
    news:['消息追踪',''],
    watch:['我的自选','标星的资产保存在当前浏览器。']
  };
  const navigationIcons={markets:'grid',overview:'chart',bottom:'chart',liquidity:'pulse',radar:'pulse',compare:'exchange',news:'news',watch:'star'};
  for(const item of document.querySelectorAll('nav [data-view]')){
    item.insertAdjacentHTML('afterbegin',ico(navigationIcons[item.dataset.view]));
  }
  function recalc() {
    stories=[...new Map([...data.news,...RESEARCH].map(n=>[n.url,n])).values()].filter(n=>Date.parse(n.date)<=data.at).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
    rows=rank(data,stories); assets=Object.fromEntries(rows.map(r=>[r.t,r]));
    if(!assets[state.a])state.a=rows[0]?.t;
    if(!assets[state.b] || state.b===state.a)state.b=rows.find(r=>r.t!==state.a)?.t;
  }
  function notify(message){
    const t=$('#toast');t.textContent=I18n.t(message);t.classList.add('show');
    clearTimeout(pendingTimer);pendingTimer=setTimeout(()=>t.classList.remove('show'),2400);
  }
  function syncStatus() {
    if(state.view==='overview')return;
    if(state.view==='bottom'){BottomLab.status();return;}
    if(state.view==='liquidity'){
      $('#status').textContent='';
      $('#refresh').textContent=I18n.t('刷新行情');
      $('#refresh').disabled=false;
      return;
    }
    const refresh=$('#refresh');refresh.innerHTML=ico('refresh')+(refreshing?'更新中':'刷新行情');refresh.disabled=refreshing;I18n.localize(refresh);
    $('#status').textContent=I18n.t(`${syncText} · ${date(data.at)} ${clock(data.at)} UTC`);
  }
  function nav(view) {
    if(!Object.hasOwn(screens,view))view='overview';
    if(view!=='overview')Workspace.unmount();
    if(state.view!==view){state.page=1;if(view==='watch')state.type='all';}
    state.view=view;document.body.dataset.view=view;
    document.querySelectorAll('nav button').forEach(b=>{const on=b.dataset.view===view;b.classList.toggle('on',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
    const [title,subtitle]=screens[view];
    $('#page-title').textContent=I18n.t(title);$('#subtitle').textContent=I18n.t(subtitle);
    document.title=I18n.t(`${title} · Kevin Li 交易辅助网站`);render();
  }
  function go(view) {
    if(location.hash==='#'+view) nav(view); else location.hash=view;
    window.scrollTo({top:0,behavior:'instant'});
  }
  const btn=(action,label,cl='btn')=>`<button class="${cl}" data-action="${action}">${label}</button>`;
  function inputOptions(values,selected) {return values.map(([v,label])=>`<option value="${esc(v)}" ${String(v)===String(selected)?'selected':''}>${esc(label)}</option>`).join('');}
  function symbolOptions(t){return inputOptions([...rows].sort((a,b)=>a.base.localeCompare(b.base)).map(r=>[r.t,`${r.base} · ${r.name}`]),t);}
  function pairForm(inDialog=false) {
    const prefix=inDialog?'m':'c';
    return `<div class="form-grid"><label>分子资产 A<select id="${prefix}-a" data-pair="a">${symbolOptions(state.a)}</select></label>
      <button class="icon-btn" data-action="swap" aria-label="互换分子分母">${ico('exchange')}</button>
      <label>分母资产 B<select id="${prefix}-b" data-pair="b">${symbolOptions(state.b)}</select></label>
      ${inDialog?btn('apply-pair','应用对比','btn primary'):btn('peer','选择同类标的')}</div>`;
  }
  function chart() {
    const a=assets[state.a],b=assets[state.b];
    if(!a||!b)return '<div class="panel empty">需要至少两项可用资产才能比较。</div>';
    const info=pairInfo(a,b,data.history,data.at), p=info.periods[state.period];
    const graph=plot(info.bars,info.anchor,state.period,info.ratio,info.sync);
    chartPoints=graph.points;
    const strength=p?`${esc(a.base)} 相对 ${esc(b.base)} ${p.change>=0?'走强':'走弱'} ${pct(Math.abs(p.change)).slice(1)}`:'基准日共同收盘数据不足';
    return `<section class="chart-card"><div class="panel-head"><div class="chart-label">${ico('chart')} 相对强弱走势</div><div class="periods" aria-label="图表周期">${[7,30,90].map(d=>`<button data-period="${d}" class="${d===state.period?'on':''}" aria-pressed="${d===state.period}">${d}D</button>`).join('')}</div></div>
      <div class="pair-line"><span class="pair-coins">${coin(a.t)}${coin(b.t)}</span><button class="pair-edit" data-action="pair" title="更换对比资产">${esc(a.base)} / ${esc(b.base)} ${ico('chevron')}</button></div>
      <div class="current"><span class="big-num">${ratio(info.ratio)}</span><span class="chart-delta ${sign(p?.change)}">${pct(p?.change)} · ${state.period}D</span></div>
      <div class="chart-area" tabindex="0" aria-label="价格比率图，左右方向键查看各日读数">${graph.html}</div>
      <div class="chart-foot"><span>${info.sync?'':`共同收盘 ${date(info.anchor)} · `}${strength}</span>${state.view==='compare'?'<span>价格 A ÷ 价格 B</span>':btn('compare','展开研究 ↗','')}</div></section>`;
  }
  function pulse() {
    const covered=rows.filter(r=>!r.stale&&Number.isFinite(r.change)), up=covered.filter(r=>r.change>0).length,
      down=covered.filter(r=>r.change<0).length,flat=covered.length-up-down;
    const positiveShare=covered.length?up/covered.length:0;
    return `<section class="panel pulse"><div class="panel-head"><div class="head-label">${ico('pulse')}<h2>市场脉搏</h2></div><span class="micro">24 HOURS</span></div>
      <div class="breadth"><b>${covered.length?Math.round(positiveShare*100)+'%':'—'}</b><span>研究池上涨占比</span></div>
      <div class="meter" aria-hidden="true">${[up,flat,down].map(n=>`<i style="flex:${n}"></i>`).join('')}</div><div class="meter-caption"><span class="up">● 上涨 ${up}</span><span>持平 ${flat}</span><span class="down">● 下跌 ${down}</span></div>
      <div class="pulse-quotes">${['BTC','ETH','SOL'].filter(t=>assets[t]).map(t=>{const r=assets[t];return `<button class="quote" data-detail="${t}"><span class="quote-name">${coin(t)}<strong>${t}</strong></span>${spark(r.bars,r.time)}<span class="quote-price">${price(r.price)}<small class="${sign(r.change)}">${pct(r.change)}</small></span></button>`;}).join('')}</div></section>`;
  }
  function filtered() {
    const q=state.search.trim().toLowerCase();
    return rows.filter(r=>(state.view!=='watch'||watch.has(r.t)) && (state.type==='all'||(state.type==='focus'?Radar.tickers.includes(r.t):(state.type==='stock')===r.stock)) &&
      (!state.tag||sector[r.t]===state.tag)&&(!state.chain||chains[r.t]===state.chain)&&(!state.minVol||r.volume>=state.minVol) &&
      (!q||[r.base,r.symbol,r.name,sector[r.t],chains[r.t]].some(s=>s?.toLowerCase().includes(q)||I18n.t(s).toLowerCase().includes(q))))
      .sort((a,b)=>{const x=a[state.order],y=b[state.order];if(x===null)return y===null?a.t.localeCompare(b.t):1;if(y===null)return -1;return (state.descending?y-x:x-y)||a.t.localeCompare(b.t);});
  }
  function table() {
    const list=filtered(), pageCount=Math.max(1,Math.ceil(list.length/8));
    state.page=Math.min(state.page,pageCount);
    const start=(state.page-1)*8, visible=list.slice(start,start+8);
    const th=(key,label)=>`<button data-sort="${key}" title="按${label}排序">${label} ${state.order===key?(state.descending?'↓':'↑'):'↕'}</button>`;
    return `<div class="table-wrap"><table aria-label="按指标筛选研究标的"><thead><tr><th><span aria-label="自选">☆</span></th><th>资产</th><th>赛道</th><th>${th('price','价格 · USDT')}</th><th>${th('change','24h 涨跌')}</th><th>7D 走势</th><th>${th('volume','24h 成交额')}</th><th>${th('score','推荐指数')}</th></tr></thead><tbody>${visible.map(r=>`<tr data-row="${r.t}"><td><button class="star ${watch.has(r.t)?'on':''}" aria-label="${watch.has(r.t)?'移出':'加入'}自选 ${r.base}" aria-pressed="${watch.has(r.t)}" data-star="${r.t}">${ico('star')}</button></td><td><button data-detail="${r.t}" class="asset">${coin(r.t)}<span><strong>${esc(r.base)}</strong><small>${esc(r.name)}</small></span></button></td><td><span class="tag">${esc(sector[r.t])}</span></td><td>${price(r.price)}</td><td>${delta(r.change)}</td><td><div class="table-spark">${spark(r.bars,r.time)}</div></td><td>${volume(r.volume)}</td><td><span class="score">${r.score??'—'}<i style="--n:${r.score??0}%"></i></span></td></tr>`).join('')}</tbody></table></div>
      ${!visible.length?`<div class="empty">${state.view==='watch'&&!watch.size?'还没有自选标的。点击研究池中资产旁的星标即可加入。':'没有符合条件的资产。'} ${btn('clear',state.view==='watch'&&!watch.size?'浏览研究池':'重置筛选')}</div>`:''}
      <div class="pager"><span>${visible.length?`显示 ${start+1}–${start+visible.length} / `:''}共 ${list.length} 项</span><div><button data-page="-1" aria-label="上一页" ${state.page===1?'disabled':''}>‹</button>${state.page} / ${pageCount}<button data-page="1" aria-label="下一页" ${state.page===pageCount?'disabled':''}>›</button></div></div>`;
  }
  function screen() {
    const labels=[['focus','重点五币'],['all','全部资产'],['crypto','加密货币'],['stock','美股代币']];
    const tags=Object.keys(Object.fromEntries(Object.values(sector).map(t=>[t,1]))),ecos=[...new Set(Object.values(chains))];
    const active=Boolean(state.tag||state.chain||state.minVol);
    return `<section class="panel screener"${state.view==='watch'?' style="margin-top:0"':''}><div class="screen-head"><h2>${ico('grid')} ${state.view==='watch'?'自选标的':'资产筛选器'} <span class="count">${state.view==='watch'?rows.filter(r=>watch.has(r.t)).length:rows.length}</span></h2>${btn('method',ico('info')+' 评分方法','small-link')}</div>
      <div class="filters"><div class="tabs">${labels.map(([v,l])=>`<button class="tab-btn ${state.type===v?'on':''}" data-type="${v}">${l}</button>`).join('')}</div><div class="filter-actions"><label class="search">${ico('search')}<input id="asset-search" type="search" placeholder="搜索资产或赛道" aria-label="搜索资产或赛道" value="${esc(state.search)}"></label>${btn('filters',ico('filter')+' 筛选'+(active?' ·':'')+'','btn '+(active||state.advanced?'active-filter':''))}</div></div>
      ${state.advanced?`<div class="advanced"><label>赛道<select data-filter="tag">${inputOptions([['','全部赛道'],...tags.map(s=>[s,s])],state.tag)}</select></label><label>生态标签<select data-filter="chain">${inputOptions([['','全部生态'],...ecos.map(s=>[s,s])],state.chain)}</select></label><label>24h 最低成交额<select data-filter="minVol">${inputOptions([[0,'不限'],[1e5,'10 万 USDT'],[1e6,'100 万 USDT'],[1e7,'1,000 万 USDT']],state.minVol)}</select></label>${btn('clear','重置')}</div>`:''}
      <div id="asset-table">${table()}</div></section>`;
  }
  function comparison() {
    if(!assets[state.a]||!assets[state.b])return chart();
    const a=assets[state.a],b=assets[state.b],info=pairInfo(a,b,data.history,data.at);
    return `<div class="compare-layout"><div class="panel compare-form">${pairForm()}</div>${chart()}<section class="panel comparison"><div class="section-title"><h2>历史比率</h2><span class="micro">${esc(a.base)} / ${esc(b.base)}</span></div>
      <div class="period-grid">${[7,30,90].map(d=>{const p=info.periods[d];return `<div class="period-stat"><small>${d} 天前 · ${p?date(p.date):'数据不足'}</small><b>${ratio(p?.ratio)}</b><small>至今变化 ${delta(p?.change)}</small></div>`;}).join('')}</div>
      <p class="note">1 ${esc(a.base)} 可折算 ${ratio(info.ratio)} ${esc(b.base)}。比率上升表示 ${esc(a.base)} 跑赢 ${esc(b.base)}，两者仍可能同时下跌。基准取目标时点之前最近的共同日线收盘。</p></section>
      <section class="panel news-section"><div class="section-title"><h2>两项资产的消息面</h2></div>${newsList(stories.filter(n=>n.tickers.includes(a.t)||n.tickers.includes(b.t)),4)}</section></div>`;
  }
  function newsList(list,limit=Infinity) {
    return list.length?`<div class="news-grid">${list.slice(0,limit).map(n=>newsCard(n,data.at)).join('')}</div>`:'<div class="empty">当前来源中没有匹配消息。</div>';
  }
  function newsPage() {
    return `<section class="panel news-section news-page" style="margin-top:0"><div class="news-toolbar"><label class="search">${ico('search')}<input id="news-search" type="search" placeholder="搜索标的、标题或来源" aria-label="搜索消息" value="${esc(state.newsText)}"></label><select aria-label="消息方向" data-news="newsDir">${inputOptions([['all','全部方向'],['1','偏利好'],['-1','偏利空'],['0','双向观察']],state.newsDir)}</select><select aria-label="来源类型" data-news="newsSource">${inputOptions([['all','全部来源'],['exchange','交易所公告'],['research','研究摘录']],state.newsSource)}</select></div><p class="note news-stamp">交易所公告更新于 ${date(data.newsAt)} ${clock(data.newsAt)} UTC。项目与财报摘录按发布日期归档，超过 14 天的消息退出评分。</p><div id="news-list">${filteredNews()}</div></section>`;
  }
  function filteredNews() {
    const q=state.newsText.trim().toLowerCase();
    return newsList(stories.filter(n=>(state.newsDir==='all'||String(n.direction)===state.newsDir) &&
      (state.newsSource==='all'||(state.newsSource==='exchange')===(n.source==='Bitget 公告'))&&
      [n.title,n.titleEn||'',n.source,...n.tickers].some(s=>s.toLowerCase().includes(q)||I18n.t(s).toLowerCase().includes(q))));
  }
  function render() {
    if(state.view==='bottom'){
      if(!document.getElementById('btc-bottom'))content.innerHTML='<div id="market-signals" class="terminal-risk-strip"></div><div id="btc-bottom"></div>';
      BottomLab.mount();Radar.render();Radar.refresh();syncStatus();return;
    }
    if(state.view==='overview'){
      Workspace.mount(content,assets,data);
      return;
    }
    if(state.view==='markets')content.innerHTML=`<div class="overview-grid">${chart()}${pulse()}</div>${screen()}<section class="panel news-section"><div class="section-title"><div class="head-label">${ico('news')}<h2>消息追踪</h2></div>${btn('news','全部消息 ↗','small-link')}</div>${newsList(stories,3)}</section>`;
    else if(state.view==='liquidity')content.innerHTML='<div id="market-signals"></div><div id="market-flow"></div>';
    else if(state.view==='compare')content.innerHTML=comparison();
    else if(state.view==='watch')content.innerHTML=screen();
    else if(state.view==='radar')content.innerHTML='<div id="market-signals"></div><div id="event-radar"></div>';
    else content.innerHTML='<div id="market-signals"></div><div id="event-radar"></div><h2 class="news-separator">标的消息与公告</h2>'+newsPage();
    if(state.view==='markets')content.insertAdjacentHTML('afterbegin','<div id="market-signals"></div>');
    I18n.localize(content);Radar.render();Radar.refresh();syncStatus();bindChart();
  }
  function bindChart() {
    const area=$('.chart-area'),tip=area?.querySelector('.chart-tip'),cross=area?.querySelector('#cross');
    if(!tip||!chartPoints.length)return;
    let index=chartPoints.length-1;
    function show(p){
      cross.setAttribute('x1',p.x);cross.setAttribute('x2',p.x);cross.setAttribute('opacity','.7');
      tip.hidden=false;tip.textContent=`${date(p.ts)} · ${ratio(p.v)}`;
      tip.style.left=Math.min(Math.max(0,p.x/640*area.clientWidth-55),Math.max(0,area.clientWidth-tip.offsetWidth))+'px';tip.style.top='0px';
    }
    function hide(){cross.setAttribute('opacity','0');tip.hidden=true;}
    area.onpointermove=e=>{const x=(e.clientX-area.getBoundingClientRect().left)/area.clientWidth*640;index=chartPoints.reduce((best,p,i)=>Math.abs(p.x-x)<Math.abs(chartPoints[best].x-x)?i:best,0);show(chartPoints[index]);};
    area.onpointerleave=hide;area.onblur=hide;area.onfocus=()=>show(chartPoints[index]);
    area.onkeydown=e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();index=Math.max(0,Math.min(chartPoints.length-1,index+(e.key==='ArrowRight'?1:-1)));show(chartPoints[index]);};
  }
  function openDialog(title,html) {
    $('#dialog-title').textContent=I18n.t(title);I18n.setHTML($('#dialog-body'),html);
    if(!modal.open)modal.showModal();
  }
  function detail(t){
    const r=assets[t];if(!r)return;
    activeDetail=t;
    const metrics=[['24h 涨跌',delta(r.change)],['7 日涨跌',delta(r.week)],['30 日涨跌',delta(r.month)],['24h 平台成交额',volume(r.volume)],['买卖价差',r.spread===null?'—':fmt(r.spread*100,3)+'%'],['30 日最大回撤',pct(r.drawdown)]];
    const pos=[],neg=[];
    if(Number.isFinite(r.relative))(r.relative>=0?pos:neg).push(`30 日收益比${r.stock?'美股代币':'加密资产'}研究池中位数${r.relative>=0?'高':'低'} ${fmt(Math.abs(r.relative)*100)} 个百分点。`);
    if(Number.isFinite(r.week))(r.week>=0?pos:neg).push(`最近 7 日价格${r.week>=0?'上涨':'下跌'} ${fmt(Math.abs(r.week)*100)}%。`);
    for(const n of r.recent.slice(0,2))(n.direction>0?pos:neg).push((I18n.english?(n.titleEn||n.title):n.title)+'。');
    if(r.spread!==null&&r.spread>.002)neg.push(`当前盘口价差为 ${fmt(r.spread*100,3)}%，进出成本较高。`);
    if(r.drawdown!==null&&r.drawdown>.15)neg.push(`近 30 日日线峰谷回撤达到 ${fmt(r.drawdown*100)}%。`);
    openDialog('标的研究',`<div class="detail-head"><div class="asset">${coin(t)}<span><strong>${esc(r.base)}</strong><small>${esc(r.name)} · ${r.stock?'美股代币':'加密现货'}</small></span></div><div class="detail-price">${price(r.price)} <small class="muted" style="font-size:10px">USDT</small></div></div><p class="note">${esc(sector[t])}${chains[t]?' · '+esc(chains[t])+' 生态':''} · 行情时间 ${date(r.time)} ${clock(r.time)} UTC</p>
      <div class="detail-nums">${metrics.map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join('')}</div>
      <h3>推荐指数　${r.score??'—'} <small class="muted">/ 100</small></h3>${r.parts?r.parts.map(([k,v,max])=>`<div class="factor"><span>${k}</span><span><i style="width:${v/max*100}%"></i></span><b>${fmt(v,1)} / ${max}</b></div>`).join(''):'<p class="note">报价、历史或流动性数据不足，综合评分暂缺。</p>'}
      <h3>利好线索</h3><p class="analysis-line">${esc(pos.join(' ')||'当前指标和近期已收录消息中，暂无明确利好。')}</p><h3>利空与风险</h3><p class="analysis-line">${esc(neg.join(' ')||'当前指标和近期已收录消息中，暂无明确利空。')}</p>
      <div class="detail-actions">${Radar.tickers.includes(t)?`<button class="btn primary" data-open-desk="${t}">打开交易工作台</button>`:''}<button class="btn primary" data-research="${t}">${ico('exchange')} 与同类对比</button><button class="btn" data-star="${t}">${ico('star')} ${watch.has(t)?'移出自选':'加入自选'}</button><a class="btn" target="_blank" rel="noopener noreferrer" href="https://www.bitget.com/spot/${encodeURIComponent(r.symbol)}">Bitget 交易页 ↗</a></div>
      ${Radar.nextImpact()}<h3>关联消息 · ${r.news.length}</h3><div class="detail-news">${r.news.slice(0,5).map(n=>newsCard(n,data.at)).join('')||'<p class="note">当前来源中没有匹配记录，消息项取中性基准 5 分。</p>'}</div>`);
  }
  function method() {
    activeDetail=null;
    openDialog('数据口径与评分方法',`<div class="method"><p><strong>推荐指数用于安排研究优先级。</strong> 权重是首版研究假设，尚未用样本外收益回测。分数无法换算为上涨概率。</p>
      <h3>研究池与可交易性</h3><p>从 ${MarketLens.symbols.length} 个预选标的中，仅展示 Bitget 目录为 online、以 USDT 报价且有有效行情的现货对。美股区使用美国公司对应的现货代币，权限以你的账户和所在地为准。赛道与生态是人工研究标签，一个项目可能部署在多条链。</p>
      <h3>五项评分</h3><p>以下收益率、回撤和价差均用小数计算。各单项限定在 0 与其满分之间，合计后四舍五入。</p>
      <p><strong>相对强度 · 30 分</strong>　15 + 75 ×（30 日收益率 − 同资产类型研究池的收益率中位数）。加密现货与美股代币分别取基准。</p>
      <p><strong>价格动量 · 25 分</strong>　12.5 + 50 × 7 日收益率 + 25 × 30 日收益率。</p>
      <p><strong>交易流动性 · 20 分</strong>　成交额与价差各占 10 分。成交额项为 2.5 ×（log10(24h 平台成交额) − 3），价差项为 10 − 2000 × 买卖价差率。美股代币使用平台内成交额。</p>
      <p><strong>回撤控制 · 15 分</strong>　15 − 50 × 最近 30 日最大回撤，以已收盘日线和最新报价测量峰谷跌幅。</p>
      <p><strong>消息影响 · 10 分</strong>　从中性 5 分起算。每条定向消息初始影响 ±2.5 分，随消息龄线性衰减，14 天归零。双向消息记 0。交易所公告按标题、业务类型与标的匹配，公司与项目材料人工摘录，已有报道可在消息追踪查看。</p>
      <h3>时间与缺失值</h3><p>7、30、90 天均为自然日。历史比率取目标时点之前最近的共同收盘，币币最多回看 24 小时，涉及美股代币最多回看 72 小时。最新两笔报价相差超过 15 分钟时，比率改用最近共同收盘。原始行情、日线或价差不足时，相关指标留空。</p>
      <p>页面打开时同步，保持打开且可见时每五分钟更新。断线会保留带有时间的快照。项目摘录由人工维护，公告源每次读取四类各最近十条。持仓集中度、解锁和链上交易深度未计入首版评分。</p>
      <p><a class="source-link" href="https://www.bitget.com/docs/catalog/market/market-data" target="_blank" rel="noopener noreferrer">Bitget 行情接口文档 ↗</a>　<a class="source-link" href="https://www.bitget.com/support/articles/12560603887611" target="_blank" rel="noopener noreferrer">美股代币产品说明 ↗</a></p></div>`);
  }
  function peer(t){
    const a=assets[t];if(!a)return null;
    const candidates=rows.filter(r=>r.t!==t&&r.stock===a.stock).sort((l,r)=>(r.volume??0)-(l.volume??0));
    return (candidates.find(r=>sector[r.t]===sector[t]&&chains[t]&&chains[r.t]===chains[t])||candidates.find(r=>sector[r.t]===sector[t])||candidates.find(r=>chains[t]===chains[r.t])||candidates[0])?.t;
  }
  function clearFilters(){Object.assign(state,{tag:'',chain:'',minVol:0,type:'all',search:'',page:1});}
  document.addEventListener('click',e=>{
    const b=e.target.closest('button,a'), ds=b?.dataset||{};
    if(ds.openDesk){Workspace.choose(ds.openDesk);modal.close();go('overview');return;}
    if(ds.view){go(ds.view);return;}
    if(ds.detail){detail(ds.detail);return;}
    if(ds.star){const t=ds.star;if(watch.has(t))watch.delete(t);else watch.add(t);save('ml-stars',[...watch]);render();if(modal.open&&activeDetail)detail(activeDetail);notify(watch.has(t)?'已加入自选':'已移出自选');return;}
    if(ds.research){const p=peer(ds.research);if(!p){notify('暂无可用同类标的');return;}state.a=ds.research;state.b=p;modal.close();go('compare');return;}
    if(ds.period){state.period=+ds.period;render();return;}
    if(ds.type){state.type=ds.type;state.page=1;render();return;}
    if(ds.page){state.page+=+ds.page;render();return;}
    if(ds.sort){state.descending=ds.sort===state.order?!state.descending:true;state.order=ds.sort;state.page=1;render();return;}
    const action=ds.action;
    if(action==='compare'||action==='news'){go(action);return;}
    if(action==='method'){method();return;}
    if(action==='pair'){activeDetail=null;openDialog('选择对比资产',pairForm(true)+'<p class="note">比率 = 分子资产价格 ÷ 分母资产价格。</p><div class="form-error" id="pair-error"></div>');return;}
    if(action==='apply-pair'){const a=$('#m-a').value,b=$('#m-b').value;if(a===b){$('#pair-error').textContent=I18n.t('请选择两项不同资产。');return;}state.a=a;state.b=b;modal.close();render();return;}
    if(action==='swap'){
      if(modal.open){const a=$('#m-a'),b=$('#m-b'),t=a.value;a.value=b.value;b.value=t;}
      else {[state.a,state.b]=[state.b,state.a];render();}return;
    }
    if(action==='peer'){const p=peer(state.a);if(p){state.b=p;render();notify(`已选择 ${assets[p].base} 作为参照`);}return;}
    if(action==='filters'){state.advanced=!state.advanced;render();return;}
    if(action==='clear'){clearFilters();if(state.view==='watch'&&!watch.size)go('markets');else render();return;}
    if(!b){const tr=e.target.closest('[data-row]');if(tr)detail(tr.dataset.row);}
  });
  document.addEventListener('change',e=>{
    const el=e.target,d=el.dataset;
    if(d.filter){state[d.filter]=d.filter==='minVol'?+el.value:el.value;state.page=1;render();}
    if(d.news){state[d.news]=el.value;I18n.setHTML($('#news-list'),filteredNews());}
    if(d.pair&&!modal.open){const other=d.pair==='a'?'b':'a';if(state[other]===el.value)state[other]=state[d.pair];state[d.pair]=el.value;render();}
  });
  document.addEventListener('input',e=>{
    if(e.target.id==='asset-search'){state.search=e.target.value;state.page=1;I18n.setHTML($('#asset-table'),table());}
    if(e.target.id==='news-search'){state.newsText=e.target.value;I18n.setHTML($('#news-list'),filteredNews());}
  });
  $('#close-modal').onclick=()=>modal.close();
  modal.addEventListener('close',()=>{activeDetail=null;});
  modal.addEventListener('click',e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close();}});
  async function refresh() {
    if(refreshing)return;
    refreshing=true;syncStatus();
    try{
      const [quotes,news]=await Promise.allSettled([MarketLens.market(),MarketLens.announcements()]);
      if(quotes.status!=='fulfilled')throw Error('quotes');
      const next=quotes.value, newHistory={...data.history}, checked={...data.checked};
      const daySlot=ms=>Math.floor((ms+8*3600000)/DAY);
      const needed=next.rows.filter(r=>!newHistory[r.t]?.length || daySlot(checked[r.t]||data.historyAt||initial.at)!==daySlot(next.at));
      let failures=0;
      for(let i=0;i<needed.length;i+=2){
        await Promise.all(needed.slice(i,i+2).map(async r=>{
          try{newHistory[r.t]=await MarketLens.history(r.symbol);checked[r.t]=next.at;}
          catch{failures++;newHistory[r.t]=[];}
        }));
        if(i+2<needed.length)await new Promise(resolve=>setTimeout(resolve,600));
      }
      const retained=data.news.filter(n=>next.at-Date.parse(n.date)<=30*DAY);
      const updatedNews=news.status==='fulfilled'?[...new Map([...retained,...news.value].map(n=>[n.url,n])).values()]:data.news;
      data={...next,history:newHistory,checked,historyAt:data.historyAt||initial.at,
        news:updatedNews,newsAt:news.status==='fulfilled'?next.at:data.newsAt};
      syncText=failures?'部分日线缺失':news.status!=='fulfilled'?'行情已更新，公告缓存':'已同步';
      save('ml-market-v1',data);recalc();
      const focused=document.activeElement,focusId=focused?.id,caret=focused?.selectionStart;
      render();if(activeDetail&&modal.open){if(assets[activeDetail])detail(activeDetail);else modal.close();}
      if(focusId&&['asset-search','news-search'].includes(focusId)){const input=document.getElementById(focusId);input?.focus();if(input&&caret!=null)input.setSelectionRange(caret,caret);}
    }catch{syncText='接口未连通，显示快照';}
    finally{refreshing=false;syncStatus();}
  }
  $('#refresh').onclick=()=>{if(state.view==='bottom'){BottomLab.refresh(true);Radar.refresh(true);return;}Radar.refresh(true);if(state.view!=='liquidity')refresh();};
  window.addEventListener('hashchange',()=>nav(location.hash.slice(1)));
  recalc();nav(location.hash.slice(1));
  setTimeout(refresh,500);
  setInterval(()=>{if(document.visibilityState==='visible')refresh();},5*60000);
})();
