export const Venues=(()=>{
  const hour=3600000,day=24*hour;
  const products={BTC:['BIP',.01],ETH:['ETP',.1],SOL:['SLP',5],XRP:['XPP',500],DOGE:['DOP',5000]};
  async function response(url){const res=await fetch(url,{signal:AbortSignal.timeout(9500)});if(!res.ok)throw Error('公开来源 HTTP '+res.status);return res;}
  const json=async url=>(await response(url)).json();
  function validate(ticker,venue){if(!Object.hasOwn(products,ticker)||!['binance','coinbase'].includes(venue))throw Error('未知市场');}
  async function book(t,v){
    validate(t,v);
    const bin=v==='binance',url=bin?`https://data-api.binance.vision/api/v3/depth?symbol=${t}USDT&limit=100`:`https://api.exchange.coinbase.com/products/${t}-USD/book?level=2`;
    const x=await json(url);
    const clean=(levels,dir)=>(levels||[]).map(([p,q])=>[Number(p),Number(q)]).filter(([p,q])=>p>0&&q>0&&Number.isFinite(p*q)).sort((a,b)=>dir*(a[0]-b[0])).slice(0,100);
    const asks=clean(x.asks,1),bids=clean(x.bids,-1);
    if(!asks.length||!bids.length||bids[0][0]>asks[0][0])throw Error('盘口不完整');
    return {bids,asks,at:Date.parse(x.time)||Date.now(),quote:bin?'USDT':'USD',pair:t+(bin?'/USDT':'/USD'),url};
  }
  async function candles(t,v){
    validate(t,v);
    const bin=v==='binance',now=Date.now(),start=Math.floor(now/hour)*hour-95*hour;
    const url=bin?`https://data-api.binance.vision/api/v3/klines?symbol=${t}USDT&interval=1h&limit=96`:
      `https://api.exchange.coinbase.com/products/${t}-USD/candles?`+new URLSearchParams({granularity:3600,start:new Date(start).toISOString(),end:new Date(now).toISOString()});
    const raw=await json(url);
    if(!Array.isArray(raw))throw Error('K 线格式异常');
    const mapped=raw.map(c=>bin?{t:+c[0]+hour,o:+c[1],h:+c[2],l:+c[3],p:+c[4],volume:+c[5]}:
      {t:+c[0]*1000+hour,o:+c[3],h:+c[2],l:+c[1],p:+c[4],volume:+c[5]});
    const bars=[...new Map(mapped.filter(c=>Object.values(c).every(Number.isFinite)&&c.t>start&&c.t-hour<=now&&c.l>0&&c.h>=Math.max(c.o,c.p)&&c.l<=Math.min(c.o,c.p)&&c.volume>=0).map(c=>[c.t,c])).values()].sort((a,b)=>a.t-b.t).slice(-96);
    if(bars.length<24)throw Error('K 线不足');
    return {bars,at:now,quote:bin?'USDT':'USD',pair:t+(bin?'/USDT':'/USD'),url,source:bin?'Binance 现货小时线':'Coinbase 现货小时线'};
  }
  async function coinbase(t){
    const [root,size]=products[t],id=root+'-20DEC30-CDE',base='https://api.coinbase.com/api/v3/brokerage/market/products/'+id;
    const end=Math.floor(Date.now()/1000);
    const [cs,meta]=await Promise.all([json(base+'/candles?'+new URLSearchParams({start:end-80*3600,end,granularity:'ONE_HOUR'})),json(base)]);
    const info=meta.future_product_details;
    if(meta.product_id!==id||info?.contract_root_unit!==t||Number(info.contract_size)!==size)throw Error('合约规格变更');
    const bars=cs.candles.map(c=>({t:(Number(c.start)+3600)*1000,h:+c.high,l:+c.low,p:+c.close,v:+c.volume*size*+c.close}));
    const num=n=>n==null||n===''||!Number.isFinite(+n)?null:+n;
    return {bars,label:'Coinbase Derivatives · '+id,source:'Coinbase 合约小时线',url:'https://help.coinbase.com/en/derivatives/perpetual-style-futures/contract-specifications',
      rate:num(info.funding_rate),oi:num(info.open_interest)!=null?+info.open_interest*size:null,rateHours:parseFloat(info.funding_interval)/3600||null,quote:'USD',metaAt:Date.now()};
  }
  async function unzip(buffer){
    const bytes=new Uint8Array(buffer),v=new DataView(buffer);
    if(bytes.length<40||v.getUint32(0,true)!==0x04034b50)throw Error('无效归档');
    let e=bytes.length-22;
    while(e>=0&&v.getUint32(e,true)!==0x06054b50)e--;
    if(e<0)throw Error('缺少归档目录');
    const central=v.getUint32(e+16,true),len=v.getUint32(central+20,true),size=v.getUint32(central+24,true);
    if(size>3e6||v.getUint32(central,true)!==0x02014b50)throw Error('归档格式异常');
    const start=30+v.getUint16(26,true)+v.getUint16(28,true),compressed=bytes.slice(start,start+len),codec=v.getUint16(8,true);
    if(codec===0)return new TextDecoder().decode(compressed);
    if(codec!==8)throw Error('不支持的归档格式');
    return new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  }
  const binRow=c=>({t:+c[0]+hour,h:+c[2],l:+c[3],p:+c[4],v:+c[7]});
  async function archive(t){
    const pair=t+'USDT',today=Math.floor(Date.now()/day)*day;
    const days=await Promise.allSettled([1,2,3,4].map(async n=>{
      const d=new Date(today-n*day).toISOString().slice(0,10);
      const path=`https://data.binance.vision/data/futures/um/daily/klines/${pair}/1h/${pair}-1h-${d}.zip`;
      return (await unzip(await (await response(path)).arrayBuffer())).trim().split(/\r?\n/).map(line=>line.split(',')).map(binRow);
    }));
    return {bars:days.flatMap(r=>r.status==='fulfilled'?r.value:[]),label:'Binance USDⓈ-M · '+pair,source:'Binance 官方日档',quote:'USDT',url:'https://data.binance.vision/?prefix=data/futures/um/daily/klines/'+pair+'/1h/'};
  }
  function normalize(m){
    const bars=[...new Map(m.bars.filter(c=>c.t<=Date.now()&&c.t>0&&c.h>=c.p&&c.p>=c.l&&c.l>0&&c.v>=0&&Number.isFinite(c.v)).map(c=>[c.t,c])).values()].sort((a,b)=>a.t-b.t).slice(-72);
    if(bars.length<48||bars.at(-1).t-bars[0].t>85*hour)throw Error('可核验小时线不足');
    return {...m,bars,at:bars.at(-1).t};
  }
  async function model(t,v){validate(t,v);return normalize(await(v==='binance'?archive(t):coinbase(t)));}
  return {products,book,model,candles};
})();
