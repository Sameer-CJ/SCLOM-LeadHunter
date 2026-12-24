import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const TAVILY_API_KEY = Deno.env.get("TAVILY_API_KEY") || "";
const SCHEDULER_SECRET = Deno.env.get("SCHEDULER_SECRET") || "";
const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const countryNames = [
  "Pakistan","Bangladesh","India","Sri Lanka","Nepal","United States","USA","Canada",
  "United Kingdom","UK","Ireland","Germany","France","Italy","Spain","Netherlands",
  "Belgium","Poland","Portugal","Turkey","United Arab Emirates","UAE","Saudi Arabia",
  "Qatar","Kuwait","Oman","Bahrain","Australia","New Zealand","Japan","South Korea",
  "China","Malaysia","Indonesia","Thailand","Vietnam","Singapore","South Africa",
  "Egypt","Nigeria","Kenya","Morocco","Brazil","Mexico","Chile","Argentina"
];
const intent = [
  '"looking for"','"need a"','"seeking"','"any recommendations"','"need help with"',
  '"my business"','"our business"','"my company"','"our company"','"small business"'
];
const excluded = [
  "we provide","our services","service provider","hire our team",
  "we are a textile manufacturer","we manufacture","we supply","manufacturer of","exporter of",
  "our fabric collection","our products"
];
// Employment and recruitment content is never a valid SCLOM prospect.
const jobExclusions = [
  "job vacancy","job vacancies","jobs in","job opening","job openings","career opportunity",
  "career opportunities","apply for this job","apply now","walk in interview","walk-in interview",
  "government job","govt job","public sector job","private job","private sector job",
  "salary package","employment opportunity","full time position","part time position",
  "vacancy available","vacancies available","recruitment drive","job alert","job post",
  "we are hiring","urgent hiring","staff required","employee required","candidates required",
  "send your cv","submit your cv","resume required","job description","internship opportunity"
];
const sclomTargets = [
  {service:"Business Promotion & Digital Marketing",kind:"priority",query:'("I need to promote my business" OR "looking for someone to promote my business" OR "need help growing my business" OR "looking for a marketing agency" OR "need digital marketing for my company" OR "how can I promote my small business")',keywords:["promote my business","business promotion","grow my business","marketing agency","digital marketing for my business","promote my company","business marketing"],intent:["looking for","need","seeking","help","recommend","my business","our business","my company"]},
  {service:"LeadHunter – Leads & Customer Acquisition",kind:"priority",query:'("I need leads for my business" OR "looking for qualified leads" OR "need customers for my business" OR "looking for B2B leads" OR "need customer acquisition" OR "how to get more clients for my business" OR "looking for lead generation service")',keywords:["need leads for my business","qualified leads","b2b leads","lead generation","customer acquisition","get more clients","find customers","leads for my company"],intent:["looking for","need","seeking","my business","our business","my company","customers","clients"]},
  {service:"Social Media Management",kind:"service",query:'("I need someone to manage my social media" OR "looking for social media management for my business" OR "need help with Instagram and Facebook page" OR "seeking social media manager for my brand")',keywords:["social media management","manage my social media","social media manager","instagram page","facebook page"],intent:["looking for","need","seeking","my business","my brand","my company","help"]},
  {service:"Advertising & Paid Campaigns",kind:"service",query:'("need Facebook ads for my business" OR "looking for Google Ads expert for my company" OR "need someone to run Instagram ads" OR "seeking paid ads manager for my brand")',keywords:["facebook ads","google ads","instagram ads","paid ads","ad campaigns","advertising"],intent:["need","looking for","seeking","my business","my company","my brand","help"]},
  {service:"Brand & Product Promotion",kind:"service",query:'("need product promotion for my business" OR "looking for brand promotion" OR "want to promote my products online" OR "need help marketing my product")',keywords:["brand promotion","product promotion","promote my products","brand awareness","market my product"],intent:["looking for","need","seeking","my business","my products","my brand","help"]},
  {service:"Web Design",kind:"service",query:'("need a website for my business" OR "looking for website designer for my company" OR "need website redesign for my business")',keywords:["web design","website design","website redesign","website designer"],intent:["looking for","need","my business","my company","my brand","seeking"]},
  {service:"Web Development",kind:"service",query:'("need website development for my business" OR "looking for web developer for my company" OR "need an ecommerce website")',keywords:["web development","website development","web developer","ecommerce website"],intent:["looking for","need","my business","my company","my store","seeking"]},
  {service:"Data Entry",kind:"service",query:'("need data entry services for my business" OR "looking for data entry support for my company" OR "need product data uploaded to my store")',keywords:["data entry","data processing","product data upload","data management"],intent:["looking for","need","my business","my company","my store","seeking"]},
  {service:"Medical Billing",kind:"service",query:'("need medical billing services for my clinic" OR "looking for medical billing company" OR "need revenue cycle management services")',keywords:["medical billing","medical biller","revenue cycle management","rcm services"],intent:["looking for","need","my clinic","our clinic","my practice","seeking"]},
  {service:"PDF Conversion & Document Formatting",kind:"service",query:'("need PDF conversion service" OR "looking for document formatting help" OR "need documents converted to PDF for my business")',keywords:["pdf conversion","document formatting","convert documents","excel to pdf"],intent:["looking for","need","my business","my company","help"]},
  {service:"Copy Paste, Typing & Microsoft Office",kind:"service",query:'("need typing services" OR "looking for Excel data formatting service" OR "need MS Office document work done" OR "need copy paste data service")',keywords:["typing service","excel formatting","ms office services","copy paste service","word document formatting"],intent:["looking for","need","my business","my company","help","service"]},
  {service:"Account & Online Media Management",kind:"service",query:'("need account management services for my business" OR "looking for online media management" OR "need help managing business accounts")',keywords:["account management","online media management","manage business accounts","media management"],intent:["looking for","need","my business","my company","help"]}
];
const bajwaTerms = [
  "fleece fabric","fleece knit fabric","rib fabric","rib knit fabric",
  "single jersey fabric","interlock fabric","knitted fabric","100 GSM fabric",
  "200 GSM fabric","300 GSM fabric","400 GSM fabric","500 GSM fabric",
  "hoodie fabric","garment fabric","fabric dyeing and finishing",
  "ready to use knitted fabric","commercial knitting"
];
const channels = [
  { platform:"LinkedIn", domains:["linkedin.com"] },
  { platform:"Facebook", domains:["facebook.com"] },
  { platform:"TikTok", domains:["tiktok.com"] },
  { platform:"Instagram", domains:["instagram.com"] },
  { platform:"Google", domains:[] },
  { platform:"Email", domains:[] }
];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type":"application/json" } });
}
function clean(value: string, max = 3000) {
  return String(value || "").replace(/\s+/g," ").trim().slice(0,max);
}
function validHttpUrl(value: string) {
  try { const u = new URL(value); return ["http:","https:"].includes(u.protocol) ? u.href : ""; }
  catch { return ""; }
}
function matchesPlatformUrl(value: string, platform: string) {
  const domains: Record<string,string> = {
    Facebook:"facebook.com",
    TikTok:"tiktok.com",
    Instagram:"instagram.com"
  };
  const expected = domains[platform];
  if (!expected) return false;
  try {
    const host = new URL(value).hostname.toLowerCase().replace(/^www\./,"");
    return host === expected || host.endsWith("."+expected);
  } catch { return false; }
}
function canonicalUrl(value: string) {
  try {
    const u = new URL(value);
    if (!["http:","https:"].includes(u.protocol)) return "";
    const host = u.hostname.toLowerCase().replace(/^www\./,"");
    const path = u.pathname.replace(/\/+$/,"").toLowerCase();
    return host + path;
  } catch { return ""; }
}
function normalizeIdentity(value: string) {
  return clean(value,300).normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
    .toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
}
function extractEmail(text: string) {
  const found = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  return found ? found[0].toLowerCase() : "";
}
function isBuyerSnippet(text: string) {
  const s = text.toLowerCase();
  return intent.some(term => s.includes(term.replaceAll('"',""))) ||
    ["looking for","need help","need someone","seeking","recommend","requirement",
     "in search of","anyone who can","sourcing","procurement","buyer","bulk order"].some(term => s.includes(term));
}
function detectCountry(text: string, sourceUrl: string) {
  const normalized = ' ' + text.toLowerCase().replace(/[^a-z0-9]+/g,' ') + ' ';
  const match = countryNames.find(country => {
    const candidate = ' ' + country.toLowerCase().replace(/[^a-z0-9]+/g,' ') + ' ';
    return normalized.includes(candidate);
  });
  if (match) return match;
  try { if (new URL(sourceUrl).hostname.toLowerCase().endsWith('.pk')) return 'Pakistan'; } catch {}
  return 'Not specified';
}
function isSeller(text: string) {
  const s = text.toLowerCase();
  return excluded.some(term => s.includes(term));
}
async function fingerprint(value: string) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256",bytes);
  return Array.from(new Uint8Array(digest)).map(x => x.toString(16).padStart(2,"0")).join("");
}
function identityKeys(lead: Record<string, any>) {
  const keys = new Set<string>();
  const email = String(lead.email || "").trim().toLowerCase();
  const source = canonicalUrl(String(lead.source_url || ""));
  const website = canonicalUrl(String(lead.website || ""));
  const name = normalizeIdentity(String(lead.business_name || ""));
  if (email) keys.add("email:"+email);
  if (source) keys.add("source:"+source);
  if (website) keys.add("website:"+website);
  if (name.length >= 5) keys.add("name:"+name);
  return keys;
}
async function loadExistingKeys(workspace: string) {
  const keys = new Set<string>();
  let offset = 0;
  const pageSize = 1000;
  while (true) {
    const { data, error } = await supabase.from("leads")
      .select("business_name,email,website,source_url")
      .eq("workspace",workspace)
      .range(offset,offset+pageSize-1);
    if (error) throw new Error("Could not check existing lead duplicates: "+error.message);
    for (const lead of data || []) for (const key of identityKeys(lead)) keys.add(key);
    if (!data || data.length < pageSize) break;
    offset += pageSize;
  }
  return keys;
}
function makeQueries() {
  const out: Array<{workspace:"SCLOM"|"BAJWA";platform:string;service:string;query:string;domains:string[];target?:typeof sclomTargets[number]}> = [];
  const runSlot = Math.floor(Date.now()/14400000);
  const globalRegion = '("Pakistan" OR "United States" OR "United Kingdom" OR "Canada" OR "Australia" OR "remote" OR "international")';

  // One dedicated high-priority search for people/business owners seeking promotion
  // or lead generation, plus one rotating search for the remaining SCLOM services.
  const priority = sclomTargets[runSlot % 2];
  const serviceTarget = sclomTargets[2 + (runSlot % (sclomTargets.length - 2))];
  const channel = channels[runSlot % channels.length];
  for (const target of [priority,serviceTarget]) {
    out.push({
      workspace:"SCLOM", platform:channel.platform, service:target.service,
      query:[target.query,globalRegion].join(" "),
      domains:channel.domains, target
    });
  }

  // Bajwa discovery remains separate and unchanged: social-first knitted-fabric buyers.
  const fabricQuery = "("+bajwaTerms.map(term => JSON.stringify(term)).join(" OR ")+")";
  const buyerFabricIntent = '("looking for" OR "need a supplier" OR "looking to source" OR "fabric sourcing" OR "bulk requirement" OR "procurement" OR "buyer" OR "where can I buy" OR "supplier recommendation" OR "seeking fabric")';
  const buyerTypes = '("garment manufacturer" OR "apparel brand" OR "clothing brand" OR "hoodie manufacturer" OR "fashion brand" OR "activewear brand" OR "uniform manufacturer" OR "sportswear brand")';
  const socialTargets = [
    {platform:"Facebook",domains:["facebook.com"],service:"Facebook knitted fabric buyers",cue:'("Facebook post" OR "Facebook group" OR "fabric requirement")'},
    {platform:"TikTok",domains:["tiktok.com"],service:"TikTok knitted fabric buyers",cue:'("TikTok" OR "video" OR "fabric sourcing")'},
    {platform:"Instagram",domains:["instagram.com"],service:"Instagram knitted fabric buyers",cue:'("Instagram" OR "post" OR "fashion brand")'}
  ];
  for (const item of socialTargets) {
    out.push({
      workspace:"BAJWA", platform:item.platform, service:item.service,
      query:[fabricQuery,buyerFabricIntent,buyerTypes,item.cue].join(" "),
      domains:item.domains
    });
  }
  return out;
}
function matchesSclomTarget(text:string,target:typeof sclomTargets[number]) {
  const normalized=text.toLowerCase();
  return target.keywords.some(term=>normalized.includes(term.toLowerCase()));
}
function hasSclomIntent(text:string,target:typeof sclomTargets[number]) {
  const normalized=text.toLowerCase();
  return target.intent.some(term=>normalized.includes(term.toLowerCase()));
}
async function tavilySearch(query:string,domains:string[]) {
  const response = await fetch("https://api.tavily.com/search",{
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({
      api_key:TAVILY_API_KEY,query,topic:"general",search_depth:"basic",
      max_results:20,include_answer:false,include_raw_content:false,
      ...(domains.length?{include_domains:domains}:{})
    })
  });
  if (!response.ok) throw new Error("Tavily Search returned HTTP "+response.status);
  const data = await response.json();
  return Array.isArray(data.results)?data.results:[];
}
async function runPool<T>(items:T[],limit:number,task:(item:T)=>Promise<void>) {
  let cursor=0;
  const workers=Array.from({length:Math.min(limit,items.length)},async()=>{
    while(cursor<items.length){const index=cursor++;try{await task(items[index]);}catch{/* counted by caller */}}
  });
  await Promise.all(workers);
}

