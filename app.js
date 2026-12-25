import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { initReplyInbox, showReplyInbox } from "./reply-inbox.js";
import { initCorporateProjects } from "./corporate-projects.js";
import { initLeadSubscriptions } from "./subscriptions.js?v=20261215-client-discovery";
import { SUPABASE_URL, SUPABASE_ANON_KEY, ADMIN_EMAIL } from "./supabase-config.js";
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
let currentUser = null;
let currentProfile = null;
const $ = (id) => document.getElementById(id);
let STORAGE_KEY = "sclom_leadhunter_user_";
let activeWorkspace = "SCLOM";
let activePage = "Dashboard";
let leads = [];
let outreachLogs = [];
let activationInProgress = false;
let activatedUserId = null;
const corporateProjects = initCorporateProjects({supabase,getContext:()=>({user:currentUser,profile:currentProfile})});
const leadSubscriptions = initLeadSubscriptions({supabase,getContext:()=>({user:currentUser,profile:currentProfile})});
const platforms = ["LinkedIn","Facebook","TikTok","Instagram","Google","Email"];
const pageCopy = {
  "Reply Inbox":["Reply Inbox","Incoming lead replies and business-specific response drafts."],
  "Corporate Projects":["Corporate Projects","Client projects, content approvals, deliverables and performance reports."],
  "Dashboard":["Dashboard","Your lead discovery and reply activity at a glance."],
  "Businesses":["Businesses","Manage your two business workspaces and saved prospects."],
  "Lead Plans":["Lead Plans","Business profiles, lead packages, subscriptions and targeted lead requests."],
  "AI Reply Prompts":["AI Reply Prompts","Create and manage AI reply templates when this module is connected."],
  "Content":["Content","Content planning and publishing are not connected yet."],
  "Admin Access":["Admin Access","Invite users and control who can access this workspace."]
};
function message(id,text,error=false){const el=$(id);if(el){el.textContent=text;el.style.color=error?"#ff7777":"var(--lime)";}}
function safeUrl(value){try{const u=new URL(value);return ["https:","http:"].includes(u.protocol)?u.href:"";}catch{return "";}}
async function createLeadFingerprint(workspace,sourceUrl,businessName,email){
  const normalized=sourceUrl?sourceUrl.toLowerCase().replace(/\/$/,""):businessName.toLowerCase().trim()+"|"+email.toLowerCase().trim();
  const bytes=new TextEncoder().encode(workspace+"|"+normalized);
  const digest=await crypto.subtle.digest("SHA-256",bytes);
  return Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,"0")).join("");
}
function escapeHtml(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function cleanLeadPreview(value){
  const raw=String(value??"").replace(/\r/g," ").replace(/\n/g," ");
  const noise=[
    /log in to facebook/ig,/log in/ig,/forgotten account\?/ig,/create new account/ig,
    /video home live reels explore/ig,/see more on facebook/ig,/see more on instagram/ig,
    /comments?\s+see more/ig,/like\s+comment\s+share/ig,/password/ig,
  ];
  let text=raw;
  for(const pattern of noise) text=text.replace(pattern," ");
  text=text.replace(/#{1,6}\s*/g," ").replace(/\s+/g," ").trim();
  if(!text || text.length<35) return "Source content needs manual review.";
  return text.length>420?text.slice(0,417).trimEnd()+"…":text;
}
function readSavedLeads(){try{const parsed=JSON.parse(localStorage.getItem(STORAGE_KEY)||"[]");return Array.isArray(parsed)?parsed:[];}catch{return [];}}
async function loadCloudLeads(){
  const {data,error}=await supabase.from("leads").select("*").order("created_at",{ascending:false});
  if(error){authNotice("Could not load cloud leads: "+error.message,true);return false;}
  if((data||[]).length===0){
    const legacy=readSavedLeads().filter(x=>currentProfile?.role==="admin"||x.workspace==="BAJWA");
    if(legacy.length){
      const migratedBase=legacy.map(x=>({user_id:currentUser.id,workspace:x.workspace==="BAJWA"?"BAJWA":"SCLOM",business_name:String(x.business_name||"").slice(0,180),platform:["LinkedIn","Facebook","TikTok","Instagram","Google","Email","Other"].includes(x.platform)?x.platform:"Other",country:String(x.country||"").slice(0,80),service:String(x.service||"").slice(0,180),email:String(x.email||"").slice(0,180),website:safeUrl(x.website),source_url:safeUrl(x.source_url),requirement:String(x.requirement||"").slice(0,3000),score:Math.max(0,Math.min(100,Number(x.score)||0)),status:["Needs Review","New","Contacted","Interested","Not Interested"].includes(x.status)?x.status:"Needs Review",message_draft:String(x.message_draft||"").slice(0,10000),created_at:x.created_at||new Date().toISOString()})).filter(x=>x.business_name);
      const migrated=await Promise.all(migratedBase.map(async x=>({...x,lead_fingerprint:await createLeadFingerprint(x.workspace,x.source_url,x.business_name,x.email)})));
      if(migrated.length){const {error:migrateError}=await supabase.from("leads").upsert(migrated,{onConflict:"workspace,lead_fingerprint",ignoreDuplicates:true});if(migrateError){authNotice("Cloud migration needs attention: "+migrateError.message,true);return false;}}
      const {data:afterMigration,error:reloadError}=await supabase.from("leads").select("*").order("created_at",{ascending:false});
      if(reloadError){authNotice("Could not refresh migrated leads: "+reloadError.message,true);return false;}
      leads=afterMigration||[];return true;
    }
  }
  leads=data||[];return true;
}
async function persistLead(lead,fields){
  const {error}=await supabase.from("leads").update(fields).eq("id",lead.id);
  if(error){message("leadMessage","Cloud save failed: "+error.message,true);return false;}
  return true;
}
function serviceDetails(service,workspace){if(workspace==="BAJWA")return "knitted fabrics including fleece, rib, single jersey and interlock, with dyeing and finishing options";const map={"Web Design":"responsive website design","Web Development":"website development and custom web solutions","Data Entry":"data entry and spreadsheet management","MS Office Jobs":"Microsoft Word, Excel and PowerPoint skills","Medical Billing":"medical billing and revenue cycle support","Digital Marketing Specialist":"digital marketing strategy, campaigns and online promotion","Freelance Web Development":"freelance website development and web solutions","Freelance Digital Marketing":"freelance digital marketing and online promotion"};return map[service]||"professional office and business support services";}
function generateMessage(lead){
  const name=String(lead.business_name||"there").trim();
  if(lead.workspace==="BAJWA"){
    return "Hello "+name+",\nI'm reaching out from Bajwa Industries, a knitted fabric manufacturer based in Faisalabad, Pakistan. We specialize in fleece, rib, single jersey and interlock fabrics, with dyeing and finishing facilities.\nI'd be interested in exploring potential business opportunities and understanding whether you work with external fabric manufacturing partners.\nWould you be open to discussing a possible collaboration?";
  }
  if(lead.service==="Independent Fabric Sales"){
    return "Hello "+name+",\nI'm reaching out independently from Faisalabad, Pakistan. I can supply knitted fabrics including fleece, rib, single jersey and interlock.\nI'd like to know whether you currently purchase knitted fabrics directly and have any upcoming requirements.\nWould you be open to discussing your fabric needs?";
  }
  if(lead.service==="MS Office Jobs"){
    return "Hello "+name+",\nI came across your MS Office job opportunity and would like to express my interest. I have skills in Microsoft Word, Excel, PowerPoint, document formatting and data entry.\nCould you please share the application process and any further details about this position?";
  }
  const brand="SCLOM | Office & Web Solutions";
  return "Hello "+name+",\nI'm reaching out from "+brand+". We provide "+serviceDetails(lead.service,lead.workspace)+".\nI'd be interested in learning whether you are currently looking for support with "+(lead.service||"business services")+".\nWould you be open to discussing a possible collaboration?";
}
function currentLeads(){return leads.filter(x=>x.workspace===activeWorkspace);}
function reportStart(period){
  const now=new Date();
  if(period==="week"){
    const start=new Date(now.getFullYear(),now.getMonth(),now.getDate());
    const day=(start.getDay()+6)%7;
    start.setDate(start.getDate()-day);
    return start;
  }
  if(period==="month")return new Date(now.getFullYear(),now.getMonth(),1);
  return new Date(now.getFullYear(),now.getMonth(),now.getDate());
}
function renderReports(){
  const period=$("reportPeriod")?.value||"day";
  const start=reportStart(period);
  const end=Date.now();
  for(const workspace of ["SCLOM","BAJWA"]){
    const rows=leads.filter(x=>x.workspace===workspace&&new Date(x.created_at||0).getTime()>=start.getTime()&&new Date(x.created_at||0).getTime()<=end);
    const pending=rows.filter(x=>["Needs Review","New"].includes(x.status)).length;
    const sent=outreachLogs.filter(x=>x.workspace===workspace&&new Date(x.sent_at||0).getTime()>=start.getTime()&&new Date(x.sent_at||0).getTime()<=end).length;
    const values={collected:rows.length,sent,pending,reviewed:Math.max(0,rows.length-pending)};
    for(const [key,value] of Object.entries(values)){
      const node=$("report-"+workspace+"-"+key);
      if(node)node.textContent=String(value);
    }
  }
}
async function loadOutreachLogs(){
  if(!currentUser)return false;
  const {data,error}=await supabase.from("outreach_logs").select("id,workspace,lead_id,business_name,channel,recipient,sent_at").order("sent_at",{ascending:false});
  if(error){
    outreachLogs=[];
    message("reportMessage","Message tracking needs the one-time Supabase SQL setup. The rest of the dashboard is available.",true);
    return false;
  }
  outreachLogs=data||[];
  return true;
}
async function logMessageSent(lead){
  if(!confirm("Have you already sent this message manually outside LeadHunter? Only confirm after sending it."))return;
  const record={user_id:currentUser.id,workspace:lead.workspace,lead_id:lead.id,business_name:lead.business_name,channel:lead.platform||"Manual",recipient:lead.email||lead.source_url||"",sent_at:new Date().toISOString()};
  const {data,error}=await supabase.from("outreach_logs").insert(record).select("id,workspace,lead_id,business_name,channel,recipient,sent_at").single();
  if(error){message("leadMessage","Could not record sent message: "+error.message,true);return;}
  outreachLogs.unshift(data);
  if(lead.status!=="Contacted"){
    const updated=await persistLead(lead,{status:"Contacted"});
    if(updated)lead.status="Contacted";
  }
  message("leadMessage","Sent message recorded in "+(lead.workspace==="BAJWA"?"Bajwa Industries":"SCLOM")+" reports.");
  renderLeads();
}
function setPage(name){activePage=name;document.querySelectorAll("[data-nav]").forEach(b=>b.classList.toggle("active",b.dataset.nav===name));document.querySelectorAll("[data-platform]").forEach(b=>b.classList.toggle("active",false));const copy=pageCopy[name]||[name,name+" saved in this workspace."];$("pageTitle").textContent=copy[0];$("crumbCurrent").textContent=copy[0];$("pageSubtitle").textContent=copy[1];$("dashboardView").hidden=name!=="Dashboard";$("businessView").hidden=name!=="Businesses";$("leadSubscriptionView").hidden=name!=="Lead Plans";$("adminView").hidden=name!=="Admin Access";if($("corporateProjectsView"))$("corporateProjectsView").hidden=name!=="Corporate Projects";$("featureView").hidden=!["AI Reply Prompts","Content"].includes(name);if($("replyView"))$("replyView").hidden=name!=="Reply Inbox";if(name==="Reply Inbox")showReplyInbox({user:currentUser,leads,workspace:activeWorkspace});if(name==="Corporate Projects")corporateProjects?.show();if(name==="Lead Plans")leadSubscriptions?.show();if(!$("featureView").hidden){$("featureTitle").textContent=copy[0];$("featureText").textContent=copy[1]+" This module is not active yet.";}if(name==="Businesses")renderLeads();if(name==="Dashboard")renderDashboard();if(name==="Admin Access"&&currentProfile?.role==="admin")loadAdminUsers();}
function renderDashboard(){loadScanActivity();renderReports();const rows=currentLeads();const pending=rows.filter(x=>["Needs Review","New"].includes(x.status)).length;const contacted=rows.filter(x=>x.status==="Contacted").length;const interested=rows.filter(x=>x.status==="Interested").length;const total=rows.length;$("totalCount").textContent=total;$("reviewCount").textContent=pending;$("contactedCount").textContent=contacted;$("interestedCount").textContent=interested;$("flowTotal").textContent=total;$("flowPending").textContent=pending;$("flowContacted").textContent=contacted;$("focusReady").textContent=pending;$("replyRate").textContent=total?Math.round((contacted/total)*100)+"%":"0%";$("performanceContacted").textContent=contacted;$("performanceInterested").textContent=interested;$("performancePending").textContent=pending;$("performanceRate").textContent=total?Math.round((contacted/total)*100)+"%":"0%";
const breakdown=platforms.map(p=>({name:p,count:rows.filter(x=>x.platform===p).length}));const max=Math.max(1,...breakdown.map(x=>x.count));$("platformBreakdown").innerHTML=breakdown.map(x=>`<div class="platform-row"><span class="platform-name">${escapeHtml(x.name)}</span><strong class="platform-count">${x.count}</strong><div class="platform-track"><div class="platform-fill" style="width:${x.count?Math.max(3,x.count/max*100):0}%"></div></div></div>`).join("");
const chartRows=[{name:"Review",count:pending,cls:"review"},{name:"Contacted",count:contacted,cls:"contacted"},{name:"Interested",count:interested,cls:"interested"}];const chartMax=Math.max(1,...chartRows.map(x=>x.count));$("flowChart").innerHTML=total?chartRows.map(x=>`<div class="chart-bar-group"><div class="chart-bar ${x.cls}" style="height:${Math.max(3,x.count/chartMax*100)}%"></div><small>${x.name}</small></div>`).join(""):'<div class="chart-empty">Your lead activity will appear here after you add leads.</div>';
$("queuePreview").innerHTML=pending?rows.filter(x=>["Needs Review","New"].includes(x.status)).slice(0,4).map(x=>`<div class="queue-item"><strong>${escapeHtml(x.business_name)}</strong><small>${escapeHtml(x.platform)} · ${escapeHtml(x.status)}</small></div>`).join(""):'<div class="empty-state"><span>✓</span><strong>Your queue is clear</strong><small>Add a prospect to start building your queue.</small></div>';
$("sourceCards").innerHTML=platforms.map(p=>{const count=rows.filter(x=>x.platform===p).length;return `<article class="source-card"><strong>${escapeHtml(p)}</strong><small>${p+" leads"} saved for this workspace.</small><span class="source-count">${count}</span><button data-platform="${escapeHtml(p)}">View leads ↗</button></article>`;}).join("");}
let scanRefreshAt=0;
let scanRefreshWorkspace="";
async function loadScanActivity(force=false){
  if(!currentUser||(!force&&scanRefreshWorkspace===activeWorkspace&&Date.now()-scanRefreshAt<60000))return;
  scanRefreshAt=Date.now();scanRefreshWorkspace=activeWorkspace;
  const box=$("scanActivity");if(!box)return;const statusBadge=$("scanStatus");
  const {data,error}=await supabase.from("discovery_runs").select("started_at,finished_at,query_count,result_count,inserted_count,status,error_message").eq("workspace",activeWorkspace).order("started_at",{ascending:false}).limit(1);
  if(error){if(statusBadge)statusBadge.textContent="SETUP REQUIRED";box.innerHTML='<div class="scan-symbol">⌁</div><strong>Discovery setup pending</strong><p>Run the cloud discovery database migration and deploy the scheduled worker to enable scan history.</p>';return;}
  const run=data?.[0];
  if(!run){if(statusBadge)statusBadge.textContent="AWAITING FIRST RUN";box.innerHTML='<div class="scan-symbol">⌁</div><strong>Waiting for first cloud scan</strong><p>Cloud discovery runs every four hours, around the clock, even when your laptop is off.</p>';return;}
  if(statusBadge)statusBadge.textContent=run.status==="completed"?"ACTIVE":run.status==="partial"?"PARTIAL":run.status==="failed"?"CHECK LOGS":"RUNNING";
  const when=new Date(run.started_at).toLocaleString();
  const state=run.status==="completed"?"Completed":run.status==="partial"?"Partially completed":run.status==="failed"?"Failed":"Running";
  box.innerHTML=`<div class="scan-symbol">⌁</div><strong>${escapeHtml(state)} · ${escapeHtml(when)}</strong><p>${Number(run.query_count)||0} searches · ${Number(run.result_count)||0} relevant results · ${Number(run.inserted_count)||0} new leads saved. All new leads enter Needs Review.</p>${run.error_message?`<small>${escapeHtml(run.error_message)}</small>`:""}`;
}
function renderLeads(){const rows=currentLeads();const term=$("searchInput").value.trim().toLowerCase();const platform=$("platformFilter").value;const status=$("statusFilter").value;const filtered=rows.filter(x=>{const hay=[x.business_name,x.email,x.website,x.country,x.service,x.requirement,x.platform].join(" ").toLowerCase();return(!term||hay.includes(term))&&(platform==="All"||x.platform===platform)&&(status==="All"||x.status===status);});$("leadList").innerHTML=filtered.length?filtered.map(lead=>{const msg=lead.message_draft||"";const open=safeUrl(lead.source_url)||safeUrl(lead.website);const openLabel=({Facebook:"Open Facebook",TikTok:"Open TikTok",Instagram:"Open Instagram",LinkedIn:"Open LinkedIn"})[lead.platform]||"Open Lead";return `<article class="lead-card" data-id="${escapeHtml(lead.id)}"><div class="lead-card-head"><div><h3>${escapeHtml(lead.business_name)}</h3><p class="lead-meta">${escapeHtml(lead.platform)} · ${escapeHtml(lead.country||"Country unknown")} · ${escapeHtml(lead.service||"Service not set")}</p></div><span class="status">${escapeHtml(lead.status)}</span></div><p class="lead-notes">${escapeHtml(cleanLeadPreview(lead.requirement||lead.email||lead.website||"No additional notes"))}</p><p class="lead-meta">${lead.email?"Email: "+escapeHtml(lead.email)+" · ":""}${lead.website?"Website available":"No website recorded"}</p><div class="lead-actions"><button data-action="generate">Generate Message</button><button data-action="copy" ${msg?"":"disabled"}>Copy Message</button><button data-action="sent">Log Sent Message</button>${open?`<a href="${escapeHtml(open)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(openLabel)}">${escapeHtml(openLabel)} ↗</a>`:"<span class=\"lead-meta\">No source link available</span>"}<select data-action="status" aria-label="Update status"><option ${lead.status==="Needs Review"?"selected":""}>Needs Review</option><option ${lead.status==="New"?"selected":""}>New</option><option ${lead.status==="Contacted"?"selected":""}>Contacted</option><option ${lead.status==="Interested"?"selected":""}>Interested</option><option ${lead.status==="Not Interested"?"selected":""}>Not Interested</option></select></div>${msg?`<details><summary>Generated message</summary><pre class="lead-notes">${escapeHtml(msg)}</pre></details>`:""}</article>`;}).join(""):'<p class="empty">No leads match this filter yet. Add a prospect above to get started.</p>';renderDashboard();}
async function saveLead(event){event.preventDefault();const row={user_id:currentUser.id,workspace:activeWorkspace,business_name:$("businessName").value.trim(),platform:$("platform").value,country:$("country").value.trim(),service:$("service").value.trim(),email:$("email").value.trim(),website:safeUrl($("website").value),source_url:safeUrl($("sourceUrl").value),requirement:$("requirement").value.trim(),status:"Needs Review",score:0,message_draft:""};if(!row.business_name)return;row.lead_fingerprint=await createLeadFingerprint(row.workspace,row.source_url,row.business_name,row.email);const {data,error}=await supabase.from("leads").upsert(row,{onConflict:"workspace,lead_fingerprint",ignoreDuplicates:true}).select("*").maybeSingle();if(error){message("leadMessage","Cloud save failed: "+error.message,true);return;}if(!data){message("leadMessage","This lead is already saved in your cloud workspace.");return;}leads.unshift(data);$("leadForm").reset();message("leadMessage","Lead saved securely to your cloud workspace.");renderLeads();}

function parseCsvRows(text){
  const rows=[];let row=[],field="",quoted=false;
  for(let i=0;i<text.length;i++){
    const ch=text[i],next=text[i+1];
    if(quoted){
      if(ch==='"'&&next==='"'){field+='"';i++;}
      else if(ch==='"')quoted=false;
      else field+=ch;
    }else if(ch==='"'&&field.length===0)quoted=true;
    else if(ch===","){row.push(field);field="";}
    else if(ch==="\n"||ch==="\r"){
      if(ch==="\r"&&next==="\n")i++;
      row.push(field);field="";
      if(row.some(cell=>String(cell).trim()))rows.push(row);
      row=[];
    }else field+=ch;
  }
  row.push(field);
  if(row.some(cell=>String(cell).trim()))rows.push(row);
  return rows;
}
async function importEmailOutreachCsv(file){
  if(!file||!currentUser)return;
  try{
    const matrix=parseCsvRows(await file.text());
    if(matrix.length<2)throw new Error("CSV has no contact rows.");
    const headers=matrix[0].map(x=>{const value=String(x||"");return (value.charCodeAt(0)===0xFEFF?value.slice(1):value).trim().toLowerCase();});
    const col=(...names)=>headers.findIndex(x=>names.includes(x));
    const nameCol=col("name","contact name","business","business name");
    const emailCol=col("email","email address");
    if(nameCol<0||emailCol<0)throw new Error("CSV must include Name and Email columns.");
    const countryCol=col("country");
    const websiteCol=col("website","business website");
    const serviceCol=col("service","product","requirement");
    const notesCol=col("notes","note","description");
    const seen=new Set(),records=[];
    const dataRows=matrix.slice(1);
    const rowsToImport=dataRows.slice(0,500);
    let invalid=0,duplicates=0;
    for(const cells of rowsToImport){
      const value=i=>i<0?"":String(cells[i]??"").trim();
      const email=value(emailCol).toLowerCase();
      const name=value(nameCol);
      if(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){invalid++;continue;}
      if(seen.has(email)){duplicates++;continue;}
      seen.add(email);
      const business=name||email;
      const notes=value(notesCol);
      const row={
        user_id:currentUser.id,
        workspace:activeWorkspace,
        business_name:business.slice(0,180),
        platform:"Email",
        country:value(countryCol).slice(0,80),
        service:(value(serviceCol)||"Email Outreach").slice(0,180),
        email:email.slice(0,180),
        website:safeUrl(value(websiteCol)),
        source_url:"",
        requirement:(notes||"Imported from SCLOM Email Outreach CSV.").slice(0,3000),
        score:0,
        status:"Needs Review",
        message_draft:""
      };
      row.lead_fingerprint=await createLeadFingerprint(row.workspace,"",row.business_name,row.email);
      records.push(row);
    }
    if(!records.length)throw new Error("No valid email contacts found. Check the Name and Email columns.");
    const {data,error}=await supabase.from("leads").upsert(records,{onConflict:"workspace,lead_fingerprint",ignoreDuplicates:true}).select("*");
    if(error)throw error;
    const inserted=data||[];
    leads=[...inserted,...leads];
    const skipped=invalid+duplicates+(records.length-inserted.length)+Math.max(0,dataRows.length-500);
    message("leadMessage","Imported "+inserted.length+" email leads into "+activeWorkspace+". Skipped "+skipped+" invalid, duplicate or over-limit rows (500-row import limit).");
    renderLeads();
  }catch(error){
    message("leadMessage",error.message||"CSV import failed.",true);
  }
}

async function handleLeadAction(event){const control=event.target.closest("[data-action]");if(!control)return;const card=event.target.closest("[data-id]");const lead=leads.find(x=>x.id===card?.dataset.id);if(!lead)return;if(control.dataset.action==="sent"){await logMessageSent(lead);}else if(control.dataset.action==="generate"){const draft=generateMessage(lead);if(await persistLead(lead,{message_draft:draft})){lead.message_draft=draft;renderLeads();}}else if(control.dataset.action==="copy"){if(!lead.message_draft)return;try{await navigator.clipboard.writeText(lead.message_draft);control.textContent="Copied";}catch{alert("Clipboard access was blocked by the browser.");}}else if(control.dataset.action==="status"){const status=control.value;if(await persistLead(lead,{status})){lead.status=status;renderLeads();}}}

const appShell=$("appShell");
const sidebarToggle=$("menuToggleBtn");
const sidebarClose=$("sidebarCloseBtn");
const sidebarBackdrop=$("sidebarBackdrop");
function closeSidebar(){
  appShell.classList.remove("menu-open");
  document.body.classList.remove("menu-lock");
  sidebarToggle?.setAttribute("aria-expanded","false");
}
function openSidebar(){
  appShell.classList.add("menu-open");
  document.body.classList.add("menu-lock");
  sidebarToggle?.setAttribute("aria-expanded","true");
}
sidebarToggle?.addEventListener("click",()=>appShell.classList.contains("menu-open")?closeSidebar():openSidebar());
sidebarClose?.addEventListener("click",closeSidebar);
sidebarBackdrop?.addEventListener("click",closeSidebar);
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeSidebar();});

