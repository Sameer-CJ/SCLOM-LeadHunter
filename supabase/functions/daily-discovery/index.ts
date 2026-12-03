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
  '"looking for"','"need a"','"seeking"','"any recommendations"','"looking to hire"',
  '"require"','"looking to source"','"need supplier"','"fabric sourcing"','"bulk requirement"'
];
const excluded = [
  "we provide","our services","service provider","digital agency","marketing agency",
  "hire our team","we are a textile manufacturer","job vacancy","career opportunity",
  "apply now","we manufacture","we supply","manufacturer of","exporter of",
  "our fabric collection","our products"
];
const services = [
  "online media management","digital marketing","digital direct marketing",
  "PDF conversion","document formatting","copy paste tasks","web development",
  "Excel to PDF","web design","data entry","Microsoft Office support",
  "account management","typing services"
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
async function loadExistingKeys(userId: string, workspace: string) {
  const keys = new Set<string>();
  let offset = 0;
  const pageSize = 1000;
  while (true) {
    const { data, error } = await supabase.from("leads")
      .select("business_name,email,website,source_url")
      .eq("user_id",userId).eq("workspace",workspace)
      .range(offset,offset+pageSize-1);
    if (error) throw new Error("Could not check existing lead duplicates: "+error.message);
    for (const lead of data || []) for (const key of identityKeys(lead)) keys.add(key);
    if (!data || data.length < pageSize) break;
    offset += pageSize;
  }
  return keys;
}
function makeQueries() {
  const daySlot = Math.floor(Date.now()/86400000) % services.length;
  const dailyServices = [0,1,2].map(offset => services[(daySlot+offset)%services.length]);
  const serviceQuery = "("+dailyServices.map(service => JSON.stringify(service)).join(" OR ")+")";
  const buyerQuery = "("+intent.join(" OR ")+")";
  const out: Array<{workspace:"SCLOM"|"BAJWA";platform:string;service:string;query:string;domains:string[]}> = [];

  // One SCLOM channel per four-hour run; channel rotates so all six channels stay in the cycle.
  const channelSlot = Math.floor(Date.now()/14400000) % channels.length;
  const channel = channels[channelSlot];
  const contact = channel.platform === "Email" ? '("contact us" OR "contact@" OR "info@" OR "email")' : "";
  const sclomRegion = '("United States" OR "United Kingdom" OR "Canada" OR "Australia" OR "Pakistan")';
  out.push({
    workspace:"SCLOM", platform:channel.platform, service:"Multiple SCLOM services",
    query:[serviceQuery,buyerQuery,contact,sclomRegion].filter(Boolean).join(" "),
    domains:channel.domains
  });

  // Bajwa discovery is intentionally social-first: one public-source search
  // each for Facebook, TikTok and Instagram. Google/general-web leads are not
  // collected into the Bajwa workspace by this worker.
  const fabricQuery = "("+bajwaTerms.map(term => JSON.stringify(term)).join(" OR ")+")";
  const buyerFabricIntent = '("looking for" OR "need a supplier" OR "looking to source" OR "fabric sourcing" OR "bulk requirement" OR "procurement" OR "buyer" OR "where can I buy" OR "supplier recommendation" OR "seeking fabric")';
  const buyerTypes = '("garment manufacturer" OR "apparel brand" OR "clothing brand" OR "hoodie manufacturer" OR "fashion brand" OR "activewear brand" OR "uniform manufacturer" OR "sportswear brand")';
  const socialTargets = [
    {platform:"Facebook",domains:["facebook.com"],service:"Facebook knitted fabric buyers",cue:'("Facebook post" OR "Facebook group" OR "fabric requirement")'},
    {platform:"TikTok",domains:["tiktok.com"],service:"TikTok knitted fabric buyers",cue:'("TikTok" OR "video" OR "fabric sourcing")'},
    {platform:"Instagram",domains:["instagram.com"],service:"Instagram knitted fabric buyers",cue:'("Instagram" OR "post" OR "fashion brand")'}
  ];
  for (const target of socialTargets) {
    out.push({
      workspace:"BAJWA",
      platform:target.platform,
      service:target.service,
      query:[fabricQuery,buyerFabricIntent,buyerTypes,target.cue].join(" "),
      domains:target.domains
    });
  }
  return out;
}
async function tavilySearch(query:string,domains:string[]) {
  const response = await fetch("https://api.tavily.com/search",{
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({
      api_key:TAVILY_API_KEY,query,topic:"general",search_depth:"basic",
      max_results:10,include_answer:false,include_raw_content:false,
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
      try{knownKeys=await loadExistingKeys(admin.id,workspace);}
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
            if(!title||!snippet||!link||!isBuyerSnippet(title+" "+snippet)||isSeller(title+" "+snippet))continue;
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
              service:workspace==="BAJWA"?(bajwaTerms.find(term=>(title+" "+snippet).toLowerCase().includes(term.toLowerCase()))||item.service):(services.find(term=>(title+" "+snippet).toLowerCase().includes(term.toLowerCase()))||item.service),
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
          .upsert(rows,{onConflict:"user_id,workspace,lead_fingerprint",ignoreDuplicates:true})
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
