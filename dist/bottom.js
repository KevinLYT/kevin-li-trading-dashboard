(()=>{
  'use strict';
  const {DAY,periods,labels,date,lastClosed,validate,loadRange,study,episodes,hindsight}=BottomMath;
  const price=n=>n==null?'—':n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  const pct=x=>x==null?'未走满':(x>0?'+':'')+(100*x).toFixed(1)+'%';
  const colors={21:'#477655',55:'#bf7c3b',100:'#7484bd',200:'#935872'};
  const state={asof:null,window:120,view:'signals',threshold:4,fail:false,horizon:21,page:0,hidden:new Set(),inspect:null,method:false};
  let rows=[],allBars=[],busy=false,lastAttempt=0,message='',snapshotEnd=null;
  const el=()=>document.getElementById('btc-bottom');
  const idx=()=>state.asof==null?rows.length-1:state.asof;
  const byDate=v=>rows.findIndex(r=>date(r.t)===v);
  const source='https://docs.cdp.coinbase.com/api-reference/exchange-api/rest-api/products/get-product-candles';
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
        rows=study(allBars);render();
      }
      const end=lastClosed(),last=allBars.at(-1)[0];
      if(last<end||force){
        const start=Math.min(last,end),tail=await loadRange(start,end);
        const merged=validate([...allBars.filter(b=>b[0]<start),...tail]);
        allBars=merged;rows=study(merged);
        try{localStorage.setItem('ml-btc-usd-1d',JSON.stringify(merged.filter(b=>b[0]>snapshotEnd)));}catch{}
      }
      message='';
    }catch{message=allBars.length?'更新未完成，显示已核验日线。':'暂时无法载入 BTC/USD 日线。';}
    finally{busy=false;render();}
  }
  const btn=(key,text,on=false)=>`<button type="button" data-b-action="${key}" class="tab-btn ${on?'on':''}" aria-pressed="${on}">${text}</button>`;
  function verdict(r){
    const reasons=[
      '近 42 日的低点未满足本规则的先行回撤门槛。',
      '价格已出现明显回撤，仍在等待低点保持与短均线回升。',
      '低点保持和 EMA21 已通过，EMA55 的持续性仍待确认。',
      '中短期结构已修复，仍有严格条件未满足。',
      '七项观察条件均已满足，可复核该段走势及相似历史样本。'
    ];
    return `<section class="bottom-verdict"><div><small>${state.asof==null?'最新已收盘日线':'历史回放'} · ${date(r.t)} UTC</small><h2>${labels[r.stage]}</h2><p>${reasons[r.stage]}</p></div><div><small>AHR999 · 本站估算</small><strong>${r.ahr.toFixed(3)}</strong><span>${r.ahr<.45?'低于 0.45 低估值线':r.ahr<1.2?'位于 0.45–1.20 之间':'高于或等于 1.20'}</span></div><div><small>BTC 收盘 · USD</small><strong>${price(r.c)}</strong><span>距参考低点 ${pct(r.c/r.trough-1)}</span></div></section>`;
  }
  function checks(r){
    const notes=[
      ['先有一段下跌',`前高至近 42 日低点回撤 ${(r.drawdown*100).toFixed(1)}%，门槛 15%。`],
      ['低点保持，EMA21 回升',`参考低点 ${price(r.trough)} 美元（${date(r.troughDate)}），已过 ${r.lowAge} 天。需保持 5 天、连续 3 日收于 EMA21 上方，且 EMA21 高于 5 日前。`],
      ['EMA55 持续修复','连续 3 日收于 EMA55 上方，且均线高于 5 日前。'],
      ['EMA100 止跌','收于 EMA100 上方，且均线不低于 10 日前。'],
      ['EMA200 止跌','收于 EMA200 上方，且均线不低于 20 日前。'],
      ['近期出现低估值',`近 42 日 AHR999 最低 ${r.floor.toFixed(3)}，需低于 0.45，且当日读数低于 1.20。`],
      ['限制追涨幅度',`当日收盘相对 EMA55 为 ${pct(r.stretch)}，上限 +12%。`]
    ];
    return `<section class="panel bt-card" id="bt-evidence"><div class="bt-head"><h2>当天的证据</h2><span class="micro">截至 ${date(r.t)}</span></div><ol class="bt-checks">${notes.map(([name,note],i)=>`<li><span class="bt-check ${r.checks[i]?'pass':''}" aria-label="${r.checks[i]?'已满足':'未满足'}">${r.checks[i]?'✓':'—'}</span><div><b>${name}</b><p>${note}</p></div></li>`).join('')}</ol></section>`;
  }
  let geometry=null;
  function plot(){
    const end=idx(),start=Math.max(0,end-state.window+1),series=rows.slice(start,end+1);
    const width=Math.max(310,Math.min(1240,(el()?.clientWidth||900)-40)),right=width<540?58:76,left=4,W=width-right-left;
    const top=10,base=221,aTop=257,aBase=329,n=series.length,dx=W/n,body=Math.max(1,dx*.62);
    const vals=series.flatMap(r=>[r.h,r.l,...periods.filter(k=>!state.hidden.has(k)).map(k=>r.ema[k]).filter(Number.isFinite)]);
    const low=Math.min(...vals)*.986,high=Math.max(...vals)*1.014;
    const y=p=>base-(Math.log(p)-Math.log(low))/(Math.log(high)-Math.log(low))*(base-top);
    const indicators=series.map(r=>r.ahr).filter(Number.isFinite),aLow=Math.min(.45,...indicators)*.88,aHigh=Math.max(1.2,...indicators)*1.12;
    const ay=p=>aBase-(Math.log(p)-Math.log(aLow))/(Math.log(aHigh)-Math.log(aLow))*(aBase-aTop);
    const x=i=>left+(i+.5)*dx;
    function path(fn,mapY){
      let prev=false;
      return series.map((r,i)=>{const value=fn(r);if(!Number.isFinite(value)){prev=false;return '';}const op=prev?'L':'M';prev=true;return op+x(i).toFixed(2)+' '+mapY(value).toFixed(2);}).join('');
    }
    let svg='';
    for(let i=0;i<5;i++){const val=low*(high/low)**(i/4),v=y(val);svg+=`<path d="M${left} ${v}h${W}" stroke="#dce3d7" stroke-dasharray="3 5"/><text x="${width-right+6}" y="${v+3}">${Math.round(val).toLocaleString('en-US')}</text>`;}
    series.forEach((r,i)=>{const xi=x(i),color=r.c>=r.o?'#448268':'#ac6557';svg+=`<path d="M${xi} ${y(r.h)}V${y(r.l)}" stroke="${color}"/><rect x="${xi-body/2}" width="${body}" y="${Math.min(y(r.c),y(r.o))}" height="${Math.max(1,Math.abs(y(r.o)-y(r.c)))}" fill="${color}"/>`;});
    for(const k of periods)if(!state.hidden.has(k))svg+=`<path d="${path(r=>r.ema[k],y)}" fill="none" stroke="${colors[k]}" stroke-width="1.6"/>`;
    svg+=`<text x="${left+1}" y="246" class="bt-svg-title">AHR999 · 对数轴</text><rect x="${left}" y="${ay(.45)}" width="${W}" height="${aBase-ay(.45)}" fill="#e3eddc"/>`;
    for(const p of [.45,1.2])svg+=`<path d="M${left} ${ay(p)}h${W}" stroke="#92a586" stroke-dasharray="4 4"/><text x="${width-right+6}" y="${ay(p)+4}">${p.toFixed(2)}</text>`;
    svg+=`<path d="${path(r=>r.ahr,ay)}" fill="none" stroke="#496f49" stroke-width="1.8"/>`;
    for(let i=0;i<4;i++){const j=Math.round((n-1)*i/3);svg+=`<text x="${x(j)}" y="351" text-anchor="${i===0?'start':i===3?'end':'middle'}">${date(series[j].t).slice(2)}</text>`;}
    geometry={start,n,left,W,width,x};
    return `<svg class="bt-plot" viewBox="0 0 ${width} 357" tabindex="0" role="img" aria-label="BTC 美元日 K 线、四条 EMA 与 AHR999。左右方向键逐日读数。">${svg}<line id="bt-cross" y1="${top}" y2="${aBase}" stroke="#63785b" stroke-dasharray="3 3" visibility="hidden"/></svg>`;
  }
  function readout(r){
    return `<span><b>${date(r.t)}</b> UTC</span><span>开 ${price(r.o)}</span><span>高 ${price(r.h)}</span><span>低 ${price(r.l)}</span><span>收 ${price(r.c)}</span><span>AHR ${r.ahr?.toFixed(3)??'预热'}</span>`;
  }
  function chart(r){
    return `<section class="panel bt-card"><div class="bt-head"><h2>BTC/USD 日线</h2><div class="tabs">${[60,120,250].map(n=>btn('range'+n,n+' 日',state.window===n)).join('')}</div></div><div class="bt-legend">${periods.map(k=>`<button data-b-ema="${k}" class="${state.hidden.has(k)?'off':''}" aria-pressed="${!state.hidden.has(k)}"><i style="background:${colors[k]}"></i>EMA${k} <b>${price(r.ema[k])}</b></button>`).join('')}</div><div class="bt-graphic">${plot()}</div><div class="bt-readout" id="bt-readout">${readout(r)}</div><div class="bt-foot">Coinbase 现货 · UTC 日线 · 两图纵轴均为对数刻度。均线按钮可单独显隐。 <a href="${source}" target="_blank" rel="noopener">行情来源 ↗</a></div></section>`;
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
    const head=isSignal?['触发日','当日 AHR','7 日变化','30 日变化','90 日变化','30 日最低相对跌幅','回放']:['事后低点日','低点 / USD','低点日可见状态','随后涨幅','最早可知日期','回放'];
    const changes=x=>`<td class="${x<0?'down':x>0?'up':''}">${pct(x)}</td>`;
    const body=list.slice(state.page*6,state.page*6+6).map(rec=>{const rr=rows[rec.i];return `<tr><td>${date(rr.t)}</td>${isSignal?`<td>${rr.ahr.toFixed(3)}</td>${changes(rec.ret7)}${changes(rec.ret30)}${changes(rec.ret90)}${changes(rec.risk)}`:`<td>${price(rr.l)}</td><td>${labels[rr.stage]}</td>${changes(rec.gain)}<td>${date(rec.known)}</td>`}<td><button class="small-link" data-b-date="${date(rr.t)}">看当天 ↗</button></td></tr>`;}).join('');
    return `<section class="panel bt-card bt-history"><div class="bt-head"><h2>历史复盘</h2><div class="tabs">${btn('signals','当时的信号',isSignal)}${btn('lows','事后底部',!isSignal)}</div></div><div class="bt-controls">${control}</div><p class="bt-summary">${info}</p><div class="bt-table" tabindex="0" aria-label="可横向滚动的历史样本"><table><thead><tr>${head.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>${list.length?'':'<p class="note">截至所选日期没有匹配样本。</p>'}<div class="bt-foot"><span>只统计到 ${date(r.t)}。${isSignal?'每档首次进入后 30 日内去重。收益以触发日收盘为基准，未计交易成本。':''}</span><div><button data-b-action="prevPage" ${state.page===0?'disabled':''}>上一页</button> ${state.page+1} / ${Math.max(1,Math.ceil(list.length/6))} <button data-b-action="nextPage" ${(state.page+1)*6>=list.length?'disabled':''}>下一页</button></div></div></section>`;
  }
  function valuationCard(r){
    const band=r.ahr<.45?'历史低估值区':r.ahr<1.2?'历史中间区间':'历史较高区间';
    return '<section class="panel bt-card"><div class="bt-head"><h2>估值与趋势</h2><span class="tag">'+band+'</span></div><div class="bt-bench"><div><small>200 日几何均价</small><b>$'+price(r.cost)+'</b><span>收盘 / 均价　'+(r.c/r.cost).toFixed(3)+'×</span></div><div><small>币龄模型估值</small><b>$'+price(r.growth)+'</b><span>收盘 / 估值　'+(r.c/r.growth).toFixed(3)+'×</span></div></div><p class="note">两个比值相乘得到 AHR999。当天收盘站上 '+periods.filter(k=>r.c>r.ema[k]).length+' / 4 条 EMA。两项读数都来自价格序列，不能当作独立证据累计胜率。</p></section>';
  }
  function method(r){
    return `<details class="panel bt-card bt-method" ${state.method?'open':''}><summary>计算口径与局限</summary><h3>AHR999 估值参考</h3><p>AHR999 =（美元收盘价 ÷ 近 200 日日收盘几何均价）×（美元收盘价 ÷ 币龄模型估值）。币龄从 2009-01-03 起按 UTC 日期差计算，模型估值 = 10<sup>5.84 × log₁₀(币龄天数) − 17.01</sup>。</p><p>所选日的几何均价为 ${price(r.cost)} 美元，币龄模型估值为 ${price(r.growth)} 美元。本站采用固定系数与单一现货交易所复算；行情源及成本算法差异会影响读数。0.45、1.20 是历史经验线。模型长期趋势偏离时，低读数可持续很久。</p><h3>日线阶段规则</h3><p>近 42 日最低价相对于该低点之前 63 日最高价须回撤至少 15%。同价低点取最近一次。七项条件见「当天的证据」；同一日全部满足才进入最高阶段，任一条件失效即重新判断。短暂反弹或偏离 EMA55 太远，均会限制等级。</p><p>EMA 用前 N 根收盘算术均值初始化，随后按 2/(N+1) 递推。前 219 根日线用于预热。每根已收盘日线只使用当日及更早信息。上述阶段阈值由本站设定，没有经过独立样本外验证；历史阶段统计是描述性复盘，样本少时尤其容易误判。事后底部筛选有意使用未来走势，仅用于学习。</p><div class="bt-foot"><a href="https://docs.coinglass.com/reference/ahr999" target="_blank" rel="noopener">AHR999 公式说明 ↗</a><a href="https://github.com/alibaba-web3/quant-master/blob/main/ahr999_index.py" target="_blank" rel="noopener">几何均价实现参考 ↗</a></div></details>`;
  }
  function render(){
    const root=el();if(!root)return;
    status();
    if(!rows.length){root.innerHTML=`<section class="panel bt-card">${message||'正在导入 BTC/USD 历史日线…'} ${message?btn('sync','重试'):''}</section>`;return;}
    const r=rows[idx()],last=rows.at(-1),stale=last.t<lastClosed();
    root.innerHTML=`<div class="bt-toolbar"><label>截至哪一天 <input type="date" aria-label="回放截止日期" data-b-filter="day" min="${date(rows[219].t)}" max="${date(last.t)}" value="${date(r.t)}"></label><button data-b-action="back" ${idx()<=219?'disabled':''}>前一天</button><button data-b-action="next" ${idx()>=rows.length-1?'disabled':''}>后一天</button><button data-b-action="latest" ${state.asof==null?'disabled':''}>返回最新</button><small>${stale?'日线缓存 · ':''}最新收盘 ${date(last.t)} UTC · ${rows.length.toLocaleString()} 根${message?' · '+message:''}</small></div>${verdict(r)}${chart(r)}<div class="bt-lower">${checks(r)}<div>${valuationCard(r)}${method(r)}</div></div>${history()}`;
    root.querySelector('.bt-method').ontoggle=e=>{state.method=e.target.open;};
    state.inspect=null;
    wirePlot();
  }
  function wirePlot(){
    const svg=el().querySelector('.bt-plot'),geo=geometry;
    function inspect(i){
      const j=Math.max(0,Math.min(geo.n-1,i));state.inspect=j;
      const cross=svg.querySelector('#bt-cross');cross.setAttribute('x1',geo.x(j));cross.setAttribute('x2',geo.x(j));cross.setAttribute('visibility','visible');
      document.getElementById('bt-readout').innerHTML=readout(rows[geo.start+j]);
    }
    svg.onpointermove=e=>{const rect=svg.getBoundingClientRect();inspect(Math.floor((((e.clientX-rect.left)*geo.width/rect.width)-geo.left)/geo.W*geo.n));};
    svg.onpointerleave=()=>{if(document.activeElement!==svg){svg.querySelector('#bt-cross').setAttribute('visibility','hidden');document.getElementById('bt-readout').innerHTML=readout(rows[idx()]);}};
    svg.onkeydown=e=>{if(!['ArrowRight','ArrowLeft'].includes(e.key))return;e.preventDefault();inspect((state.inspect??geo.n-1)+(e.key==='ArrowRight'?1:-1));};
  }
  function select(i){if(i<219||i>=rows.length)return;state.asof=i===rows.length-1?null:i;state.page=0;render();}
  document.addEventListener('click',e=>{
    if(!e.target.closest('#btc-bottom'))return;
    const d=e.target.closest('button')?.dataset;if(!d)return;
    if(d.bDate){select(byDate(d.bDate));el().scrollIntoView({block:'start'});return;}
    if(d.bEma){const k=+d.bEma;if(state.hidden.has(k))state.hidden.delete(k);else state.hidden.add(k);render();return;}
    const a=d.bAction;if(!a)return;
    if(a==='sync'){refresh(true);return;}
    if(a==='back'||a==='next'||a==='latest'){select(a==='latest'?rows.length-1:idx()+(a==='back'?-1:1));return;}
    if(a.startsWith('range'))state.window=+a.slice(5);
    if(a==='signals'||a==='lows'){state.view=a;state.page=0;}
    if(a==='prevPage'||a==='nextPage')state.page+=a==='prevPage'?-1:1;
    render();
  });
  document.addEventListener('change',e=>{
    const k=e.target.dataset.bFilter;if(!k)return;
    if(k==='day'){select(byDate(e.target.value));return;}
    if(k==='fail')state.fail=e.target.checked;else state[k]=Number(e.target.value);
    state.page=0;render();
  });
  function status(){
    const button=document.getElementById('refresh'),caption=document.getElementById('status');
    button.textContent=busy?'正在同步日线':'刷新日线';button.disabled=busy;
    caption.textContent=rows.length?'BTC/USD · '+date(rows.at(-1).t)+' UTC 收盘':'Coinbase · BTC/USD 日线';
  }
  const mount=()=>{const root=el();if(!root.dataset.mounted){root.dataset.mounted='1';render();}refresh();};
  globalThis.BottomLab={mount,refresh,status};
})();
