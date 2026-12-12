export default {
  async fetch(request,env,ctx){
    const url=new URL(request.url);
    if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
    if(url.pathname.startsWith('/api/study/')){
      const [, , ,ticker,frame,...extra]=url.pathname.split('/');
      if(extra.length || !Spot.pairs.includes(ticker) || !Object.hasOwn(Spot.intervals,frame))return new Response('Unknown market',{status:404});
      const cache=globalThis.caches?.default, key=new Request(url.origin+url.pathname);
      const hit=await cache?.match(key);
      if(hit)return hit;
      try{
        const seed=frame==='1D'?JSON.parse(assets['/desk-bars.json'][0])[ticker+'-'+frame].bars:[];
        const result=await Spot.load(ticker,frame,seed);
        const reply=Response.json(result,{headers:{'Cache-Control':'public, max-age=30'}});
        if(cache)ctx.waitUntil(cache.put(key,reply.clone()));
        return reply;
      }catch{
        return Response.json({error:'Unavailable market data'},{status:503,headers:{'Cache-Control':'no-store'}});
      }
    }
    if(url.pathname.startsWith('/api/venue/')){
      const [, , ,venue,ticker,kind,...extra]=url.pathname.split('/');
      if(extra.length||!['binance','coinbase'].includes(venue)||!Object.hasOwn(Venues.products,ticker)||!['book','model','candles'].includes(kind))return new Response('Unknown market',{status:404});
      const cache=globalThis.caches?.default,key=new Request(url.origin+url.pathname);
      const cached=await cache?.match(key);
      if(cached)return cached;
      try{
        const result=await Venues[kind](ticker,venue);
        const ttl=kind==='book'?15:kind==='candles'?60:600;
        const reply=Response.json(result,{headers:{'Cache-Control':'public, max-age='+ttl}});
        if(cache)ctx.waitUntil(cache.put(key,reply.clone()));
        return reply;
      }catch{return Response.json({error:'该来源暂时无法更新'},{status:503,headers:{'Cache-Control':'no-store'}});}
    }
    const path=url.pathname==='/'?'/index.html':url.pathname;
    if(!Object.hasOwn(assets,path))return new Response('Not found',{status:404});
    const [body,type]=assets[path];
    return new Response(request.method==='HEAD'?null:body,{headers:{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'}});
  }
};