document.querySelectorAll("[data-nav]").forEach(b=>b.addEventListener("click",e=>{e.preventDefault();setPage(b.dataset.nav);closeSidebar();}));
document.addEventListener("click",e=>{const p=e.target.closest("[data-platform]");if(p){const platform=p.dataset.platform;setPage("Businesses");$("platformFilter").value=platform;$("platformFilter").dispatchEvent(new Event("change"));}});
document.querySelectorAll("[data-workspace]").forEach(b=>b.addEventListener("click",()=>{if(currentProfile?.role!=="admin"&&b.dataset.workspace!=="BAJWA")return;activeWorkspace=b.dataset.workspace;document.querySelectorAll("[data-workspace]").forEach(x=>x.classList.toggle("active",x.dataset.workspace===activeWorkspace));renderDashboard();renderLeads();if(activePage==="Reply Inbox")showReplyInbox({user:currentUser,leads,workspace:activeWorkspace});}));
$("reportPeriod").addEventListener("change",renderReports);
initReplyInbox({getContext:()=>({user:currentUser,leads,workspace:activeWorkspace})});
$("leadForm").addEventListener("submit",saveLead);$("importEmailCsvBtn").addEventListener("click",()=>$("emailOutreachCsv").click());$("emailOutreachCsv").addEventListener("change",async event=>{const file=event.target.files?.[0];if(file)await importEmailOutreachCsv(file);event.target.value="";});$("leadList").addEventListener("click",handleLeadAction);$("leadList").addEventListener("change",handleLeadAction);$("searchInput").addEventListener("input",renderLeads);$("platformFilter").addEventListener("change",renderLeads);$("statusFilter").addEventListener("change",renderLeads);

