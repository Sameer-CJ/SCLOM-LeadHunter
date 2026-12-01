/* Scans only visible public result cards on the opened search page. */
(() => {
  "use strict";
  if (globalThis.__SCLOM_CAMPAIGN_CONTENT__) return;
  globalThis.__SCLOM_CAMPAIGN_CONTENT__ = true;
  const norm = s => String(s||"").replace(/\\s+/g," ").trim();
  const strong = ["looking for","need a","need someone","need help","hiring","want to hire","seeking","require a","supplier required","need supplier","fabric required","fabric requirement","bulk fabric","looking for fabric","garment manufacturer"];
  const weak = ["course","tutorial","training","how to make","how to become","free download"];
  function extract(task={}) {
    const host=location.hostname.toLowerCase();
    const isGoogle=host==="google.com"||host.endsWith(".google.com");
    const selectors=isGoogle?[".MjjYud","div.g","[data-sokoban-container]"]:["article",'[role="article"]','.feed-shared-update-v2','[data-testid*="post"]','[data-e2e*="recommend"]'];
    const nodes=new Set();
    selectors.forEach(sel=>document.querySelectorAll(sel).forEach(n=>{if(norm(n.innerText).length>60)nodes.add(n);}));
    const out=[];
    for(const node of nodes){
      const text=norm(node.innerText).slice(0,3500);
      const lower=text.toLowerCase();
      if(!strong.some(term=>lower.includes(term))||weak.some(term=>lower.includes(term)))continue;
      const isBajwa=task.businessType==="BAJWA";
      const terms=isBajwa
        ? ["knitting","knitted fabric","dyeing","finishing","ready to use fabric","fleece","rib fabric","single jersey","interlock","garment manufacturing","fabric supplier","fabric sourcing","bulk fabric"]
        : (Array.isArray(task.serviceTerms)?task.serviceTerms:[task.service||""]).map(x=>String(x).toLowerCase());
      if(!terms.some(term=>lower.includes(term)))continue;
      if(isBajwa&&!/(pakistan|faisalabad|lahore|karachi|sialkot|gujranwala|multan|islamabad|rawalpindi|peshawar|quetta|pakistani|pk)/i.test(text))continue;
      const links=[...node.querySelectorAll("a[href]")].map(a=>a.href).filter(h=>/^https?:/i.test(h));
      const sourceUrl=links.find(h=>!h.includes("google.com/search"))||location.href;
      const email=(text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}/i)||[])[0]||"";
      const website=links.find(h=>{try{const u=new URL(h);return !/(google|linkedin|facebook|instagram|tiktok)\\.com$/i.test(u.hostname)}catch{return false}})||"";
      const heading=node.querySelector("h1,h2,h3,[role=heading]");
      const business=norm(heading?.innerText)||norm(node.querySelector("cite")?.innerText)||"Public prospect";
      out.push({business,website,email,requirement:text,text,sourceUrl,source:task.platform||"Google",platform:task.platform||"Google",country:isBajwa?"Pakistan":"Unknown",businessType:task.businessType||"SCLOM",service:task.service||"Fabric & Garments",services:[task.service||"Fabric & Garments"],status:"Needs Review",createdAt:new Date().toISOString()});
      if(out.length>=30)break;
    }
    return out;
  }
  chrome.runtime.onMessage.addListener((request,sender,sendResponse)=>{
    if(request?.type!=="SCLOM_AUTO_COLLECT_PAGE")return;
    try{sendResponse({success:true,candidates:extract(request.task||{})});}
    catch(e){sendResponse({success:false,error:e.message||"Public page scan failed."});}
    return true;
  });
})();