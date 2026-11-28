(()=>{
  'use strict';
  const query=new URLSearchParams(location.search).get('lang');
  let saved=null;
  try{saved=localStorage.getItem('ml-language');}catch{}
  const lang=['en','zh'].includes(query)?query:saved==='en'?'en':'zh';
  const english=lang==='en';
  const dictionary=new Map(),patterns=[];
  let phrases=[];
  const escape=s=>s.replace(/[.*+?^$()|[\]\\]/g,'\\$&');
  function add(messages){
    for(const [original,translated] of Object.entries(messages)){
      if(/\{\d+\}/.test(original)){
        const indexes=[];
        const source=original.split(/(\{\d+\})/).map(part=>{
          if(!/^\{\d+\}$/.test(part))return escape(part);
          indexes.push(part.slice(1,-1));
          return '([^。]*?)';
        }).join('');
        patterns.push({regex:new RegExp('^'+source+'$'),indexes,translated,specificity:original.replace(/\{\d+\}/g,'').length});
      }else dictionary.set(original,translated);
    }
    patterns.sort((a,b)=>b.specificity-a.specificity);
    phrases=[...dictionary].sort((a,b)=>b[0].length-a[0].length);
  }
  function t(value){
    const raw=String(value??'');
    if(!english||!/[\u3400-\u9fff。，；「」]/.test(raw))return raw;
    const normalized=raw.trim().replace(/\s+/g,' ');
    if(dictionary.has(normalized))return raw.replace(raw.trim(),dictionary.get(normalized));
    for(const {regex,indexes,translated} of patterns){
      const match=normalized.match(regex);if(!match)continue;
      const values=Object.fromEntries(indexes.map((key,i)=>[key,t(match[i+1])]));
      return raw.replace(raw.trim(),translated.replace(/\{(\d+)\}/g,(_,key)=>values[key]));
    }
    if(normalized.includes('、'))return normalized.split('、').map(t).join(', ');
    if(normalized.split('。').filter(Boolean).length>1)return normalized.split(/(?<=。)/).map(part=>t(part.trim())).join(' ');
    // Short labels may share a text node with a date, a number or a punctuation mark.
    let result=raw;
    for(const [source,target] of phrases){
      if(result.includes(source))result=result.split(source).join(target);
    }
    return result;
  }
  function localize(root){
    if(!english||!root)return;
    const elements=root.nodeType===1?[root,...root.querySelectorAll('*')]:[...root.querySelectorAll('*')];
    for(const element of elements){
      if(element.closest('[data-i18n-ignore]')||['SCRIPT','STYLE','TEXTAREA'].includes(element.tagName))continue;
      // Keep option values stable even when a source option has no explicit value.
      if(element.tagName==='OPTION'&&!element.hasAttribute('value'))element.value=element.textContent;
      for(const attribute of ['title','aria-label','placeholder','alt']){
        if(element.hasAttribute(attribute))element.setAttribute(attribute,t(element.getAttribute(attribute)));
      }
      for(const node of element.childNodes){
        if(node.nodeType===3)node.nodeValue=t(node.nodeValue);
      }
    }
  }
  function setHTML(element,value){element.innerHTML=value;localize(element);}
  function setText(element,value){element.textContent=t(value);}
  function start(){
    document.documentElement.lang=english?'en':'zh-CN';
    document.title=t(document.title);
    const description=document.querySelector('meta[name="description"]');
    if(description)description.content=t(description.content);
    localize(document.body);
    const switcher=document.getElementById('language-switch');
    switcher.value=lang;
    switcher.addEventListener('change',()=>{
      const next=switcher.value;
      try{localStorage.setItem('ml-language',next);}catch{}
      const url=new URL(location.href);url.searchParams.set('lang',next);
      location.assign(url.href);
    });
    try{localStorage.setItem('ml-language',lang);}catch{}
  }
  globalThis.I18n={lang,english,locale:english?'en-US':'zh-CN',add,t,localize,setHTML,setText};
  document.addEventListener('DOMContentLoaded',start,{once:true});
})();