function applyWorkspaceAccess(){
  const isAdmin=currentProfile?.role==="admin";
  const clientWorkspaceButton=document.querySelector('[data-workspace="BAJWA"]');
  const workspaceCaption=document.querySelector(".workspace-switch>span");
  if(clientWorkspaceButton)clientWorkspaceButton.textContent=isAdmin?"Bajwa Industries":"Client workspace";
  if(workspaceCaption)workspaceCaption.textContent=isAdmin?"Business workspace":"Your workspace";
  document.querySelectorAll('[data-workspace="SCLOM"], [data-workspace-access="SCLOM"]').forEach(node=>{node.hidden=!isAdmin;});
  document.querySelectorAll('[data-workspace="BAJWA"], [data-workspace-access="BAJWA"]').forEach(node=>{node.hidden=false;});
  document.querySelectorAll("[data-workspace]").forEach(node=>node.classList.toggle("active",node.dataset.workspace===activeWorkspace));
}
function authNotice(text,error=false){const el=$("authMessage");el.textContent=text;el.style.color=error?"#ff7777":"#aaa";}
function showAuth(text){$("brandSplash").hidden=true;$("appShell").hidden=true;$("authGate").hidden= !text;$("landingPage").hidden=!!text;if(text)authNotice(text);}
function openLogin(){ $("landingPage").hidden=true; $("authGate").hidden=false; $("authEmail").focus(); }
$("landingLoginBtn").addEventListener("click",openLogin);
$("landingGetStartedBtn").addEventListener("click",openLogin);
$("previewLoginBtn")?.addEventListener("click",openLogin);
$("landingCtaBtn").addEventListener("click",openLogin);
$("backToHomeBtn").addEventListener("click",()=>{ $("authGate").hidden=true; $("landingPage").hidden=false; });
function showBrandSplash(){
  $("landingPage").hidden=true;$("authGate").hidden=true;$("appShell").hidden=true;$("brandSplash").hidden=false;
  return new Promise(resolve=>setTimeout(()=>{$("brandSplash").hidden=true;resolve();},5000));
}
async function activateSession(session){
  if(!session){currentUser=null;currentProfile=null;activatedUserId=null;activationInProgress=false;showAuth();return;}
  if(activatedUserId===session.user.id&&(!$("appShell").hidden||!$("brandSplash").hidden))return;
  if(activationInProgress)return;
  activationInProgress=true;
  if(location.search.includes("setup=1")||location.search.includes("reset=1")||location.hash.includes("type=recovery")){
    activationInProgress=false;
    $("loginForm").hidden=true;$("adminMagicBtn").hidden=true;$("setPasswordForm").hidden=false;
    const isRecovery=location.search.includes("reset=1")||location.hash.includes("type=recovery");
    showAuth(isRecovery?"Set your new password to continue.":"Set a password to activate your invited account.");return;
  }
  const {data:profile,error}=await supabase.from("profiles").select("id,email,role,active").eq("id",session.user.id).single();
  if(error||!profile||!profile.active){activationInProgress=false;await supabase.auth.signOut();showAuth("This account has no active permission. Ask the administrator for access.",true);return;}
  currentUser=session.user;currentProfile=profile;activeWorkspace=profile.role==="admin"?"SCLOM":"BAJWA";STORAGE_KEY="sclom_leadhunter_user_"+currentUser.id;applyWorkspaceAccess();
  leads=[];activatedUserId=currentUser.id;
  await showBrandSplash();
  const {data:latest}=await supabase.auth.getSession();
  if(!latest.session||latest.session.user.id!==currentUser.id){activationInProgress=false;showAuth();return;}
  const cloudLoaded=await loadCloudLeads();
  if(!cloudLoaded){activationInProgress=false;showAuth("Cloud database could not be loaded. Check Supabase tables and connection, then sign in again.",true);return;}
  await loadOutreachLogs();
  $("appShell").hidden=false;
  $("adminNav").hidden=profile.role!=="admin";
  document.querySelector(".profile strong").textContent=profile.email;
  document.querySelector(".profile small").textContent=profile.role==="admin"?"Administrator":"Invited user";
  $("signOutBtn").hidden=false;
  setPage("Dashboard");renderLeads();activationInProgress=false;
}
async function loadAdminUsers(){
  if(currentProfile?.role!=="admin")return;
  const box=$("adminUserList");box.innerHTML='<p class="empty">Loading users…</p>';
  const {data,error}=await supabase.from("profiles").select("id,email,role,active,created_at").order("created_at",{ascending:true});
  if(error){box.innerHTML='<p class="empty">Could not load accounts. Check the profiles table and RLS policies.</p>';return;}
  await loadQuoteRequests();
  box.innerHTML=(data||[]).map(user=>{
    const protectedUser=user.role==="admin"||user.id===currentUser.id;
    const disabled=protectedUser?"disabled":"";
    return `<div class="admin-user">
      <div class="admin-user-info"><strong>${escapeHtml(user.email)}</strong><small>${user.role==="admin"?"Workspace owner":"Invited account"} · ${user.active?"Active":"Access revoked"}</small></div>
      <span class="admin-role">${user.role.toUpperCase()}</span>
      <div class="admin-user-actions">
        <button class="${user.active?"revoke":""}" data-user-access="${escapeHtml(user.id)}" data-active="${user.active}" ${disabled}>${user.active?"Revoke":"Restore"}</button>
        <button data-user-action="edit" data-user-id="${escapeHtml(user.id)}" data-user-email="${escapeHtml(user.email)}" ${disabled}>Edit email</button>
        <button data-user-action="reset" data-user-id="${escapeHtml(user.id)}" data-user-email="${escapeHtml(user.email)}" ${disabled}>Reset password</button>
        <button class="delete-user" data-user-action="delete" data-user-id="${escapeHtml(user.id)}" data-user-email="${escapeHtml(user.email)}" ${disabled}>Delete</button>
      </div>
    </div>`;
  }).join("")||'<p class="empty">No user accounts found.</p>';
}

