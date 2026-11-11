(()=>{
  const blsNov='https://www.bls.gov/schedule/2026/11_sched_list.htm',blsDec='https://www.bls.gov/schedule/2026/12_sched_list.htm',bea='https://www.bea.gov/news/schedule/full',fedNov='https://www.federalreserve.gov/newsevents/2026-november.htm',fedDec='https://www.federalreserve.gov/newsevents/2026-december.htm';
  const types={
    ppi:['美国 PPI','通胀','若上游价格涨幅超过预期，关注成本能否传导至核心 PCE，以及两年期美债收益率是否上行。若涨幅收窄，利率压力可能缓解。'],
    pce:['美国 PCE 物价指数','通胀','重点看核心环比。高于预期可能抬高紧缩定价，低于预期可能支持久期较长的成长股。同步核对个人支出是否走弱。'],
    gdp:['美国实际 GDP','增长','区分消费、投资与库存的贡献。向上修订可能改善盈利预期，也可能减少宽松空间；向下修订时关注增长风险。'],
    jolts:['美国 JOLTS 职位空缺','就业','空缺回落可能指向招聘降温，需结合离职率与非农验证。就业需求反弹可能支撑短端利率。'],
    nfp:['美国非农就业报告','就业','就业与时薪同时超预期时，留意美元和两年期收益率上行。就业降温可能支持降息预期；若失业率急升，衰退担忧也可能压低风险资产。'],
    cpi:['美国 CPI','通胀','比较核心环比与市场预期。意外偏热时观察短债收益率与美元，若同时走高，高估值股票和高波动币可能承压；偏冷时反向观察。'],
    minutes:['美联储会议纪要','央行','重点读投票分歧、对通胀的判断及调整利率的条件。纪要反映上次会议观点，解读时需结合此后公布的数据。'],
    fed:['美联储利率决议','央行','比较实际调整幅度、点阵图（如发布）与会前定价。即使如期加息，若未来路径温和，市场仍可能反向波动。'],
    presser:['美联储主席记者会','央行','对比主席措辞与刚发布的声明，关注仍需哪些就业或通胀证据。短端收益率和美元的反应可用于验证解读。'],
    ecb:['欧洲央行利率决议','央行','若存款便利利率意外上调，观察欧元、欧债收益率及跨市场风险偏好。经济前景和后续政策指引可能抵消当次决议影响。'],
    boe:['英国央行利率决议','央行','关注银行利率、投票分布及服务通胀措辞。英镑与英国短债可能先反应，美股及加密资产的传导取决于全球利率是否共振。'],
    boj:['日本央行利率决议','央行','若意外收紧，关注日元升值与融资套利仓位的减持压力。若决议符合预期，记者会对下一步的指引可能主导反应。'],
    fiscal:['美国临时拨款期限','政治','若国会和总统及时完成续拨，短期关门风险下降；若资金中断，部分联邦服务与经济数据发布时间可能受影响。'],
    election:['美国国会中期选举','政治','席位格局会影响预算、税收和监管立法的推进。选举日后仍需区分计票、州级认证与实际通过的政策。']
  };
  const rows=[
    ['election','2026-11-03','美国联邦选举日','https://www.fec.gov/resources/cms-content/documents/2026pdates.pdf','','America/New_York'],
    ['nfp','2026-11-06T13:30Z','10 月就业','https://www.bls.gov/news.release/archives/empsit_11062026.htm','本次初值新增 16.5 万，失业率 4.1%'],
    ['cpi','2026-11-10T13:30Z','10 月通胀','https://www.bls.gov/news.release/archives/cpi_11102026.htm','本次 CPI 环比 +0.4%，核心环比 +0.3%'],
    ['ppi','2026-11-13T13:30Z','10 月生产者价格',blsNov,'9 月最终需求 PPI 环比 +1.3%'],
    ['minutes','2026-11-18T19:00Z','10 月 27–28 日会议',fedNov],
    ['pce','2026-11-25T13:30Z','10 月个人收入与支出',bea,'9 月总体环比 +0.5%，核心环比 +0.3%'],
    ['gdp','2026-11-25T13:30Z','第三季度第二次估算',bea],
    ['jolts','2026-12-01T15:00Z','10 月职位空缺',blsDec],
    ['nfp','2026-12-04T13:30Z','11 月就业',blsDec,'10 月非农初值 +16.5 万，失业率 4.1%'],
    ['fed','2026-12-09T19:00Z','12 月会议 · 含经济预测',fedDec,'10 月决议后目标区间 3.75%–4.00%'],
    ['presser','2026-12-09T19:30Z','12 月会议',fedDec],
    ['cpi','2026-12-10T13:30Z','11 月通胀',blsDec,'10 月 CPI 环比 +0.4%，核心环比 +0.3%'],
    ['fiscal','2026-12-11','现行临时拨款法 · 可因提前立法改变','https://www.govinfo.gov/content/pkg/PLAW-119publ103/html/PLAW-119publ103.htm','','America/New_York'],
    ['ppi','2026-12-15T13:30Z','11 月生产者价格',blsDec],
    ['boe','2026-12-17T12:00Z','12 月会议','https://www.bankofengland.co.uk/monetary-policy-summary-and-minutes/2026/december-2026','11 月决议后银行利率 4.00%'],
    ['ecb','2026-12-17T13:15Z','12 月会议','https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html','10 月决议后存款便利利率 2.50%'],
    ['boj','2026-12-18','12 月 17–18 日会议 · 东京当地日期','https://www.boj.or.jp/en/mopo/mpmsche_minu/','10 月决议后隔夜利率目标约 1.25%','Asia/Tokyo'],
    ['minutes','2026-12-30T19:00Z','12 月 8–9 日会议',fedDec]
  ];
  for(const day of ['01-27','03-17','04-28','06-16','07-28','09-15','10-27','12-08']){
    rows.push(['fed','2027-'+day,'议息会议末日 · 暂定日程','https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm','','America/New_York']);
  }
  const base=rows.map(([type,when,period,url,prior='',zone=''])=>({type,when,period,url,prior,zone}));
  const feedSources={bea:'https://www.bea.gov/news/schedule/ics/online-calendar-subscription.ics',bls:'https://www.bls.gov/schedule/news_release/bls.ics'};
  const localDay=(now,zone='America/New_York')=>new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
  function upcoming(e,now=Date.now()) {return e.zone ? localDay(now,e.zone)<=e.when : Date.parse(e.when)>now;}
  // VALUE=DATE-TIME in BEA is UTC. BLS can use local wall time with an explicit TZID.
  function instant(value,key) {
    const m=value.match(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)(Z?)$/);if(!m)return null;
    const utc=Date.UTC(+m[1],m[2]-1,+m[3],+m[4],+m[5],+m[6]);
    if(m[7])return new Date(utc).toISOString();
    if(!/America\/New_York|US\/Eastern/i.test(key))return null;
    const offset=new Intl.DateTimeFormat('en',{timeZone:'America/New_York',timeZoneName:'shortOffset'}).formatToParts(utc).find(p=>p.type==='timeZoneName')?.value.match(/GMT([+-]\d+)/);
    return offset?new Date(utc-Number(offset[1])*3600000).toISOString():null;
  }
  function parseFeed(raw,source,now) {
    const items=[];
    for(const block of raw.replace(/\r?\n[ \t]/g,'').split('BEGIN:VEVENT').slice(1)){
      if(/^STATUS:CANCELLED/m.test(block))continue;
      const summary=block.match(/^SUMMARY[^:]*:(.+)$/m)?.[1].trim().replace(/\\,/g,',');
      const dt=block.match(/^(DTSTART[^:]*):([^\r\n]+)/m);if(!summary||!dt)continue;
      const when=instant(dt[2].trim(),dt[1]);if(!when||Date.parse(when)<now-35*86400000)continue;
      const pair=[['pce',/^Personal Income and Outlays\b/i],['gdp',/^Gross Domestic Product[, ]/i],['nfp',/^Employment Situation\b/i],
        ['cpi',/^Consumer Price Index\b/i],['ppi',/^Producer Price Index\b/i],['jolts',/^Job Openings and Labor Turnover Survey\b/i]].find(([,re])=>re.test(summary));
      if(!pair)continue;
      items.push({type:pair[0],when,period:summary,url:source==='bea'?bea:feedSources.bls,prior:'',zone:''});
    }
    return items;
  }
  function merge(feeds) {
    const list=base.map(e=>({...e}));
    for(const e of Object.values(feeds).flat()){
      if(!types[e.type]||!Number.isFinite(Date.parse(e.when)))continue;
      const exact=list.find(x=>x.type===e.type&&Date.parse(e.when)===Date.parse(x.when));
      if(exact)continue;
      // One monthly release per reference period; match the reference month before replacing a revised date.
      const months='January February March April May June July August September October November December'.split(' ');
      const mo=months.findIndex(m=>new RegExp('\\b'+m+'\\b','i').test(e.period));
      const old=mo>=0?list.find(x=>x.type===e.type&&x.when.slice(0,4)===e.when.slice(0,4)&&x.period.startsWith((mo+1)+' 月')):null;
      if(old){old.when=e.when;old.url=e.url;}else list.push(e);
    }
    return list.sort((a,b)=>Date.parse(a.when)-Date.parse(b.when));
  }
  globalThis.RadarCalendar={types,base,upcoming,localDay,parseFeed,merge,feedSources,verified:'2026-11-11'};
})();
