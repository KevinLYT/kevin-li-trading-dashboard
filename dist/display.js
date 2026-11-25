(()=>{
  'use strict';
  const {DAY,sector}=MarketLens;
  const icons={refresh:'M20 7v5h-5 M4 17v-5h5 M6.2 8.5a6.5 6.5 0 0 1 10.7-3L20 9 M4 15l3.3 3.5a6.5 6.5 0 0 0 10.5-3',search:'M20 20l-5-5 M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0',filter:'M3 7h9m5 0h4M3 17h3m5 0h10 M14.5 4.5v5m-6 5v5',star:'m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z',chart:'M3 17l6-7 4 3 8-9M15 4h6v6',chevron:'m7 10 5 5 5-5',arrow:'M5 12h14m-5-5 5 5-5 5',exchange:'M3 7h16m-4-4 4 4-4 4 M21 17H5m4-4-4 4 4 4',grid:'M3 4h7v7H3z M14 4h7v7h-7z M3 15h7v6H3z M14 15h7v6h-7z',pulse:'M2 12h5l3-7 4 14 3-7h5',info:'M12 10v6m0-9v.1 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',external:'M11 5H5v14h14v-6M14 4h6v6m-1-5-9 9',news:'M4 4h16v16H4z M7 8h10m-10 4h10m-10 4h6'};
  const ico=k=>`<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[k]}"/></svg>`;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=(n,d=2)=>!Number.isFinite(n)?'—':n.toLocaleString('en-US',{maximumFractionDigits:d});
  const price=n=>!Number.isFinite(n)?'—':n>=1000?fmt(n,2):n>=1?fmt(n,3):Number(n.toPrecision(4)).toString();
  const ratio=n=>!Number.isFinite(n)?'—':n>=10000?fmt(n,1):Number(n.toPrecision(5)).toString();
  const pct=n=>Number.isFinite(n)?(n>0?'+':'')+(n*100).toFixed(2)+'%':'—';
  const sign=n=>n>0?'up':n<0?'down':'neutral';
  const delta=n=>`<span class="${sign(n)}">${pct(n)}</span>`;
  const volume=n=>!Number.isFinite(n)?'—':I18n.english?new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2}).format(n):n>=1e8?fmt(n/1e8,2)+' 亿':n>=1e4?fmt(n/1e4,1)+' 万':fmt(n,0);
  const date=n=>Number.isFinite(+n)?new Date(+n).toISOString().slice(0,10):'—';
  const clock=n=>new Date(n).toISOString().slice(11,16);
  const short=n=>date(n).slice(5).replace('-','/');
  const colors={DOGE:'#af9040',SHIB:'#d76739',PEPE:'#7b7398',WIF:'#9a8573',BONK:'#ce823f',FLOKI:'#b08a4b',PENGU:'#5885a4',SUI:'#5994b5',BNB:'#af8d27',AVAX:'#cc534e',ADA:'#416eae',BGB:'#577399',LINK:'#406ab8',UNI:'#c65e8e',AAVE:'#7768a1',RNVDA:'#74708e',RAAPL:'#646370',RTSLA:'#b45650',RAMD:'#9d5a4e',RMSFT:'#647f9d',RENDER:'#bc6254',TAO:'#454c4b',XRP:'#42555a'};
  const symbols={DOGE:'Ð',SHIB:'S',PEPE:'P',WIF:'W',BONK:'B',AVAX:'Λ',TAO:'τ',SUI:'S',UNI:'U',RNVDA:'N',RAAPL:'A',RTSLA:'T',RMSFT:'M',RAMD:'A'};
  function coin(t) {
    const graphics={SOL:'<g fill="currentColor"><path d="M5 4h16l-4 4H1zM1 10h16l4 4H5zm4 6h16l-4 4H1z"/></g>',ETH:'<path fill="#fff" d="m12 1 6.4 10.6-6.4 3.6-6.4-3.6z"/><path fill="#c5cef1" d="m12 23 6.4-9.8-6.4 3.7-6.4-3.7z"/><path fill="#aab9ea" d="M12 1v14.2l6.4-3.6z"/>'};
    const glyph=graphics[t]?`<svg viewBox="0 0 24 24" aria-hidden="true">${graphics[t]}</svg>`:t==='BTC'?'₿':esc(symbols[t]||t.replace(/^R(?=[A-Z]{3,})/,'').slice(0,2));
    return `<span class="coin ${t.toLowerCase()}" ${colors[t]?`style="background:${colors[t]}"`:''} aria-hidden="true">${glyph}</span>`;
  }
  function spark(bars,at) {
    const pts=bars.filter(x=>x[0]>=at-8*DAY).slice(-8).map(x=>x[1]);
    if(pts.length<2)return '<span class="muted">—</span>';
    const lo=Math.min(...pts),hi=Math.max(...pts);
    const path=pts.map((p,i)=>(2+i*62/(pts.length-1)).toFixed(1)+','+(hi===lo?12:22-(p-lo)/(hi-lo)*19).toFixed(1)).join(' ');
    return `<svg viewBox="0 0 66 26" class="spark" preserveAspectRatio="none" aria-label="最近七日收盘走势"><polyline points="${path}" fill="none" stroke="${pts.at(-1)>=pts[0]?'#7689bc':'#be8074'}" stroke-width="1.7" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`;
  }
  function plot(series,anchor,days,endpoint,live) {
    const start=anchor-days*DAY;
    const base=MarketLens.before(series,start,3*DAY);
    const pts=[...(base?[base]:[]),...series.filter(p=>p[0]>start&&p[0]<=anchor)];
    if(live && (!pts.length || pts.at(-1)[0]!==anchor))pts.push([anchor,endpoint]);
    if(pts.length<2)return {html:'<div class="chart-empty">共同日线不足，暂时无法绘图</div>',points:[]};
    const values=pts.map(p=>p[1]), low=Math.min(...values),high=Math.max(...values);
    const pad=(high-low)*.17 || high*.01 || 1, lo=low-pad,hi=high+pad;
    const w=640,h=145,left=0,right=577,top=8,bottom=119,first=Math.min(start,pts[0][0]);
    const points=pts.map(p=>({x:left+(p[0]-first)/(anchor-first)*(right-left),y:bottom-(p[1]-lo)/(hi-lo)*(bottom-top),ts:p[0],v:p[1]}));
    const line=points.map((p,i)=>(i?'L':'M')+p.x.toFixed(2)+' '+p.y.toFixed(2)).join(' ');
    let grid='';
    for(let i=0;i<=3;i++) {
      const y=top+(bottom-top)*i/3;
      grid+=`<path d="M0 ${y}H${right}" stroke="#88859a" stroke-opacity=".30" stroke-dasharray="3 4"/><text x="639" y="${y+3}" text-anchor="end">${ratio(hi-(hi-lo)*i/3)}</text>`;
    }
    for(let i=0;i<=4;i++) {
      const x=right*i/4;
      grid+=`<path d="M${x} ${top}V${bottom}" stroke="#8f89a2" stroke-opacity=".12" stroke-dasharray="2 5"/><text x="${x}" y="141" text-anchor="${i===0?'start':i===4?'end':'middle'}">${short(first+(anchor-first)*i/4)}</text>`;
    }
    const last=points.at(-1);
    const html=`<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="${days} 日价格比率走势"><defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#c5b5e2" stop-opacity=".27"/><stop offset="1" stop-color="#c5b5e2" stop-opacity=".01"/></linearGradient></defs><g fill="#b9b5c7" font-family="Consolas,monospace" font-size="9.5">${grid}</g><path d="${line} L${last.x} ${bottom} L${points[0].x} ${bottom} Z" fill="url(#fill)"/><path d="${line}" fill="none" stroke="#d5cbf3" stroke-width="2.25" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/><ellipse cx="${last.x}" cy="${last.y}" rx="5" ry="5" fill="#e0d9ff" opacity=".18"/><circle cx="${last.x}" cy="${last.y}" r="2.8" fill="#e0d9ff"/><line id="cross" y1="${top}" y2="${bottom}" stroke="#e1daee" stroke-dasharray="3 3" opacity="0"/></svg><div class="chart-tip" hidden></div>`;
    return {html,points};
  }
  function newsCard(n,at) {
    const old=at-Date.parse(n.date)>=14*DAY;
    const title=I18n.english?(n.titleEn||I18n.t(n.title)):n.title;
    const url=I18n.english?(n.urlEn||n.url):n.url;
    return `<article class="news-card"><div class="news-meta"><span class="sentiment ${n.direction<0?'neg':n.direction===0?'mix':''}">${n.direction>0?'偏利好':n.direction<0?'偏利空':'双向观察'}</span><span>${esc(n.tickers.map(t=>t.startsWith('R')&&['科技','数字资产','汽车','半导体'].includes(sector[t])?'r'+t.slice(1):t).join(' / '))}</span><time>${esc(n.date.slice(0,10))}</time>${old?'<span>档案</span>':''}</div><h3>${esc(title)}</h3><p>${esc(n.impact)}</p><p><b>反向观察</b>　${esc(n.caveat)}</p><a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(n.source)} ↗</a></article>`;
  }
  globalThis.UI={ico,esc,fmt,price,ratio,pct,sign,delta,volume,date,clock,short,coin,spark,plot,newsCard};
})();