document.querySelectorAll("[data-package]").forEach(button=>button.addEventListener("click",()=>{
  const choice=$("quotePackage");if(choice)choice.value=button.dataset.package;
  $("lhContact")?.scrollIntoView({behavior:"smooth",block:"start"});
  $("quoteForm")?.querySelector('[name="full_name"]')?.focus({preventScroll:true});
}));
$("quoteForm")?.addEventListener("submit",async e=>{
  e.preventDefault();
  const form=e.currentTarget;
  const values=Object.fromEntries(new FormData(form).entries());
  const submit=form.querySelector('button[type="submit"]');
  submit.disabled=true;$("quoteMessage").textContent="Submitting your request…";
  const {error}=await supabase.from("leadhunter_inquiries").insert({
    full_name:String(values.full_name||"").trim(),
    business_name:String(values.business_name||"").trim(),
    email:String(values.email||"").trim().toLowerCase(),
    whatsapp:String(values.whatsapp||"").trim(),
    service:String(values.service||"").trim(),
    target_country:String(values.target_country||"").trim(),
    package:String(values.package||"").trim(),
    requirements:String(values.requirements||"").trim()
  });
  submit.disabled=false;
  if(error){$("quoteMessage").textContent="Could not submit right now. Please email naqvishahvlog@gmail.com. ("+error.message+")";return;}
  form.reset();$("quoteMessage").textContent="Thank you! Your quote request has been received. We will contact you after reviewing it.";
});
$("registerForm")?.addEventListener("submit",async e=>{
  e.preventDefault();
  const email=$("registerEmail").value.trim().toLowerCase();
  const password=$("registerPassword").value;
  const fullName=$("registerName").value.trim();
  const businessName=$("registerBusiness").value.trim();
  if(password.length<8){authNotice("Password must contain at least 8 characters.",true);return;}
  authNotice("Creating your client account…");
  const {data,error}=await supabase.auth.signUp({
    email,password,
    options:{data:{full_name:fullName,business_name:businessName,signup_source:"leadhunter_public"},emailRedirectTo:location.origin+location.pathname}
  });
  if(error){authNotice(error.message,true);return;}
  if(data.session){await supabase.auth.signOut();}
  $("registerForm").reset();
  authNotice("Registration received. Check your email to verify your address. Workspace access is enabled by the LeadHunter administrator after review.");
});
async function loadQuoteRequests(){
  if(currentProfile?.role!=="admin")return;
  const box=$("quoteRequestList");if(!box)return;
  const {data,error}=await supabase.from("leadhunter_inquiries").select("id,full_name,business_name,email,whatsapp,service,target_country,package,requirements,status,created_at").order("created_at",{ascending:false}).limit(100);
  if(error){box.innerHTML='<p class="empty">Quote inbox setup is pending. Run the LeadHunter quote migration in Supabase SQL Editor.</p>';return;}
  box.innerHTML=(data||[]).map(item=>`
    <article class="admin-user">
      <div class="admin-user-info"><strong>${escapeHtml(item.full_name)} · ${escapeHtml(item.package||"Custom")}</strong><small>${escapeHtml(item.business_name||"No business name")} · ${escapeHtml(item.service)} · ${escapeHtml(item.target_country||"Market not specified")}</small><small>${escapeHtml(item.email)} · ${escapeHtml(item.whatsapp)}</small><small>${escapeHtml(item.requirements||"No extra requirements")} · ${escapeHtml(new Date(item.created_at).toLocaleString())}</small></div>
      <span class="admin-role">${escapeHtml(item.status)}</span>
      <div class="admin-user-actions"><button data-quote-status="Contacted" data-quote-id="${escapeHtml(item.id)}">Contacted</button><button data-quote-status="Converted" data-quote-id="${escapeHtml(item.id)}">Converted</button><button data-quote-status="Closed" data-quote-id="${escapeHtml(item.id)}">Close</button></div>
    </article>`).join("")||'<p class="empty">No quote requests received yet.</p>';
}
$("quoteRequestList")?.addEventListener("click",async e=>{
  const button=e.target.closest("[data-quote-status]");
  if(!button||currentProfile?.role!=="admin")return;
  button.disabled=true;
  const {error}=await supabase.from("leadhunter_inquiries").update({status:button.dataset.quoteStatus}).eq("id",button.dataset.quoteId);
  if(error){button.disabled=false;alert("Could not update request: "+error.message);return;}
  await loadQuoteRequests();
});

