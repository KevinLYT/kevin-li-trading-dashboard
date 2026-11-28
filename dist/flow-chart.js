(()=>{
  'use strict';
  const H=3600000,DAY=24*H;
  const tr=(zh,en)=>I18n.english?en:zh;
  function prepare(candles,model,hours=48,now=Date.now()){
    const input=(candles?.bars||[]).filter(c=>[c.t,c.o,c.h,c.l,c.p,c.volume].every(Number.isFinite)&&c.l>0&&c.h>=Math.max(c.o,c.p)&&c.l<=Math.min(c.o,c.p));
    if(!input.length)return null;
    const end=input.at(-1).t,start=end-hours*H,bars=input.filter(c=>c.t>start&&c.t<=end),last=bars.at(-1);
    const lo=Math.min(...bars.map(c=>c.l),last.p*.97)*.998,hi=Math.max(...bars.map(c=>c.h),last.p*1.03)*1.002,np=60;
    const valid=(model?.bars||[]).filter(c=>c.t<=Math.min(model.at,now,end)&&[c.t,c.h,c.l,c.p,c.v].every(Number.isFinite)&&c.v>=0).sort((a,b)=>a.t-b.t);
    const snapshots=[];let bands=[],previous=null,segmentStart=null;
    for(const c of valid){
      // Unknown price paths cannot establish that hypothetical positions survived a gap.
      if(segmentStart===null||c.t-previous>H+1000){bands=[];segmentStart=c.t;}
      bands=bands.filter(b=>c.t-b.t<DAY&&(b.side==='long'?c.l>b.p:c.h<b.p));
      for(const buffer of [.01,.03,.06])for(const side of ['long','short'])bands.push({t:c.t,p:c.p*(1+(side==='long'?-buffer:buffer)),side,v:c.v/6});
      previous=c.t;
      if(c.t<segmentStart+DAY)continue;
      const values=Array.from({length:np},()=>({sum:0,long:0,short:0}));
      for(const b of bands){const r=Math.floor((b.p-lo)/(hi-lo)*np);if(r<0||r>=np)continue;values[r][b.side]+=b.v;values[r].sum+=b.v;}
      snapshots.push({t:c.t,values});
    }
    const visible=snapshots.filter(s=>s.t>=start-H&&s.t<=end),latest=snapshots.at(-1),modelAt=latest?.t||null;
    const max=Math.max(0,...visible.flatMap(s=>s.values.map(v=>v.sum)));
    return {bars,start,end,lo,hi,np,last,snapshots:visible,latest,modelAt,max,hours,candles,model,now};
  }
  const geo={width:1000,left:12,right:780,top:28,bottom:306,volTop:338,volBottom:400,profile:866,profileWidth:120};
  let active=null;
  const dt=t=>new Intl.DateTimeFormat(I18n.locale,{timeZone:'America/New_York',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(t);
  function render(candles,model,state){
    const d=prepare(candles,model,state.flowHours||48);active=d;
    if(!d)return `<div class="empty liq-loading">${tr('正在载入现货 K 线与成交量…','Loading spot candles and volume…')}</div>`;
    const {esc,price,fmt,volume}=UI,g=geo,W=g.right-g.left,height=g.bottom-g.top,dx=W/d.hours;
    const x=t=>g.left+(t-d.start)/(d.end-d.start)*W,y=p=>g.bottom-(p-d.lo)/(d.hi-d.lo)*height;
    const color=v=>['#303545','#474363','#655477','#8c6884','#bd8792','#e5ae88','#f2cf90'][Math.min(6,Math.floor(Math.sqrt(v/(d.max||1))*6))];
    let svg='';
    for(const s of d.snapshots){
      const a=Math.max(d.start,s.t),b=Math.min(s.t+H,d.modelAt,d.end);
      if(b<=a)continue;
      s.values.forEach((v,r)=>{if(v.sum>0)svg+=`<rect class="liq-cell" x="${x(a)}" y="${y(d.lo+(r+1)*(d.hi-d.lo)/d.np)}" width="${x(b)-x(a)+.15}" height="${height/d.np-.3}" fill="${color(v.sum)}" opacity=".7"/>`;});
    }
    const intervals=d.snapshots.map(s=>[Math.max(d.start,s.t),Math.min(s.t+H,d.modelAt,d.end)]).filter(([a,b])=>b>a);
    let cursor=d.start;
    for(const [from,to] of [...intervals,[d.end,d.end]]){
      if(from>cursor){
        svg+=`<rect x="${x(cursor)}" y="${g.top}" width="${x(from)-x(cursor)}" height="${height}" fill="url(#liq-missing)"/>`;
        if(x(from)-x(cursor)>150)svg+=`<text x="${(x(from)+x(cursor))/2}" y="${g.top+14}" text-anchor="middle">${tr('热区数据缺失','Heat data unavailable')}</text>`;
      }
      cursor=Math.max(cursor,to);
    }
    for(let i=0;i<=4;i++){const p=d.lo+(d.hi-d.lo)*i/4,yp=y(p);svg+=`<path d="M${g.left} ${yp}H${g.right}" class="liq-grid"/><text x="${g.right+8}" y="${yp+4}">${price(p)}</text>`;}
    for(let i=0;i<=4;i++){const t=d.start+(d.end-d.start)*i/4,xp=x(t);svg+=`<path d="M${xp} ${g.top}V${g.volBottom}" class="liq-grid"/><text x="${xp}" y="425" text-anchor="${i===0?'start':i===4?'end':'middle'}">${esc(dt(t))}</text>`;}
    const maxVol=Math.max(...d.bars.map(c=>c.volume),1),body=Math.max(2,dx*.62);
    for(const c of d.bars){const xp=x(c.t-H/2),up=c.p>=c.o,tone=up?'#91b9f0':'#ec907d',vh=c.volume/maxVol*(g.volBottom-g.volTop),forming=c.t>d.now;
      svg+=`<g class="liq-candle${forming?' forming':''}"><path d="M${xp} ${y(c.h)}V${y(c.l)}" stroke="${tone}" stroke-width="1.3"/><rect x="${xp-body/2}" y="${Math.min(y(c.o),y(c.p))}" width="${body}" height="${Math.max(1.3,Math.abs(y(c.o)-y(c.p)))}" fill="${tone}" stroke="#10151e" stroke-width=".5"/><rect class="liq-volume-bar" x="${xp-body/2}" y="${g.volBottom-vh}" width="${body}" height="${vh}" fill="${tone}" opacity=".62"/></g>`;
    }
    const recent=d.latest&&d.end-d.latest.t<72*H,profile=recent?d.latest.values:[],profileMax=Math.max(1,...profile.map(v=>v.sum));
    svg+=`<path d="M${g.profile-8} ${g.top}V${g.bottom}" class="liq-grid"/><text x="${g.profile}" y="15">${tr('价位强度','Level intensity')}</text>`;
    profile.forEach((v,r)=>{if(v.sum>0)svg+=`<rect class="liq-profile-bar" x="${g.profile}" y="${y(d.lo+(r+1)*(d.hi-d.lo)/d.np)}" height="${height/d.np-1}" width="${v.sum/profileMax*g.profileWidth}" fill="${color(v.sum)}"/>`;});
    if(!profile.length)svg+=`<text x="${g.profile}" y="${g.top+28}">${tr('暂无热区','No heat data')}</text>`;
    svg+=`<path d="M${g.left} ${y(d.last.p)}H${g.right}" stroke="#cbd6e9" opacity=".65" stroke-dasharray="5 4"/><rect x="${g.right+2}" y="${y(d.last.p)-9}" width="78" height="19" rx="2" fill="#345d8a"/><text x="${g.right+7}" y="${y(d.last.p)+4}" style="fill:#fff">${price(d.last.p)}</text><text x="${g.left}" y="${g.volTop-10}">${tr('成交量','Volume')} · ${esc(state.t)}</text><text x="${g.right}" y="${g.volTop-10}" text-anchor="end">${volume(maxVol)}</text>`;
    const stale=Date.now()-candles.at>3*60000||Date.now()-d.last.t>H;
    return `<div class="liq-toolbar"><div><strong>${esc(candles.pair)}</strong><span>${tr('现货 · 1 小时','Spot · 1 hour')}</span><b>${price(d.last.p)}</b><small>${stale?tr('K 线快照','Candle snapshot'):tr('最新 K 线报价','Latest candle price')}</small></div><div class="tabs">${[24,48,72].map(h=>`<button class="tab-btn ${d.hours===h?'on':''}" data-r-hours="${h}" aria-pressed="${d.hours===h}">${h}H</button>`).join('')}<button class="small-link" data-r-chart-refresh>${tr('刷新','Refresh')}</button></div></div>
    <div class="liq-legend"><span><i class="liq-up"></i>${tr('上涨','Up')}</span><span><i class="liq-down"></i>${tr('下跌','Down')}</span><span class="liq-spectrum"></span><span>${tr('弱 → 强 · 窗口内相对强度','Low → High · Relative intensity')}</span><b>${tr('合约清算情景估算','Modeled futures liquidation zones')}</b></div>
    <div class="liq-scroll"><svg class="liq-svg" viewBox="0 0 1000 440" tabindex="0" role="group" aria-label="${tr('现货 K 线、清算情景热区和成交量；左右键查看小时线','Spot candles, modeled liquidation zones and volume; use left/right arrows to inspect candles')}"><defs><pattern id="liq-missing" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M0 10L10 0" stroke="#737b8f" opacity=".09"/></pattern></defs>${svg}<line class="liq-cross" y1="${g.top}" y2="${g.volBottom}" visibility="hidden" stroke="#dbe3f0" stroke-dasharray="3 4"/></svg></div>
    <div class="liq-readout" aria-live="polite">${readout(d.last,d,state.t)}</div>
    <div class="liq-timestamps"><span>${tr('K 线获取','Candles fetched')} ${esc(dt(candles.at))} ET</span><span>${tr('热区截止','Heat data through')} ${d.modelAt?esc(dt(d.modelAt))+' ET':tr('暂无','Unavailable')}${d.modelAt&&Date.now()-d.modelAt>2*H?' · '+tr('历史快照','Historical snapshot'):''}</span></div>
    <p class="liq-note">${tr('K 线与成交量来自所选交易所现货市场；热区使用该场所的合约数据估算，存在基差。斜线区域没有对应热区数据，不向未来延伸旧快照。右侧为热区截止时点的相对价位强度。','Candles and volume use the selected venue’s spot market. Heat uses its futures data; a spot–futures basis can exist. Hatched areas lack heat data; old snapshots are not extended forward. The right profile shows relative levels as of the heat-data cutoff.')}</p>`;
  }
  function readout(c,d,ticker){const {price,volume,esc}=UI;return `<b>${esc(dt(c.t-H))} ET</b><span>O ${price(c.o)}</span><span>H ${price(c.h)}</span><span>L ${price(c.l)}</span><span>C ${price(c.p)}</span><span>V ${volume(c.volume)} ${esc(ticker)}</span><em>${c.t>d.now?tr('未收盘','Forming'):tr('已收盘','Closed')}</em>`;}
  function bind(ticker){
    const svg=document.querySelector('.liq-svg'),read=document.querySelector('.liq-readout'),d=active;if(!svg||!d)return;
    let selected=d.bars.length-1;
    const show=i=>{selected=Math.max(0,Math.min(d.bars.length-1,i));const c=d.bars[selected],cross=svg.querySelector('.liq-cross'),xp=geo.left+(c.t-H/2-d.start)/(d.end-d.start)*(geo.right-geo.left);cross.setAttribute('x1',xp);cross.setAttribute('x2',xp);cross.setAttribute('visibility','visible');read.innerHTML=readout(c,d,ticker);};
    svg.onpointermove=e=>{const box=svg.getBoundingClientRect(),pos=(e.clientX-box.left)/box.width*geo.width,t=d.start+(pos-geo.left)/(geo.right-geo.left)*(d.end-d.start);show(d.bars.reduce((best,c,i)=>Math.abs(c.t-H/2-t)<Math.abs(d.bars[best].t-H/2-t)?i:best,0));};
    svg.onfocus=()=>show(selected);svg.onkeydown=e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();show(selected+(e.key==='ArrowRight'?1:-1));};
    svg.onpointerleave=()=>{svg.querySelector('.liq-cross').setAttribute('visibility','hidden');read.innerHTML=readout(d.last,d,ticker);};
  }
  globalThis.FlowChart={prepare,render,bind};
})();
