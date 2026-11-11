(()=>{
  const hour=3600000,day=24*hour;
  const specs={
    fed:{series:35,label:'美联储',measure:'联邦基金目标区间调整'},ecb:{series:10013,label:'欧洲央行',measure:'存款便利利率调整'},
    boe:{series:10472,label:'英国央行',measure:'银行利率调整'},boj:{series:10474,label:'日本央行',measure:'政策利率调整'},
    nfp:{series:10028,label:'美国非农',measure:'首次公布的非农就业人数变化'},cpi:{series:12054,label:'核心 CPI',measure:'剔除食品与能源的季调核心 CPI 环比'}
  };
  async function get(url,format='json'){
    const res=await fetch(url,{signal:AbortSignal.timeout(10500)});
    if(!res.ok)throw Error('HTTP '+res.status);
    return format==='text'?res.text():res.json();
  }
  const number=x=>x!==null && x!==undefined && x!=='' && Number.isFinite(+x)?+x:null;
  const prob=x=>{const n=number(x);return n!==null&&n>=0&&n<=1?n:null;};
  const array=x=>{if(Array.isArray(x))return x;try{return JSON.parse(x);}catch{return [];}};
  function optionName(s){
    if(/^no change$/i.test(s))return '维持不变';
    const m=s.match(/^(\d+)(\+?)\s*bps?\s+(increase|decrease)$/i);
    if(m)return `${m[3]==='increase'?'加息':'降息'} ${m[1]}${m[2]} bp`;
    if(/\d+k/.test(s))return s.replace(/(\d+)k/g,(_,n)=>(+n/10)+' 万').replace(' to ',' 至 ');
    return s;
  }
  function cutoff(contract,calendar){
    const dates=calendar.filter(e=>e.type===contract.kind&&!e.zone&&Math.abs(Date.parse(e.when)-contract.end)<18*hour).map(e=>Date.parse(e.when));
    return Math.min(contract.end,...dates);
  }
  function normalizeEvent(event,kind,calendar,now){
    const end=Date.parse(event.endDate);
    if(event.closed||!event.active||!Number.isFinite(end)||!/^[-a-z0-9]+$/.test(event.slug))return null;
    const raw=event.markets||[];
    const rows=[];
    for(const m of raw){
      if(m.closed||!m.active||m.acceptingOrders===false)continue;
      const ys=array(m.outcomes).findIndex(s=>s.toLowerCase()==='yes'),p=prob(array(m.outcomePrices)[ys]);
      if(ys<0||p===null||!m.groupItemTitle)continue;
      rows.push({label:optionName(m.groupItemTitle),raw:m.groupItemTitle,p,bid:prob(m.bestBid),ask:prob(m.bestAsk),updated:Date.parse(m.updatedAt)||null});
    }
    if(!rows.length)return null;
    const contract={kind,slug:event.slug,title:event.title,end,rows,complete:rows.length===raw.length,volume:number(event.volume),at:now};
    return cutoff(contract,calendar)>now?contract:null;
  }
  async function contract(kind,calendar,now=Date.now()){
    const params=new URLSearchParams({series_id:specs[kind].series,active:'true',closed:'false',order:'endDate',ascending:'true',limit:12});
    const events=await get('https://gamma-api.polymarket.com/events?'+params);
    if(!Array.isArray(events))throw Error('预测市场格式异常');
    return events.map(e=>normalizeEvent(e,kind,calendar,now)).filter(Boolean).sort((a,b)=>a.end-b.end)[0]||null;
  }
  async function fear(){
    const x=await get('https://api.alternative.me/fng/?limit=8');
    const history=(x.data||[]).map(r=>({value:number(r.value),time:Number(r.timestamp)*1000,label:r.value_classification}))
      .filter(x=>x.value!==null&&x.value>=0&&x.value<=100&&Number.isFinite(x.time)).sort((a,b)=>b.time-a.time);
    if(!history.length)throw Error('情绪指数缺失');
    return {history,at:Date.now()};
  }
  async function schedule(source){
    return RadarCalendar.parseFeed(await get(RadarCalendar.feedSources[source],'text'),source,Date.now());
  }
  // Model recent entries from hourly closes. The remaining bands are hypothetical, with no account-level position data.
  function scenarioBins(sample){
    const {bars,at}=sample, start=at-day, nt=12,np=18;
    const low=Math.min(...bars.map(c=>c.l))*.939,high=Math.max(...bars.map(c=>c.h))*1.061;
    const scale=p=>Math.max(0,Math.min(np-1,Math.floor((p-low)/(high-low)*np)));
    const cells=Array.from({length:np},()=>Array.from({length:nt},()=>({sum:0,long:0,short:0})));
    let bands=[];
    for(const c of bars){
      bands=bands.filter(b=>c.t-b.t<day && (b.s==='long'?c.l>b.p:c.h<b.p));
      for(const buffer of [.01,.03,.06]){
        bands.push({t:c.t,p:c.p*(1-buffer),s:'long',v:c.v/6},
          {t:c.t,p:c.p*(1+buffer),s:'short',v:c.v/6});
      }
      const step=(c.t-start)/(2*hour);
      if(step<1||step>nt||!Number.isInteger(step))continue;
      for(const b of bands){const cell=cells[scale(b.p)][step-1];cell[b.s]+=b.v;cell.sum+=b.v;}
    }
    return {cells,lo:low,hi:high,max:Math.max(...cells.flat().map(c=>c.sum)),start,end:at,price:bars.at(-1).p};
  }
  globalThis.RadarData={specs,contract,fear,schedule,scenarioBins,cutoff,normalizeEvent};
})();