$("loginForm").addEventListener("submit",async e=>{e.preventDefault();const email=$("authEmail").value.trim().toLowerCase();const password=$("authPassword").value;if(!SUPABASE_ANON_KEY||SUPABASE_ANON_KEY.includes("PASTE_")){authNotice("Supabase publishable/anon key is not configured yet.",true);return;}authNotice("Signing in…");const {error}=await supabase.auth.signInWithPassword({email,password});if(error)authNotice(error.message,true);});
$("adminMagicBtn").addEventListener("click",async()=>{const email=$("authEmail").value.trim().toLowerCase();if(email!==ADMIN_EMAIL){authNotice("Admin passwordless access is only for the registered owner email.",true);return;}if(!SUPABASE_ANON_KEY||SUPABASE_ANON_KEY.includes("PASTE_")){authNotice("Supabase publishable/anon key is not configured yet.",true);return;}authNotice("Sending secure sign-in link…");const {error}=await supabase.auth.signInWithOtp({email,options:{shouldCreateUser:false,emailRedirectTo:location.origin+location.pathname}});authNotice(error?error.message:"Secure login link sent to your administrator email.",!!error);});
$("setPasswordForm").addEventListener("submit",async e=>{e.preventDefault();const password=$("newAccountPassword").value;if(password.length<8){authNotice("Password must be at least 8 characters.",true);return;}const {error}=await supabase.auth.updateUser({password});if(error){authNotice(error.message,true);return;}history.replaceState(null,"",location.pathname);authNotice("Password saved. Opening your workspace…");const {data}=await supabase.auth.getSession();await activateSession(data.session);});
$("signOutBtn").addEventListener("click",async()=>{await supabase.auth.signOut();});
$("inviteForm").addEventListener("submit",async e=>{e.preventDefault();if(currentProfile?.role!=="admin")return;const email=$("inviteEmail").value.trim().toLowerCase();$("inviteMessage").textContent="Sending invitation…";const {data,error}=await supabase.functions.invoke("invite-user",{body:{email}});if(error||data?.error){$("inviteMessage").textContent=data?.error||error.message;$("inviteMessage").style.color="#ff7777";return;}$("inviteForm").reset();$("inviteMessage").textContent="Invitation sent to "+email;$("inviteMessage").style.color="var(--lime)";loadAdminUsers();});
$("adminUserList").addEventListener("click",async e=>{
  if(currentProfile?.role!=="admin")return;
  const accessBtn=e.target.closest("[data-user-access]");
  if(accessBtn){
    const id=accessBtn.dataset.userAccess;const active=accessBtn.dataset.active!=="true";
    if(id===currentUser.id)return;
    accessBtn.disabled=true;
    const {error}=await supabase.from("profiles").update({active}).eq("id",id);
    if(error){accessBtn.disabled=false;alert(error.message);return;}
    loadAdminUsers();return;
  }
  const actionBtn=e.target.closest("[data-user-action]");
  if(!actionBtn)return;
  const id=actionBtn.dataset.userId;const email=actionBtn.dataset.userEmail;const action=actionBtn.dataset.userAction;
  if(!id||id===currentUser.id)return;
  let body={action,targetUserId:id};
  if(action==="edit"){
    const nextEmail=prompt("Enter the new email address for this user:",email);
    if(nextEmail===null)return;
    body.email=nextEmail.trim().toLowerCase();
    if(!body.email||body.email===email)return;
    if(!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(body.email)){alert("Enter a valid email address.");return;}
    if(!confirm("Update this user's login email to "+body.email+"?"))return;
  }else if(action==="reset"){
    if(!confirm("Send a password reset email to "+email+"?"))return;
  }else if(action==="delete"){
    if(!confirm("Permanently delete "+email+"? Their sign-in will be removed. Their SCLOM/Bajwa leads, replies and outreach history will be preserved as archived records."))return;
    body.confirmDelete=true;
  }
  actionBtn.disabled=true;
  const {data,error}=await supabase.functions.invoke("manage-user",{body});
  if(error||data?.error){actionBtn.disabled=false;alert(data?.error||error.message||"User action failed.");return;}
  alert(data?.message||"User updated successfully.");
  loadAdminUsers();
});
$("todayLabel").textContent=new Date().toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"});
if(!SUPABASE_ANON_KEY||SUPABASE_ANON_KEY.includes("PASTE_")){showAuth("Add your Supabase publishable/anon key in supabase-config.js before login can work.");}
else{
  supabase.auth.onAuthStateChange((_event,session)=>{queueMicrotask(()=>activateSession(session));});
  supabase.auth.getSession().then(({data})=>activateSession(data.session));
}


