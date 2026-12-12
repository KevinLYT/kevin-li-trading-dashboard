(()=>{
  'use strict';
  const {periods,labels,date,lastClosed,validate,loadRange,study,episodes,hindsight,outcome,crossings}=BottomMath;
  const price=n=>n==null?'—':n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  const pct=x=>x==null?'未走满':(x>0?'+':'')+(100*x).toFixed(1)+'%';
  const colors={21:'#78a9dd',55:'#d6ac69',100:'#ad8bca',200:'#a3afb9'};
  const state={asof:null,window:120,view:'signals',threshold:4,fail:false,horizon:21,page:0,hidden:new Set(),inspect:null,method:false,evidence:false,filter:false,rsi:true,ahr:false,replay:false,marker:null,chartEnd:null,kind:0};
  let rows=[],allBars=[],busy=false,lastAttempt=0,message='',snapshotEnd=null;
  const el=()=>document.getElementById('btc-bottom');
  const idx=()=>state.asof==null?rows.length-1:state.asof;
  const byDate=v=>rows.findIndex(r=>date(r.t)===v);
  const source='https://docs.cdp.coinbase.com/api-reference/exchange-api/rest-api/products/get-product-candles';
  function analyzeDaily(bars){
    const daily=study(bars);
    // Independent overlay. Never include the channel in the eight daily stage checks.
    const bands=TradeMath.study({bars,at:bars.at(-1)[0]+86400000,frame:'1D'});
    daily.forEach((r,i)=>{
      const {floor,ceiling,mid,lowerTouch,upperTouch}=bands[i];
      r.band={floor,ceiling,mid,lowerTouch,upperTouch};
    });
    return daily;
  }
  const lang=(zh,en)=>I18n.english?en:zh;
  async function refresh(force=false){
    if(!el()||busy||(!force&&rows.length&&Date.now()-lastAttempt<300000))return;
    busy=true;lastAttempt=Date.now();status();
    try{
      if(!allBars.length){
        const res=await fetch('btc-daily.json',{cache:'no-cache'});if(!res.ok)throw Error('基础日线读取失败');
        allBars=validate(await res.json());snapshotEnd=allBars.at(-1)[0];
        try{
          const extra=JSON.parse(localStorage.getItem('ml-btc-usd-1d')||'[]').filter(b=>b[0]>snapshotEnd&&b[0]<=lastClosed());
          if(extra.length)allBars=validate([...allBars,...extra]);
        }catch{}
        rows=analyzeDaily(allBars);render();
      }
      const end=lastClosed(),last=allBars.at(-1)[0];
      if(last<end||force){
        const start=Math.min(last,end),tail=await loadRange(start,end);
        const merged=validate([...allBars.filter(b=>b[0]<start),...tail]);
        allBars=merged;rows=analyzeDaily(merged);
        try{localStorage.setItem('ml-btc-usd-1d',JSON.stringify(merged.filter(b=>b[0]>snapshotEnd)));}catch{}
      }
      message='';
    }catch{message=allBars.length?'更新未完成，显示已核验日线。':'暂时无法载入 BTC/USD 日线。';}
    finally{busy=false;render();}
  }
  const btn=(key,text,on=false)=>`<button type="button" data-b-action="${key}" class="tab-btn ${on?'on':''}" aria-pressed="${on}">${text}</button>`;
  function verdict(r){
    const gaps=[];
    if(r.stage===0)gaps.push('回撤达到 15%（当前 '+(100*r.drawdown).toFixed(1)+'%）');
    if(r.stage===1||r.stage===2){
      const p=r.stage===1?21:55;
      if(p===21&&r.lowAge<5)gaps.push((Math.round(r.trough)).toLocaleString('en-US')+' 美元低点再守住 '+(5-r.lowAge)+' 天');
      if(r.streak[p]<3)gaps.push((r.streak[p]?'再连续 ':'连续 ')+(3-r.streak[p])+' 天收在 EMA'+p+' 上方');
      if(!(p===21?r.rising21:r.rising55))gaps.push('EMA'+p+' 高于 5 天前');
    }
    if(r.stage===3){
      for(const [p,n] of [[100,10],[200,20]]){
        if(r.c<=r.ema[p])gaps.push('收盘站上 EMA'+p);
        if(r.ema[p]<rows[r.i-n].ema[p])gaps.push('EMA'+p+' 回到 '+n+' 天前水平');
      }
      if(r.floor>=.45)gaps.push('近 42 日出现 AHR999 低于 0.45');
      if(r.ahr>=1.2)gaps.push('AHR999 回落到 1.20 以下');
      if(r.stretch>.12)gaps.push('与 EMA55 的上方偏离缩至 12% 以内');
      if(!r.rsiConfirmed)gaps.push('RSI14 连续 3 日保持在 50–65（当前连续 '+r.rsiDays+' 日）');
    }
    const next=r.stage===4?'八项条件已全部满足，已到本指标最高阶段。':'要进入「'+labels[r.stage+1]+'」，还需'+gaps.join('、')+'。';
    return `<p class="bt-verdict"><span class="bt-stage-dot"></span><span>${state.asof==null?'当前':'回放当日'}处于<strong>「${labels[r.stage]}」</strong>，${next}</span></p>`;
  }
  function checks(r){
    const notes=[
      ['先有一段下跌',`前高至近 42 日低点回撤 ${(r.drawdown*100).toFixed(1)}%，门槛 15%。`],
      ['低点保持，EMA21 回升',`参考低点 ${price(r.trough)} 美元（${date(r.troughDate)}），已过 ${r.lowAge} 天。需保持 5 天、连续 3 日收于 EMA21 上方，且 EMA21 高于 5 日前。`],
      ['EMA55 持续修复','连续 3 日收于 EMA55 上方，且均线高于 5 日前。'],
      ['EMA100 止跌','收于 EMA100 上方，且均线不低于 10 日前。'],
      ['EMA200 止跌','收于 EMA200 上方，且均线不低于 20 日前。'],
      ['近期出现低估值',`近 42 日 AHR999 最低 ${r.floor.toFixed(3)}，需低于 0.45，且当日读数低于 1.20。`],
      ['限制追涨幅度',`当日收盘相对 EMA55 为 ${pct(r.stretch)}，上限 +12%。`],
      ['RSI 动能确认',`RSI14 为 ${r.rsi.toFixed(1)}。需连续 3 日保持在 50–65，当前连续 ${r.rsiDays} 日。低于 30 只代表超卖，不构成买入信号。`]
    ];
    return `<section class="panel bt-card" id="bt-evidence"><div class="bt-head"><h2>当天的证据</h2><span class="micro">截至 ${date(r.t)}</span></div><ol class="bt-checks">${notes.map(([name,note],i)=>`<li><span class="bt-check ${r.checks[i]?'pass':''}" aria-label="${r.checks[i]?'已满足':'未满足'}">${r.checks[i]?'✓':'—'}</span><div><b>${name}</b><p>${note}</p></div></li>`).join('')}</ol></section>`;
  }
  let geometry=null;
  const chartEnd=()=>Math.min(state.chartEnd??idx(),idx());
  const chartStart=()=>Math.max(0,chartEnd()-state.window+1);
  const signalName=n=>n===2?'开始企稳':'严格条件齐备';
  const key=s=>s.i+'-'+s.level;
  function visibleSignals(){
    const all=crossings(rows,idx());
    return state.kind?all.filter(s=>s.level===state.kind):all;
  }
  function plot(signals,selected){
    const end=chartEnd(),start=chartStart(),series=rows.slice(start,end+1);
    const width=Math.max(220,Math.round(el().querySelector('.bt-graphic').getBoundingClientRect().width)),right=width<540?49:66,left=7,W=width-right-left;
    const top=17,base=width<500?245:Math.round(Math.max(210,Math.min(360,window.innerHeight*.45-82))),rTop=base+35,rBase=base+129,aTop=(state.rsi?rBase:base)+39,aBase=(state.rsi?rBase:base)+108,n=series.length,dx=W/n,body=Math.max(.75,dx*.65);
    const vals=series.flatMap(r=>[r.h,r.l,...periods.filter(k=>!state.hidden.has(k)).map(k=>r.ema[k]).filter(Number.isFinite)]);
    if(state.filter)vals.push(...series.flatMap(r=>[r.band.floor,r.band.ceiling]).filter(v=>v>0));
    const min=Math.min(...vals),max=Math.max(...vals),pad=Math.log(max/min)*.10||.015;
    const low=min*Math.exp(-pad),high=max*Math.exp(pad);
    const y=p=>base-Math.log(p/low)/Math.log(high/low)*(base-top);
    const indicators=series.map(r=>r.ahr).filter(Number.isFinite),aLow=Math.min(.45,...indicators)*.88,aHigh=Math.max(1.2,...indicators)*1.12;
    const ay=p=>aBase-Math.log(p/aLow)/Math.log(aHigh/aLow)*(aBase-aTop);
    const x=i=>left+(i+.5)*dx;
    function path(fn,mapY){
      let prev=false;
      return series.map((r,i)=>{const value=fn(r);if(!Number.isFinite(value)){prev=false;return '';}const op=prev?'L':'M';prev=true;return op+x(i).toFixed(2)+' '+mapY(value).toFixed(2);}).join('');
    }
    let svg='';
    if(selected){
      const xp=x(selected.i-start),to=x(Math.min(end,selected.i+30)-start);
      svg+=`<rect x="${xp}" y="${top}" width="${to-xp}" height="${base-top}" fill="#7488a2" opacity=".075"/><path d="M${xp} ${top}V${base}" stroke="#728298" stroke-dasharray="2 4" opacity=".6"/>`;
    }
    for(let i=0;i<5;i++){const val=low*(high/low)**(i/4),v=y(val);svg+=`<path d="M${left} ${v}h${W}" stroke="#303947" stroke-dasharray="2 5"/><text x="${width-right+6}" y="${v+3}">${Math.round(val).toLocaleString('en-US')}</text>`;}
    series.forEach((r,i)=>{const xi=x(i),color=r.c>=r.o?'#86b4ec':'#df8779';svg+=`<path d="M${xi} ${y(r.h)}V${y(r.l)}" stroke="${color}"/><rect x="${xi-body/2}" width="${body}" y="${Math.min(y(r.c),y(r.o))}" height="${Math.max(1,Math.abs(y(r.o)-y(r.c)))}" fill="${color}"/>`;});
    for(const k of periods)if(!state.hidden.has(k))svg+=`<path d="${path(r=>r.ema[k],y)}" fill="none" stroke="${colors[k]}" stroke-width="1.3" opacity=".87"/>`;
    if(state.filter){
      for(const [side,color] of [['floor','#65aeff'],['ceiling','#f08787'],['mid','#a2b9f3']]){
        svg+=`<path d="${path(r=>r.band[side]>0?r.band[side]:null,y)}" fill="none" stroke="${color}" stroke-width="1.45" stroke-dasharray="${side==='mid'?'none':'5 4'}"/>`;
      }
    }
    for(const s of signals){
      const strict=s.level===4,row=rows[s.i],xi=x(s.i-start),anchor=y(strict?row.h:row.l),my=anchor+(strict?-13:13);
      const shape=strict?'M0 -6L6 0 0 6 -6 0Z':'M0 -5.5L6 4.8H-6Z';
      svg+=`<g class="bt-marker" data-b-signal="${key(s)}" role="button" tabindex="0" aria-label="${date(row.t)} ${signalName(s.level)}" transform="translate(${xi} ${my})"><title>${date(row.t)} · ${signalName(s.level)}</title><path d="M0 0V${anchor-my}" stroke="${strict?'#af7324':'#68659e'}" opacity=".7"/><circle r="9" fill="transparent"/><path class="marker-shape" d="${shape}" fill="${strict?'#af7324':'#68659e'}" stroke="${selected&&key(selected)===key(s)?'#ffffff':'#f3f3ee'}" stroke-width="1.5"/></g>`;
    }
    const occupied=[];
    for(const s of [selected,...signals.filter(s=>s!==selected)].filter(Boolean)){
      const strict=s.level===4,row=rows[s.i],xi=x(s.i-start),anchor=y(strict?row.h:row.l);
      const w=I18n.english?105:strict?83:79,h=16,lx=Math.max(left,Math.min(xi-w/2,width-right-w));
      const ly=strict?Math.max(0,anchor-38):Math.min(base-1,anchor+20);
      if(occupied.some(b=>lx<b.x+b.w+3&&lx+w+3>b.x&&ly<b.y+h+4&&ly+h+4>b.y))continue;
      occupied.push({x:lx,y:ly,w});
      const label=date(row.t).slice(5)+' '+I18n.t(strict?'严格齐备':'企稳');
      svg+=`<g class="bt-annotation" data-b-signal="${key(s)}" aria-hidden="true"><rect x="${lx}" y="${ly}" width="${w}" height="${h}" rx="3" fill="#1b2432" opacity=".94"/><text x="${lx+w/2}" y="${ly+12}" text-anchor="middle" style="fill:${strict?'#e3bd79':'#b3a2e6'}">${label}</text></g>`;
    }
    if(state.rsi){
      const ry=p=>rBase-p/100*(rBase-rTop);
      svg+=`<path d="M${left} ${rTop-22}h${W}" stroke="#303947"/><text x="${left}" y="${rTop-8}">RSI 14 · ${series.at(-1).rsi?.toFixed(1)??'—'}</text><rect x="${left}" y="${ry(70)}" width="${W}" height="${ry(30)-ry(70)}" fill="#a78aca" opacity=".07"/>`;
      for(const v of [30,50,70])svg+=`<path d="M${left} ${ry(v)}h${W}" stroke="${v===50?'#3c4454':v===70?'#9e525a':'#457bb8'}" stroke-dasharray="4 5"/><text x="${width-right+6}" y="${ry(v)+4}">${v}</text>`;
      svg+=`<path class="bt-rsi-line" d="${path(r=>r.rsi,ry)}" fill="none" stroke="#b29bde" stroke-width="1.7"/>`;
      if(state.filter)series.forEach((r,i)=>{
        const lower=r.band.lowerTouch && r.rsi<=30,upper=r.band.upperTouch && r.rsi>=70;
        if(lower||upper)svg+=`<circle cx="${x(i)}" cy="${ry(r.rsi)}" r="3.4" fill="${lower?'#66b4ff':'#ff8589'}" stroke="#11151c"><title>${date(r.t)} · RSI ${r.rsi.toFixed(1)}</title></circle>`;
      });
    }
    if(state.ahr){
      svg+=`<text x="${left+1}" y="${aTop-10}">AHR999</text><rect x="${left}" y="${ay(.45)}" width="${W}" height="${aBase-ay(.45)}" fill="#29283d"/>`;
      for(const p of [.45,1.2])svg+=`<path d="M${left} ${ay(p)}h${W}" stroke="#85869a" stroke-dasharray="4 4"/><text x="${width-right+6}" y="${ay(p)+4}">${p.toFixed(2)}</text>`;
      svg+=`<path d="${path(r=>r.ahr,ay)}" fill="none" stroke="#756388" stroke-width="1.6"/>`;
    }
    const axisY=state.ahr?aBase+19:state.rsi?rBase+20:base+20;
    for(let i=0;i<4;i++){const j=Math.round((n-1)*i/3);svg+=`<text x="${x(j)}" y="${axisY}" text-anchor="${i===0?'start':i===3?'end':'middle'}">${date(series[j].t).slice(2)}</text>`;}
    geometry={start,n,left,W,width,x};
    return `<svg class="bt-plot" viewBox="0 0 ${width} ${axisY+8}" tabindex="0" role="group" aria-label="BTC 美元日线与历史信号，左右键逐日查看，回车选择标记。">${svg}<line id="bt-cross" y1="${top}" y2="${state.ahr?aBase:state.rsi?rBase:base}" stroke="#626879" stroke-dasharray="3 3" pointer-events="none" visibility="hidden"/></svg>`;
  }
  function readout(r){
    const bands=state.filter?`<span class="bt-bands"><span class="up">${lang('下轨','Lower')} ${price(r.band.floor)}</span>　${lang('中轨','Center')} ${price(r.band.mid)}　<span class="down">${lang('上轨','Upper')} ${price(r.band.ceiling)}</span></span>`:'';
    return `<span><b>${date(r.t)}</b> UTC</span><span>开 ${price(r.o)}</span><span>高 ${price(r.h)}</span><span>低 ${price(r.l)}</span><span>收 ${price(r.c)}</span><span>AHR ${r.ahr?.toFixed(3)??'预热'}</span><span>RSI14 ${r.rsi?.toFixed(1)??'预热'}</span>${bands}`;
  }
  function signalPath(i){
    const last=Math.min(i+90,idx());
    if(last===i)return '<p class="path-empty">触发日之后还没有已收盘日线。</p>';
    const values=rows.slice(i,last+1).map(r=>(r.c/rows[i].c-1)*100);
    const lo=Math.min(0,...values),hi=Math.max(0,...values),span=hi-lo||1;
    const x=n=>4+n/90*206,y=v=>8+(hi-v)/span*55;
    const line=values.map((v,n)=>(n?'L':'M')+x(n).toFixed(2)+' '+y(v).toFixed(2)).join('');
    const end=values.length-1;
    return `<svg class="signal-path" viewBox="0 0 253 86" role="img" aria-label="信号后最多 90 天的逐日收盘涨跌，以触发日收盘为零"><path d="M4 ${y(0)}H210" stroke="#98958e" stroke-dasharray="2 3"/><text x="215" y="${y(0)+3}">0%</text><path d="${line}" stroke="#8aa5c8" stroke-width="1.7" fill="none"/><circle cx="${x(end)}" cy="${y(values[end])}" r="2.6" fill="#8aa5c8"/><text x="4" y="81">触发日</text><text x="210" y="81" text-anchor="end">第 90 天</text></svg>`;
  }
  function reviewCard(selected){
    if(!selected)return '<div class="bt-result bt-no-result">当前图窗没有这类信号，可在上方选择历史日期。</div>';
    const r=rows[selected.i],s=outcome(rows,selected.i,idx());
    const stat=(title,v)=>`<div><dt>${title}</dt><dd class="${v>0?'up':v<0?'down':'muted'}">${pct(v)}</dd></div>`;
    return `<div class="bt-result"><div class="bt-event-id"><time>${date(r.t)}</time><strong><i class="bt-symbol s${selected.level}"></i>${signalName(selected.level)}</strong><small>触发日收盘　$${price(r.c)}</small></div><figure class="return-path"><figcaption>触发后的收盘走势</figcaption>${signalPath(r.i)}</figure><dl class="bt-returns">${stat('7 天后',s.ret7)}${stat('30 天后',s.ret30)}${stat('90 天后',s.ret90)}${stat('30 天内盘中最深跌幅',s.risk)}</dl></div>`;
  }
  function currentCard(r){
    const names=['前期回撤','低点与 EMA21','EMA55 修复','EMA100 止跌','EMA200 止跌','AHR999 估值','偏离限制','RSI 动能确认'];
    const rsiLabel=r.rsi<30?'超卖，等待修复':r.rsi>70?'超买，避免追涨':r.rsi<50?'动能偏弱':r.rsi>65?'动能偏热':'动能恢复区间';
    return `<section class="bt-current"><div class="bt-current-heading"><h2>截止日状态</h2><time>${date(r.t)}</time></div><strong class="bt-current-stage">${labels[r.stage]}</strong><div class="bt-current-metrics"><span>RSI 14 <b>${r.rsi.toFixed(1)}</b><small>${rsiLabel}</small></span><span>AHR999 <b>${r.ahr.toFixed(3)}</b><small>${r.ahr<.45?'历史低估值区':'估值参考'}</small></span></div><div class="bt-condition-list">${names.map((name,i)=>`<div class="${r.checks[i]?'met':''}"><span>${name}</span><b>${r.checks[i]?'已满足':'等待'}</b></div>`).join('')}</div><p class="bt-rsi-caution">RSI 超卖不是买入信号。严格阶段要求 8 项条件同日满足。</p><button class="small-link" data-b-action="evidence">查看证据与规则</button></section>`;
  }
  let activePlot=null;
  function chart(current){
    const all=visibleSignals(),inView=all.filter(s=>s.i>=chartStart()&&s.i<=chartEnd());
    const selected=inView.find(s=>key(s)===state.marker)??inView.at(-1),end=rows[chartEnd()];
    activePlot={inView,selected};
    const choices=all.slice().reverse().map(s=>`<option value="${key(s)}" ${selected&&key(s)===key(selected)?'selected':''}>${date(rows[s.i].t)} · ${signalName(s.level)}</option>`).join('');
    const signalFilter=n=>`<button data-b-kind="${n}" class="bt-kind ${state.kind===n?'active':''}" aria-pressed="${state.kind===n}">${n?'<i class="bt-symbol s'+n+'"></i>':''}${n?signalName(n):'全部信号'}</button>`;
    return `<section class="panel bt-chart"><div class="bt-terminal"><div class="bt-chart-head"><div class="bt-pair"><div><h2>BTC <em>/</em> USD</h2><small>Coinbase 现货 · 日线</small></div></div><div class="bt-price"><strong>$${price(end.c)}</strong><small>${date(end.t)} 收盘</small></div><div class="bt-ranges" aria-label="日线图范围">${[60,120,250].map(n=>btn('range'+n,n+' 日',state.window===n)).join('')}</div></div>
      <div class="bt-legend">${periods.map(k=>`<button data-b-ema="${k}" class="${state.hidden.has(k)?'off':''}" aria-pressed="${!state.hidden.has(k)}" title="EMA${k} · $${price(end.ema[k])}"><i style="background:${colors[k]}"></i>EMA ${k}</button>`).join('')}<button data-b-action="rsi" aria-pressed="${state.rsi}" class="${state.rsi?'':'off'}"><i style="background:#b29bde"></i>RSI 14 · ${end.rsi.toFixed(1)}</button><button data-b-action="filter" aria-pressed="${state.filter}" class="bt-toggle-filter ${state.filter?'':'off'}"><i style="background:#82a7fb"></i>${lang('通道过滤','Range Filter')} 20 ×2.5 ${state.filter?'−':'+'}</button><button data-b-action="ahr" aria-pressed="${state.ahr}" class="bt-ahr ${state.ahr?'':'off'}">AHR999 · ${end.ahr?.toFixed(3)??'—'} ${state.ahr?'−':'+'}</button></div>
      ${state.filter?`<div class="bt-filter-info"><span class="up">● ${lang('触下轨且 RSI ≤ 30','Lower touch + RSI ≤ 30')}</span><span class="down">● ${lang('触上轨且 RSI ≥ 70','Upper touch + RSI ≥ 70')}</span>${lang('仅辅助观察，严格阶段仍需八项全部满足。','Overlay only. The strict stage still requires all eight checks.')}</div>`:''}
      <div class="bt-graphic"></div><div class="bt-readout" id="bt-readout">${readout(end)}</div><div class="bt-signal-tools"><div class="bt-kinds">${[0,2,4].map(signalFilter).join('')}</div>${state.chartEnd!=null?btn('resetChart','回到截止日'):''}</div></div>
      <aside class="bt-inspector">${currentCard(current)}<h2 class="bt-review-title">信号复盘</h2><label class="bt-jump">定位历史信号 <select aria-label="定位历史信号" data-b-filter="marker"><option value="" ${selected?'':'selected'}>选择日期</option>${choices}</select></label>
      ${reviewCard(selected)}</aside></section>`;
  }
  function compareSamples(samples,asof){
    const signal=BottomMath.summarizeReturns(samples.map(s=>s.ret30));
    const base=BottomMath.benchmark30(rows,asof);
    const line=(name,stats)=>`<tr><th scope="row">${name}</th><td>${stats.count.toLocaleString()}</td><td>${stats.count?pct(stats.median):'—'}</td><td>${stats.count?stats.losses+' / '+stats.count.toLocaleString():'—'}</td></tr>`;
    return `<details class="bt-benchmark" data-fold="benchmark" ${state.benchmark?'open':''}><summary>对照 BTC 平常的 30 天表现</summary><div class="bt-table"><table><thead><tr><th>起算日</th><th>完整窗口</th><th>30 天涨跌中位数</th><th>收跌 / 总数</th></tr></thead><tbody>${line(labels[state.threshold]+'触发日',signal)}${line('全部可观察日',base)}</tbody></table></div><p>同一历史区间，同一收盘价口径。信号按 30 天去重，对照采用预热后每个走满 30 天的交易日，窗口会重叠。两组计数描述历史表现；相邻窗口可能覆盖同一段涨跌。</p></details>`;
  }
  function history(){
    const asof=idx(),r=rows[asof],isSignal=state.view==='signals';
    const signals=isSignal?episodes(rows,state.threshold,asof):[];
    const mature=signals.filter(s=>s.ret30!==null),failures=mature.filter(s=>s.ret30<0);
    let list=isSignal?(state.fail?failures:signals):hindsight(rows,state.horizon,asof);
    list=[...list].reverse();
    state.page=Math.max(0,Math.min(state.page,Math.ceil(list.length/6)-1));
    const opts=(entries,val)=>entries.map(([v,l])=>`<option value="${v}" ${v===val?'selected':''}>${l}</option>`).join('');
    const control=isSignal?`<label>观察阶段 <select data-b-filter="threshold">${opts([[2,labels[2]],[3,labels[3]],[4,labels[4]]],state.threshold)}</select></label><label><input type="checkbox" data-b-filter="fail" ${state.fail?'checked':''}> 只看 30 日收跌</label>`:`<label>观察尺度 <select data-b-filter="horizon">${opts([[7,'7 日 · 短期'],[21,'21 日 · 阶段'],[63,'63 日 · 较长周期']],state.horizon)}</select></label>`;
    const info=isSignal?`累计 ${signals.length} 次进入该阶段或更高阶段，${mature.length} 次已走满 30 天，其中 <b>${failures.length} 次收跌</b>，${mature.filter(s=>s.broke).length} 次在观察期内跌破当时参考低点。`:
      `回看前后各 ${state.horizon} 日的局部最低价，且第 ${state.horizon} 日收盘较低点日收盘至少上涨 ${{7:5,21:10,63:20}[state.horizon]}%。此标签最早在右侧窗口结束后可知。`;
    const head=isSignal?['触发日','当日 AHR','RSI 14','7 日变化','30 日变化','90 日变化','30 日最低相对跌幅','回放']:['事后低点日','低点 / USD','低点日可见状态','随后涨幅','最早可知日期','回放'];
    const changes=x=>`<td class="${x<0?'down':x>0?'up':''}">${pct(x)}</td>`;
    const body=list.slice(state.page*6,state.page*6+6).map(rec=>{const rr=rows[rec.i];const link=isSignal&&state.threshold!==3?`data-b-locate="${rec.i}-${state.threshold}"`:`data-b-date="${date(rr.t)}"`;return `<tr><td>${date(rr.t)}</td>${isSignal?`<td>${rr.ahr.toFixed(3)}</td><td>${rr.rsi.toFixed(1)}</td>${changes(rec.ret7)}${changes(rec.ret30)}${changes(rec.ret90)}${changes(rec.risk)}`:`<td>${price(rr.l)}</td><td>${labels[rr.stage]}</td>${changes(rec.gain)}<td>${date(rec.known)}</td>`}<td><button class="small-link" ${link}>${isSignal&&state.threshold!==3?'图上看':'看当天'} ↗</button></td></tr>`;}).join('');
    return `<section class="panel bt-card bt-history"><div class="bt-head"><h2>历史复盘</h2><div class="tabs">${btn('signals','当时的信号',isSignal)}${btn('lows','事后底部',!isSignal)}</div></div><div class="bt-controls">${control}</div><p class="bt-summary">${info}</p>${isSignal?compareSamples(signals,asof):''}<div class="bt-table" tabindex="0" aria-label="可横向滚动的历史样本"><table><thead><tr>${head.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>${list.length?'':'<p class="note">截至所选日期没有匹配样本。</p>'}<div class="bt-foot"><span>只统计到 ${date(r.t)}。${isSignal?'每档首次进入后 30 日内去重。收益以触发日收盘为基准，未计交易成本。':''}</span><div><button data-b-action="prevPage" ${state.page===0?'disabled':''}>上一页</button> ${state.page+1} / ${Math.max(1,Math.ceil(list.length/6))} <button data-b-action="nextPage" ${(state.page+1)*6>=list.length?'disabled':''}>下一页</button></div></div></section>`;
  }
  function valuationCard(r){
    const band=r.ahr<.45?'历史低估值区':r.ahr<1.2?'历史中间区间':'历史较高区间';
    return '<section class="panel bt-card"><div class="bt-head"><h2>估值与趋势</h2><span class="tag">'+band+'</span></div><div class="bt-bench"><div><small>200 日几何均价</small><b>$'+price(r.cost)+'</b><span>收盘 / 均价　'+(r.c/r.cost).toFixed(3)+'×</span></div><div><small>币龄模型估值</small><b>$'+price(r.growth)+'</b><span>收盘 / 估值　'+(r.c/r.growth).toFixed(3)+'×</span></div></div><p class="note">两个比值相乘得到 AHR999。当天收盘站上 '+periods.filter(k=>r.c>r.ema[k]).length+' / 4 条 EMA。两项读数都来自价格序列，不能当作独立证据累计胜率。</p></section>';
  }
  function method(r){
    return `<details class="panel bt-card bt-method" ${state.method?'open':''}><summary>计算口径与局限</summary><h3>AHR999 估值参考</h3><p>AHR999 =（美元收盘价 ÷ 近 200 日日收盘几何均价）×（美元收盘价 ÷ 币龄模型估值）。币龄从 2009-01-03 起按 UTC 日期差计算，模型估值 = 10<sup>5.84 × log₁₀(币龄天数) − 17.01</sup>。</p><p>所选日的几何均价为 ${price(r.cost)} 美元，币龄模型估值为 ${price(r.growth)} 美元。本站采用固定系数与单一现货交易所复算；行情源及成本算法差异会影响读数。0.45、1.20 是历史经验线。模型长期趋势偏离时，低读数可持续很久。</p><h3>RSI14 动能确认</h3><p>RSI14 使用 Wilder 平滑：前 14 个日变化的平均涨跌幅初始化，之后按 1/14 递推。超卖线为 30、超买线为 70；没有涨跌时记为中性 50。严格阶段额外要求连续 3 个已收盘日的 RSI 都在 50–65，避免仅因超卖或过热反弹进入最高阶段。这是本站的保守过滤假设，尚未经样本外验证；所有历史信号都使用当前八项规则重算。</p><p><a href="https://www.tradingview.com/support/solutions/43000502338-relative-strength-index-rsi/" target="_blank" rel="noopener">RSI 计算参考</a></p><h3>日线阶段规则</h3><p>近 42 日最低价相对于该低点之前 63 日最高价须回撤至少 15%。同价低点取最近一次。八项条件见「当天的证据」；同一日全部满足才进入最高阶段，任一条件失效即重新判断。短暂反弹或偏离 EMA55 太远，均会限制等级。</p><p>EMA 用前 N 根收盘算术均值初始化，随后按 2/(N+1) 递推。前 219 根日线用于预热。每根已收盘日线只使用当日及更早信息。上述阶段阈值由本站设定，没有经过独立样本外验证；历史阶段统计是描述性复盘，样本少时尤其容易误判。事后底部筛选有意使用未来走势，仅用于学习。</p><div class="bt-foot"><a href="https://docs.coinglass.com/reference/ahr999" target="_blank" rel="noopener">AHR999 公式说明 ↗</a><a href="https://github.com/alibaba-web3/quant-master/blob/main/ahr999_index.py" target="_blank" rel="noopener">几何均价实现参考 ↗</a></div></details>`;
  }
  function render(){
    const root=el();if(!root)return;
    status();
    if(!rows.length){root.innerHTML=`<section class="panel bt-card">${message||'正在导入 BTC/USD 历史日线…'} ${message?btn('sync','重试'):''}</section>`;I18n.localize(root);return;}
    const r=rows[idx()],last=rows.at(-1),stale=last.t<lastClosed();
    root.innerHTML=`${verdict(r)}<div class="bt-stages" aria-label="阶段进度">${labels.map((name,i)=>`<span class="${i===r.stage?'active':i<r.stage?'past':''}">${name}</span>`).join('')}</div>${chart(r)}
      <details class="panel bt-fold" data-fold="replay" ${state.replay?'open':''}><summary>按日期回放 <small>${date(r.t)} UTC</small></summary><div class="bt-toolbar"><label>回放截止日 <input type="date" aria-label="回放截止日期" data-b-filter="day" min="${date(rows[219].t)}" max="${date(last.t)}" value="${date(r.t)}"></label><button data-b-action="back" ${idx()<=219?'disabled':''}>前一天</button><button data-b-action="next" ${idx()>=rows.length-1?'disabled':''}>后一天</button><button data-b-action="latest" ${state.asof==null?'disabled':''}>返回最新</button><small>所有信号与后续收益只计算到所选日。</small></div></details>
      <details class="panel bt-fold" data-fold="evidence" ${state.evidence?'open':''}><summary>当天的证据与计算口径 <small>${r.checks.filter(Boolean).length} / 8 项满足</small></summary><div class="bt-lower">${checks(r)}<div>${valuationCard(r)}${method(r)}</div></div><div class="bt-data-source">Coinbase BTC/USD · ${rows.length.toLocaleString()} 根 UTC 日线 · 图中价格使用对数刻度。 <a href="${source}" target="_blank" rel="noopener">行情来源 ↗</a></div></details>${history()}`;
    for(const details of root.querySelectorAll('[data-fold]'))details.ontoggle=()=>{state[details.dataset.fold]=details.open;};
    root.querySelector('.bt-method').ontoggle=e=>{state.method=e.target.open;};
    state.inspect=null;
    root.querySelector('.bt-graphic').innerHTML=plot(activePlot.inView,activePlot.selected);
    I18n.localize(root);
    wirePlot();
    if(stale||message)document.getElementById('status').textContent+=' · '+(I18n.t(message||'缓存'));
  }
  function wirePlot(){
    const svg=el().querySelector('.bt-plot'),geo=geometry;
    function inspect(i){
      const j=Math.max(0,Math.min(geo.n-1,i));state.inspect=j;
      const cross=svg.querySelector('#bt-cross');cross.setAttribute('x1',geo.x(j));cross.setAttribute('x2',geo.x(j));cross.setAttribute('visibility','visible');
      I18n.setHTML(document.getElementById('bt-readout'),readout(rows[geo.start+j]));
    }
    svg.onpointermove=e=>{const rect=svg.getBoundingClientRect();inspect(Math.floor((((e.clientX-rect.left)*geo.width/rect.width)-geo.left)/geo.W*geo.n));};
    svg.onpointerleave=()=>{if(document.activeElement!==svg){svg.querySelector('#bt-cross').setAttribute('visibility','hidden');I18n.setHTML(document.getElementById('bt-readout'),readout(rows[chartEnd()]));}};
    svg.onkeydown=e=>{
      const marker=e.target.closest('[data-b-signal]');
      if(marker&&['Enter',' '].includes(e.key)){e.preventDefault();pick(marker.dataset.bSignal,false,true);return;}
      if(!['ArrowRight','ArrowLeft'].includes(e.key))return;e.preventDefault();inspect((state.inspect??geo.n-1)+(e.key==='ArrowRight'?1:-1));
    };
  }
  function pick(value,locate,returnFocus=false){
    const s=crossings(rows,idx()).find(s=>key(s)===value);if(!s)return;
    state.marker=value;
    if(state.kind&&state.kind!==s.level)state.kind=s.level;
    if(locate)state.chartEnd=Math.min(idx(),s.i+Math.min(90,Math.floor(state.window*.70)));
    render();
    if(returnFocus)el().querySelector('[data-b-signal="'+value+'"]')?.focus({preventScroll:true});
  }
  function select(i){if(i<219||i>=rows.length)return;state.asof=i===rows.length-1?null:i;state.chartEnd=null;state.marker=null;state.page=0;render();}
  document.addEventListener('click',e=>{
    if(!e.target.closest('#btc-bottom'))return;
    const signal=e.target.closest('[data-b-signal]');if(signal){pick(signal.dataset.bSignal,false);return;}
    const d=e.target.closest('button')?.dataset;if(!d)return;
    if(d.bLocate){pick(d.bLocate,true);el().querySelector('.bt-chart').scrollIntoView({block:'start'});return;}
    if(d.bKind!==undefined){state.kind=Number(d.bKind);state.marker=null;render();return;}
    if(d.bDate){select(byDate(d.bDate));el().scrollIntoView({block:'start'});return;}
    if(d.bEma){const k=+d.bEma;if(state.hidden.has(k))state.hidden.delete(k);else state.hidden.add(k);render();return;}
    const a=d.bAction;if(!a)return;
    if(a==='sync'){refresh(true);return;}
    if(a==='ahr')state.ahr=!state.ahr;
    if(a==='rsi')state.rsi=!state.rsi;
    if(a==='filter'){state.filter=!state.filter;if(state.filter)state.rsi=true;}
    if(a==='evidence'){state.evidence=true;render();el().querySelector('[data-fold="evidence"]').scrollIntoView({block:'start'});return;}
    if(a==='resetChart'){state.chartEnd=null;state.marker=null;}
    if(a==='back'||a==='next'||a==='latest'){select(a==='latest'?rows.length-1:idx()+(a==='back'?-1:1));return;}
    if(a.startsWith('range')){
      state.window=+a.slice(5);
      if(state.chartEnd!=null&&state.marker){pick(state.marker,true);return;}
    }
    if(a==='signals'||a==='lows'){state.view=a;state.page=0;}
    if(a==='prevPage'||a==='nextPage')state.page+=a==='prevPage'?-1:1;
    render();
  });
  document.addEventListener('change',e=>{
    const k=e.target.dataset.bFilter;if(!k)return;
    if(k==='marker'){if(e.target.value)pick(e.target.value,true);return;}
    if(k==='day'){select(byDate(e.target.value));return;}
    if(k==='fail')state.fail=e.target.checked;else state[k]=Number(e.target.value);
    state.page=0;render();
  });
  function status(){
    const button=document.getElementById('refresh'),caption=document.getElementById('status');
    button.textContent=I18n.t(busy?'正在同步日线':'刷新日线');button.disabled=busy;
    caption.textContent=I18n.t(rows.length?'BTC/USD · '+date(rows.at(-1).t)+' UTC 收盘':'Coinbase · BTC/USD 日线');
  }
  const mount=()=>{const root=el();if(!root.dataset.mounted){root.dataset.mounted='1';render();}refresh();};
  let resizeTimer=0;
  window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(el()&&rows.length)render();},120);});
  globalThis.BottomLab={mount,refresh,status};
})();
