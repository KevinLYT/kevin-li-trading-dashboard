(() => {
  'use strict';
  const up='#5b9cff',down='#f07d77', lineColors={21:'#ffbc65',55:'#948bff',100:'#82d4f3',200:'#dedde5'};
  function create(host, series, rows, trades, settings, onRead, onPick) {
    const L=LightweightCharts;
    const chart=L.createChart(host,{
      autoSize:true, layout:{background:{color:'#11151c'},textColor:'#9ca7b9',fontSize:12,fontFamily:'Inter, Arial, sans-serif',
        panes:{separatorColor:'#303640',separatorHoverColor:'#506384',enableResize:false}},
      localization:{locale:I18n.locale},
      crosshair:{mode:L.CrosshairMode.Normal,vertLine:{color:'#818da0'},horzLine:{color:'#818da0'}},
      grid:{vertLines:{color:'#1d232e'},horzLines:{color:'#222833'}},
      rightPriceScale:{borderColor:'#29303c',scaleMargins:{top:.11,bottom:.20}},
      timeScale:{borderColor:'#29303c',timeVisible:series.frame!=='1D',secondsVisible:false,rightOffset:5,minBarSpacing:2},
      handleScroll:{vertTouchDrag:false}
    });
    const priceFormat={type:'price',precision:series.priceDigits,minMove:10**-series.priceDigits};
    const candles=chart.addSeries(L.CandlestickSeries,{upColor:up,downColor:down,wickUpColor:up,wickDownColor:down,
      borderVisible:false,priceFormat,priceLineWidth:1});
    candles.setData(rows.map(b=>({time:b.time,open:b.o,high:b.h,low:b.l,close:b.c})));
    const common={lastValueVisible:false,priceLineVisible:false,crosshairMarkerVisible:false,lineWidth:1};
    function line(get,color,extra={},pane=0){
      const layer=chart.addSeries(L.LineSeries,{...common,priceFormat,color,...extra},pane);
      layer.setData(rows.filter(r=>Number.isFinite(get(r))).map(r=>({
        time:r.time,value:get(r),...(pane===1 && r.rsi<=settings.low?{color:'#66b4ff'}:pane===1 && r.rsi>=settings.high?{color:'#ff8589'}:{})
      })));
      return layer;
    }
    for(const period of settings.ema)line(r=>r.ema[period],lineColors[period],{lineWidth:period===21?2:1});
    if(settings.range){
      line(r=>r.mid,'#92a8e7',{lineType:L.LineType.WithSteps});
      line(r=>r.ceiling,'#dc8a89',{lineStyle:L.LineStyle.Dashed});
      line(r=>r.floor,'#65aeff',{lineStyle:L.LineStyle.Dashed});
    }
    if(settings.channel)for(const side of ['upper','lower'])line(r=>r[side],'#74869f',{lineType:L.LineType.WithSteps,lineStyle:L.LineStyle.Dashed});
    if(settings.volume){
      const volume=chart.addSeries(L.HistogramSeries,{priceScaleId:'volume',priceFormat:{type:'volume'},lastValueVisible:false,priceLineVisible:false});
      volume.priceScale().applyOptions({scaleMargins:{top:.85,bottom:0}});
      volume.setData(rows.map(b=>({time:b.time,value:b.v,color:b.c>=b.o?'#305489':'#713f46'})));
    }
    if(settings.rsi){
      const rsi=line(r=>r.rsi,'#b196f5',{lineWidth:2,priceFormat:{type:'price',precision:1,minMove:.1},
        lastValueVisible:true,autoscaleInfoProvider:()=>({priceRange:{minValue:0,maxValue:100}})},1);
      for(const level of [settings.low,50,settings.high])rsi.createPriceLine({price:level,color:level===50?'#45495b':level<50?'#4877ad':'#97575d',lineStyle:L.LineStyle.Dashed,
        lineWidth:1,axisLabelVisible:false,title:''});
      rsi.priceScale().applyOptions({scaleMargins:{top:.04,bottom:.04}});
      if(settings.range && settings.signals){
        const tests=rows.filter(b=>b.closed && ((b.lowerTouch && b.rsi<=settings.low)||(b.upperTouch && b.rsi>=settings.high)));
        L.createSeriesMarkers(rsi,tests.map(b=>({time:b.time,position:'inBar',shape:'circle',size:.6,color:b.rsi<=settings.low?'#66b4ff':'#ff8589'})));
      }
      chart.panes()[0].setStretchFactor(3.6);
      chart.panes()[1].setStretchFactor(1);
    }
    const markers=trades.map(t=>({time:t.signal.time,position:'belowBar',color:'#f4c478',shape:'arrowUp',size:.8}));
    if(settings.strategy==='range') {
      for(const b of rows)if(b.closed && b.upperSignal && b.i>=199)markers.push({time:b.time,position:'aboveBar',color:down,shape:'arrowDown',size:.8});
      markers.sort((a,b)=>a.time-b.time);
    }
    const pins=settings.signals?L.createSeriesMarkers(candles,markers):null;
    let pinned;
    function highlight(i){
      pinned=rows[i];
      if(!pinned){pins?.setMarkers(markers);return;}
      const trade=trades.find(t=>t.index===i);
      const selected=markers.map(m=>m.time===pinned.time?{...m,size:1.4,text:I18n.english?'Signal':'触发'}:m);
      if(trade?.exitTime)selected.push({time:trade.exitTime/1000,position:'aboveBar',shape:'square',size:1,color:trade.net>0?up:down,text:I18n.english?'Exit':'退出'});
      pins?.setMarkers(selected.sort((a,b)=>a.time-b.time));
      onRead(pinned);
    }
    const index=new Map(rows.map(r=>[r.time,r]));
    chart.subscribeClick(p=>{
      if(!settings.signals || !markers.some(m=>m.time===p.time))return;
      const bar=index.get(p.time);
      if(bar)onPick(bar.i);
    });
    chart.subscribeCrosshairMove(p=>onRead(index.get(p.time) || pinned || rows.at(-1)));
    let priceLines=[];
    function levels(items){
      priceLines.forEach(l=>candles.removePriceLine(l));
      priceLines=items.map(({price,title,color})=>candles.createPriceLine({price,title,color,axisLabelVisible:true,lineWidth:1,lineStyle:L.LineStyle.Dashed}));
    }
    const scale=chart.timeScale();
    function latest(){
      highlight(-1);chart.clearCrosshairPosition();onRead(rows.at(-1));
      const count=Math.min(116,Math.max(38,Math.round(host.clientWidth/8)));
      scale.setVisibleLogicalRange({from:rows.length-count,to:rows.length+5});
    }
    function locate(index){
      highlight(index);
      const count=Math.min(72,Math.max(30,Math.round(host.clientWidth/10)));
      scale.setVisibleLogicalRange({from:index-Math.round(count*.62),to:index+Math.round(count*.38)});
      chart.setCrosshairPosition(rows[index].c,rows[index].time,candles);
      onRead(rows[index]);
    }
    latest();
    return {levels,latest,locate,highlight,range:()=>scale.getVisibleLogicalRange(),restore:r=>scale.setVisibleLogicalRange(r),destroy:()=>chart.remove()};
  }
  globalThis.TradeChart={create,lineColors};
})();