Deno.serve(async(req)=>{
  if(req.method==="OPTIONS")return new Response("ok");
  if(req.method!=="POST")return json({error:"POST required"},405);
  if(!SCHEDULER_SECRET||req.headers.get("x-scheduler-secret")!==SCHEDULER_SECRET)
    return json({error:"Unauthorized scheduler request"},401);
  if(!TAVILY_API_KEY)return json({error:"Configure the TAVILY_API_KEY Edge Function secret first."},503);

  const {data:admins,error:adminError}=await supabase.from("profiles")
    .select("id,email").eq("role","admin").eq("active",true);
  if(adminError||!admins?.length)return json({error:"No active LeadHunter administrator is configured."},500);

  const queries=makeQueries();
  let resultCount=0,insertedCount=0,failedCount=0;
  const runRows:Array<{user_id:string;workspace:string;started_at:string;finished_at?:string;query_count:number;result_count:number;inserted_count:number;status:string;error_message:string}>=[];
  for(const admin of admins){
    for(const workspace of ["BAJWA","SCLOM"] as const){
      const run={user_id:admin.id,workspace,started_at:new Date().toISOString(),finished_at:undefined as string|undefined,query_count:0,result_count:0,inserted_count:0,status:"running",error_message:""};
      const candidates=new Map<string,Record<string,unknown>>();
      let runFailedCount=0;
      let knownKeys:Set<string>;
      try{knownKeys=await loadExistingKeys(workspace);}
      catch(error){runFailedCount++;failedCount++;run.error_message=clean(String(error),500);knownKeys=new Set<string>();}
      const selected=queries.filter(q=>q.workspace===workspace);
      if(!runFailedCount){
        await runPool(selected,3,async item=>{
          run.query_count++;
          let items:any[];
          try{items=await tavilySearch(item.query,item.domains);}
          catch(error){failedCount++;runFailedCount++;run.error_message=clean(String(error),500);return;}
          for(const hit of items){
            const title=clean(hit.title||"",180);
            const snippet=clean(hit.content||"",3000);
            const link=validHttpUrl(hit.url||"");
            const combined=title+" "+snippet;
            if(!title||!snippet||!link||isSeller(combined))continue;
            if(item.workspace==="SCLOM"&&jobExclusions.some(term=>combined.toLowerCase().includes(term)))continue;
            if(item.workspace==="BAJWA"&&!isBuyerSnippet(combined))continue;
            if(item.workspace==="SCLOM"&&(!item.target||!matchesSclomTarget(combined,item.target)||!hasSclomIntent(combined,item.target)))continue;
            if(item.workspace==="BAJWA"&&!matchesPlatformUrl(link,item.platform))continue;
            run.result_count++;
            const email=extractEmail(title+" "+snippet);
            const businessName=title.replace(/\s*[|–-]\s*(LinkedIn|Facebook|Instagram|TikTok).*$/i,"").slice(0,180);
            const sourceUrl=link;
            const country=detectCountry(title+" "+snippet,sourceUrl);
            const lead={business_name:businessName,email,website:"",source_url:sourceUrl};
            const keys=identityKeys(lead);
            if(Array.from(keys).some(key=>knownKeys.has(key)))continue;
            const primaryKey=email?"email:"+email:(canonicalUrl(sourceUrl)?"source:"+canonicalUrl(sourceUrl):"name:"+normalizeIdentity(businessName));
            const hash=await fingerprint(workspace+"|"+primaryKey);
            const score=Math.min(98,50+(email?15:0)+(snippet.length>160?10:0)+(/(looking for|need|seeking|requirement|sourcing|procurement)/i.test(snippet)?15:0));
            const row={
              user_id:admin.id,workspace,business_name:businessName,platform:item.platform,country,
              service:workspace==="BAJWA"?(bajwaTerms.find(term=>combined.toLowerCase().includes(term.toLowerCase()))||item.service):item.service,
              email,website:"",source_url:sourceUrl,requirement:snippet,score,status:"Needs Review",
              message_draft:"",lead_fingerprint:hash
            };
            candidates.set(hash,row);
            for(const key of keys)knownKeys.add(key);
          }
        });
      }
      const rows=Array.from(candidates.values());
      if(rows.length){
        const {data,error}=await supabase.from("leads")
          .upsert(rows,{onConflict:"workspace,lead_fingerprint",ignoreDuplicates:true})
          .select("id");
        if(error){run.error_message=clean(error.message,500);failedCount++;runFailedCount++;}
        else{run.inserted_count=data?.length||0;insertedCount+=run.inserted_count;}
      }
      run.status=runFailedCount?(run.inserted_count?"partial":"failed"):"completed";
      run.finished_at=new Date().toISOString();
      runRows.push(run);
      resultCount+=run.result_count;
    }
  }
  const {error:logError}=await supabase.from("discovery_runs").insert(runRows);
  if(logError)return json({error:"Discovery ran but run history could not be saved: "+logError.message,resultCount,insertedCount},500);
  return json({
    ok:true,queryCount:queries.length,resultCount,insertedCount,failedCount,
    bajwaPriority:"3 of 4 searches per four-hour cycle",
    schedule:"Every 4 hours, around the clock",
    message:"New unique buyer prospects were saved as Needs Review. Review before outreach."
  });
});
