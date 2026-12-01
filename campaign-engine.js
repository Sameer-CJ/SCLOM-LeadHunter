/* Daily buyer discovery campaigns for SCLOM and Bajwa Industries.
   All discovery runs through public Google-indexed pages; no private-platform scraping or auto-DMs. */
(() => {
  "use strict";
  const SERVICES = [
    ["Online Media Management", ["social media manager","social media management","manage social media"]],
    ["Digital Marketing", ["digital marketing","digital marketer","marketing campaign"]],
    ["Digital Direct Marketing", ["email marketing","lead generation","direct marketing"]],
    ["PDF Conversion", ["pdf conversion","pdf to word","word to pdf"]],
    ["Document Formatting", ["document formatting","word formatting","document editing"]],
    ["Copy Paste Tasks", ["copy paste tasks","copy and paste","data copying"]],
    ["Web Development", ["web developer","website development","build a website"]],
    ["Excel to PDF", ["excel to pdf","spreadsheet to pdf","convert xlsx to pdf"]],
    ["Web Design", ["web designer","website design","website redesign"]],
    ["Data Entry", ["data entry specialist","data entry","data processing"]],
    ["Microsoft Office", ["microsoft office","microsoft excel","microsoft word"]],
    ["Account Management", ["account manager","account management","manage accounts"]],
    ["Typing", ["typing services","document typing","transcription"]]
  ];
  const PLATFORMS = [
    {id:"linkedin",name:"LinkedIn",site:'site:linkedin.com/posts OR site:linkedin.com/feed/update'},
    {id:"facebook",name:"Facebook",site:"site:facebook.com"},
    {id:"instagram",name:"Instagram",site:"site:instagram.com"},
    {id:"tiktok",name:"TikTok",site:"site:tiktok.com"},
    {id:"google",name:"Google",site:""},
    {id:"emails",name:"Public Business Emails",site:""}
  ];
  const INTENT = '("looking to hire" OR "want to hire" OR "need to hire" OR "hiring a freelancer" OR "freelancer needed" OR "looking for an agency" OR "need an agency" OR "need someone to build" OR "need someone to design" OR "looking for a web designer" OR "looking for a web developer" OR "need a website" OR "website redesign needed" OR "looking for digital marketing help" OR "need social media manager" OR "need data entry help" OR "need a virtual assistant" OR "need document formatting" OR "need pdf conversion" OR "need excel help" OR "seeking a marketing agency" OR "request for proposal" OR "RFP for website" OR "any recommendations for a web designer" OR "anyone recommend a digital marketer" OR "looking for a freelancer" OR "need a freelancer" OR "want to outsource" OR "need lead generation")';
  const BUYER_EXCLUSIONS = '-"we offer" -"our services include" -"our portfolio" -"hire our team" -"we provide services" -"digital marketing agency services" -"web design agency" -"web development company" -"fabric supplier in" -"textile supplier in" -"we manufacture fabric" -"we supply fabric" -"we sell fabric" -"fabric collection" -"buy fabric online" -"wholesale fabric supplier"';
  const SCLOM_COUNTRIES = '("United States" OR "United Kingdom" OR USA OR UK OR Canada OR Australia OR Pakistan)';
  const COUNTRIES = '("Pakistan" OR Faisalabad OR Lahore OR Karachi OR Sialkot OR Gujranwala OR Multan OR Islamabad OR Rawalpindi OR Peshawar OR Quetta)';
  const BAJWA_TERMS = '("commercial knitting" OR "knitted fabric" OR "fabric dyeing" OR "fabric finishing" OR "ready to use fabric" OR "fleece fabric" OR "rib fabric" OR "single jersey" OR "interlock fabric" OR "garment manufacturing" OR "garment manufacturer" OR "fabric sourcing" OR "bulk fabric")';
  const BAJWA_INTENT = '("looking for fabric supplier" OR "need fabric supplier" OR "supplier required" OR "fabric required" OR "fabric requirement" OR "need knitted fabric" OR "bulk fabric order" OR "looking to source fabric" OR "fabric sourcing for garments" OR "fabric needed for hoodies" OR "fabric needed for sportswear" OR "garment factory fabric requirement" OR "garment manufacturer looking for fabric" OR "sourcing fabrics")';
  const BAJWA_EXCLUSIONS = '-"fabric supplier" -"textile supplier" -"fabric wholesaler" -"fabric exporter" -"we sell fabric" -"we supply fabric" -"our fabric collection" -"fabric for sale" -"buy fabric online" -"fabric shop" -"fabric store" -"knitted fabric manufacturer" -"dyeing services" -"fabric processing services" -"fabric mill" -"textile mill"';
  const clean = v => String(v || "").trim();
  const quote = s => '"' + String(s).replace(/"/g,"") + '"';
  function searchUrl(query) { return "https://www.google.com/search?q=" + encodeURIComponent(query); }
  function buildForService(service, platform, country = "Worldwide") {
    const row = SERVICES.find(item => item[0] === service);
    if (!row) throw new Error("Unknown SCLOM service.");
    const p = PLATFORMS.find(item => item.id === platform);
    if (!p) throw new Error("Unknown search channel.");
    const emailTerms = p.id === "emails" ? '("email" OR "contact us" OR "@gmail.com" OR "@outlook.com" OR "@yahoo.com")' : "";
    const countryTerms = country && country !== "Worldwide" ? "(" + quote(country) + ")" : SCLOM_COUNTRIES;
    const query = [p.site ? "(" + p.site + ")" : "", "(" + row[1].map(quote).join(" OR ") + ")", INTENT, countryTerms, emailTerms, BUYER_EXCLUSIONS, "-jobs -job -careers -vacancy -salary -resume -cv -apply -recruitment -internship -course -tutorial -training"].filter(Boolean).join(" ");
    return {businessType:"SCLOM",service,serviceTerms:row[1],platform:p.name,query,url:searchUrl(query),country:country || "Worldwide"};
  }
  function buildBajwa(platform) {
    const p = PLATFORMS.find(item => item.id === platform);
    if (!p) throw new Error("Unknown search channel.");
    const emailTerms = p.id === "emails" ? '("email" OR "contact us" OR "@gmail.com" OR "@outlook.com" OR "@yahoo.com")' : "";
    const query = [p.site ? "(" + p.site + ")" : "", BAJWA_TERMS, BAJWA_INTENT, COUNTRIES, '("100 GSM" OR "150 GSM" OR "200 GSM" OR "250 GSM" OR "300 GSM" OR "400 GSM" OR "500 GSM" OR "100-500 GSM" OR wholesale OR bulk)', emailTerms, BAJWA_EXCLUSIONS, "-jobs -job -careers -vacancy -salary -resume -cv -apply -recruitment -internship -course -tutorial"].filter(Boolean).join(" ");
    return {businessType:"BAJWA",service:"Fabric & Garments",platform:p.name,query,url:searchUrl(query),country:"Pakistan"};
  }
  function buildBajwaSearches() { return PLATFORMS.map(p => buildBajwa(p.id)); }
  function buildForAllServices(platform, country = "Worldwide") {
    const p = PLATFORMS.find(item => item.id === platform);
    if (!p) throw new Error("Unknown search channel.");
    const serviceMap = Object.fromEntries(SERVICES.map(([name,terms]) => [name,terms]));
    const serviceTerms = SERVICES.flatMap(([,terms]) => terms);
    const allTerms = "(" + serviceTerms.map(quote).join(" OR ") + ")";
    const emailTerms = p.id === "emails" ? '("email" OR "contact us" OR "@gmail.com" OR "@outlook.com" OR "@yahoo.com")' : "";
    const countryTerms = country && country !== "Worldwide" ? "(" + quote(country) + ")" : SCLOM_COUNTRIES;
    const query = [p.site ? "(" + p.site + ")" : "", allTerms, INTENT, countryTerms, emailTerms, BUYER_EXCLUSIONS, "-jobs -job -careers -vacancy -salary -resume -cv -apply -recruitment -internship -course -tutorial -training"].filter(Boolean).join(" ");
    return {businessType:"SCLOM",service:"Multiple SCLOM services",serviceTerms,serviceMap,platform:p.name,query,url:searchUrl(query),country:country || "Worldwide"};
  }
  function buildScLomSearches(country = "Worldwide") { return PLATFORMS.map(p => buildForAllServices(p.id, country)); }
  function buildDailyBatch(index=0, country="Worldwide") { return [...buildScLomSearches(country), ...buildBajwaSearches()]; }
  async function createTab(url) {
    return new Promise((resolve,reject) => chrome.tabs.create({url,active:false},tab => {
      if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
      else resolve(tab);
    }));
  }
  async function openSearches(searches) {
    const stored = await chrome.storage.local.get("sclom_campaign_tab_tasks");
    const tasks = Array.isArray(stored.sclom_campaign_tab_tasks) ? stored.sclom_campaign_tab_tasks : [];
    const opened = [];
    const failed = [];
    for (const item of searches) {
      try {
        const tab = await createTab(item.url);
        if (tab && Number.isInteger(tab.id)) {
          tasks.push({tabId:tab.id,businessType:item.businessType,service:item.service,serviceTerms:item.serviceTerms||[],serviceMap:item.serviceMap||{},platform:item.platform,country:item.country,createdAt:new Date().toISOString()});
          await chrome.storage.local.set({sclom_campaign_tab_tasks:tasks.slice(-100)});
          opened.push({tabId:tab.id,platform:item.platform,businessType:item.businessType,service:item.service});
        }
      } catch (error) { failed.push({platform:item.platform,error:String(error.message||error)}); }
    }
    await chrome.storage.local.set({sclom_campaign_tab_tasks:tasks.slice(-100)});
    return {opened,failed};
  }
  async function runScLomSearch(country = "Worldwide") {
    const result = await openSearches(buildScLomSearches(country));
    return {...result, total:PLATFORMS.length, businessType:"SCLOM"};
  }
  async function runBajwaSearch() {
    const result = await openSearches(buildBajwaSearches());
    return {...result, total:PLATFORMS.length, businessType:"BAJWA"};
  }
  async function runDailyCycle(country="Worldwide") {
    const data = await chrome.storage.local.get("sclom_daily_cycle_index");
    const index = Math.max(0,Number(data.sclom_daily_cycle_index)||0);
    const searches = buildDailyBatch(index, country);
    const result = await openSearches(searches);
    await chrome.storage.local.set({
      sclom_daily_cycle_index:index+1,
      sclom_daily_last_run:new Date().toISOString(),
      sclom_daily_last_summary:{opened:result.opened.length,failed:result.failed.length,scLomService:searches[0].service}
    });
    return {...result,scLomService:searches[0].service,total:searches.length};
  }
  async function enableDaily() {
    const now = new Date();
    const next = new Date(now);
    next.setHours(9,0,0,0);
    if (next.getTime() <= now.getTime()) next.setDate(next.getDate()+1);
    await chrome.alarms.create("sclom-daily-discovery",{when:next.getTime(),periodInMinutes:1440});
    await chrome.storage.local.set({sclom_daily_enabled:true,sclom_daily_next_run:next.toISOString()});
    return {success:true,nextRun:next.toISOString()};
  }
  async function disableDaily() {
    await chrome.alarms.clear("sclom-daily-discovery");
    await chrome.storage.local.set({sclom_daily_enabled:false,sclom_daily_next_run:""});
    return {success:true};
  }
  async function restoreDailySchedule() {
    const data = await chrome.storage.local.get("sclom_daily_enabled");
    if (data.sclom_daily_enabled) return enableDaily();
    return {success:true,disabled:true};
  }
  globalThis.SCLOM_CAMPAIGN_ENGINE = {
    services:()=>SERVICES.map(item=>item[0]),
    platforms:()=>PLATFORMS.map(item=>item.name),
    buildBajwaSearches,buildScLomSearches,buildDailyBatch,openSearches,runScLomSearch,runBajwaSearch,runDailyCycle,
    enableDaily,disableDaily,restoreDailySchedule
  };
})();