/* Orange 3D snake cursor trail — desktop mouse pointers only */
(function initSnakeCursorTrail(){
  const finePointer=window.matchMedia("(hover: hover) and (pointer: fine)");
  const reducedMotion=window.matchMedia("(prefers-reduced-motion: reduce)");
  if(!finePointer.matches||reducedMotion.matches)return;
  const canvas=document.createElement("canvas");
  canvas.className="snake-cursor-canvas";
  canvas.setAttribute("aria-hidden","true");
  document.body.appendChild(canvas);
  const ctx=canvas.getContext("2d",{alpha:true});
  if(!ctx){canvas.remove();return;}
  let width=0,height=0,dpr=1,active=false,raf=0;
  const count=25;
  const points=Array.from({length:count},()=>({x:-100,y:-100}));
  let target={x:-100,y:-100},lastMove=0;
  const resize=()=>{
    dpr=Math.min(window.devicePixelRatio||1,2);
    width=window.innerWidth;height=window.innerHeight;
    canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
    canvas.style.width=width+"px";canvas.style.height=height+"px";
    ctx.setTransform(dpr,0,0,dpr,0,0);
  };
  const move=e=>{
    if(e.pointerType&&e.pointerType!=="mouse")return;
    target={x:e.clientX,y:e.clientY};
    if(!active){points.forEach(p=>{p.x=target.x;p.y=target.y;});active=true;}
    lastMove=performance.now();
    if(!raf)raf=requestAnimationFrame(draw);
  };
  const draw=now=>{
    raf=0;
    ctx.clearRect(0,0,width,height);
    if(!active)return;
    points[0].x+=(target.x-points[0].x)*.48;
    points[0].y+=(target.y-points[0].y)*.48;
    for(let i=1;i<count;i++){
      const p=points[i],prev=points[i-1],ease=.28-(i/count)*.08;
      p.x+=(prev.x-p.x)*ease;
      p.y+=(prev.y-p.y)*ease;
    }
    const age=now-lastMove;
    const fade=Math.max(0,1-age/950);
    if(fade>.005){
      const path=()=>{
        ctx.beginPath();ctx.moveTo(points[count-1].x,points[count-1].y);
        for(let i=count-2;i>=0;i--){
          const midX=(points[i+1].x+points[i].x)/2;
          const midY=(points[i+1].y+points[i].y)/2;
          ctx.quadraticCurveTo(points[i+1].x,points[i+1].y,midX,midY);
        }
        ctx.lineTo(points[0].x,points[0].y);
      };
      const gradient=ctx.createLinearGradient(points[count-1].x,points[count-1].y,points[0].x,points[0].y);
      gradient.addColorStop(0,"rgba(217,84,30,0)");
      gradient.addColorStop(.38,"rgba(217,84,30,.34)");
      gradient.addColorStop(.78,"rgba(235,105,55,.86)");
      gradient.addColorStop(1,"rgba(255,184,137,1)");
      path();ctx.globalAlpha=fade;ctx.lineCap="round";ctx.lineJoin="round";
      ctx.strokeStyle="rgba(105,35,12,.72)";ctx.lineWidth=7;ctx.shadowColor="#D9541E";ctx.shadowBlur=19;ctx.stroke();
      path();ctx.shadowBlur=0;ctx.strokeStyle=gradient;ctx.lineWidth=4.1;ctx.stroke();
      path();ctx.strokeStyle="rgba(255,221,197,.88)";ctx.lineWidth=1.15;ctx.stroke();
      const head=points[0];
      ctx.beginPath();ctx.arc(head.x,head.y,4.2,0,Math.PI*2);
      ctx.fillStyle="#D9541E";ctx.shadowColor="#D9541E";ctx.shadowBlur=16;ctx.fill();
      ctx.beginPath();ctx.arc(head.x-1,head.y-1,1.45,0,Math.PI*2);
      ctx.fillStyle="#fff0e5";ctx.shadowBlur=0;ctx.fill();
      ctx.globalAlpha=1;
    }
    if(age<1100||points.some((p,i)=>i>0&&Math.hypot(p.x-points[0].x,p.y-points[0].y)>.8)){
      raf=requestAnimationFrame(draw);
    }else{
      active=false;
      ctx.clearRect(0,0,width,height);
    }
  };
  resize();
  window.addEventListener("resize",resize,{passive:true});
  window.addEventListener("pointermove",move,{passive:true});
  window.addEventListener("blur",()=>{active=false;if(raf)cancelAnimationFrame(raf);raf=0;ctx.clearRect(0,0,width,height);});
  document.addEventListener("visibilitychange",()=>{if(document.hidden){active=false;if(raf)cancelAnimationFrame(raf);raf=0;ctx.clearRect(0,0,width,height);}});
})();
