import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./supabase-config.js";
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const $ = (id) => document.getElementById(id);
let getContext = () => ({user:null,leads:[],workspace:"SCLOM"});
let wired = false;
const contacts = {
  BAJWA: {brand:"Bajwa Industries",whatsapp:"+92 321 1137545",email:"bajwaindustryfsd@gmail.com",website:"https://www.bajwaindustries.co/"},
  SCLOM: {brand:"SCLOM | Office & Web Solutions",whatsapp:"+92 308 1600067",email:"naqvishahvlog@gmail.com",website:"https://sameer-cj.github.io/SClom/"}
};
function esc(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function buildReply(row){
  const c=contacts[row.workspace]||contacts.SCLOM;
  const incoming=String(row.incoming_message||"").toLowerCase();
  const optOut=/not interested|no thanks|unsubscribe|stop contacting|remove me|do not contact/.test(incoming);
  let opening="Thank you for getting back to us. We'd be happy to understand your requirement in more detail.";
  if(/price|pricing|cost|rate|quote|quotation|budget/.test(incoming)) opening="Thank you for your reply and interest. We can discuss pricing once we confirm the exact requirement, quantity and specifications.";
  else if(/sample|swatch/.test(incoming)) opening="Thank you for your interest. We can discuss the suitable sample options and the details needed to proceed.";
  else if(/meeting|call|discuss|talk/.test(incoming)) opening="Thank you for your reply. We'd be glad to discuss this with you and understand the next steps.";
  else if(optOut) return "Thank you for letting us know. We respect your preference and will not follow up further.\n\nBest regards,\n"+c.brand;
  else if(/send details|more information|info|catalog|portfolio/.test(incoming)) opening="Thank you for your reply. Here are our contact details so we can share the relevant information and discuss your requirement.";
  const nextStep=row.workspace==="BAJWA"
    ?"To help us guide you accurately, please confirm the fabric type (fleece, rib, single jersey or interlock), required GSM, quantity, colour and delivery destination."
    :"To help us understand the project, please share the exact scope, expected deliverables, timeline and any useful reference or sample files.";
  return opening+"\n\nRegarding your message: \""+String(row.incoming_message||"").trim().slice(0,350)+"\"\n\n"+nextStep+"\n\nBest regards,\n"+c.brand+"\nWhatsApp: "+c.whatsapp+"\nEmail: "+c.email+"\nWebsite: "+c.website;
}
function message(text,error=false){const el=$("replyFormMessage");if(el){el.textContent=text;el.style.color=error?"#ff7777":"var(--lime)";}}
function gmailMessage(text,error=false){const el=$("gmailConnectionMessage");if(el){el.textContent=text;el.style.color=error?"#ff7777":"var(--lime)";}}
async function refreshGmailStatus(workspace){
  const status=$("gmailConnectionStatus");const connect=$("connectGmailBtn");const sync=$("syncGmailBtn");
  if(status)status.textContent="Checking connection…";
  const {data,error}=await supabase.functions.invoke("gmail-sync",{body:{workspace,action:"status"}});
  if(error||data?.error){if(status)status.textContent="Gmail connection status unavailable";if(connect)connect.hidden=false;if(sync)sync.hidden=true;return;}
  if(data.connected){
    if(status)status.textContent="Connected: "+data.email+(data.last_synced_at?" · Last checked "+new Date(data.last_synced_at).toLocaleString():" · Not checked yet");
    if(connect)connect.hidden=true;if(sync)sync.hidden=false;
  }else{
    if(status)status.textContent="Not connected";
    if(connect)connect.hidden=false;if(sync)sync.hidden=true;
  }
}
async function connectGmail(){
  const {workspace}=getContext();const button=$("connectGmailBtn");if(button)button.disabled=true;
  gmailMessage("Opening secure Google authorization…");
  const {data,error}=await supabase.functions.invoke("gmail-oauth-start",{body:{workspace,return_url:window.location.href}});
  if(error||!data?.authorization_url){gmailMessage(data?.error||error?.message||"Could not start Google authorization.",true);if(button)button.disabled=false;return;}
  window.location.assign(data.authorization_url);
}
async function syncGmail(){
  const {workspace}=getContext();const button=$("syncGmailBtn");if(button)button.disabled=true;
  gmailMessage("Checking the "+workspace+" Gmail inbox…");
  const {data,error}=await supabase.functions.invoke("gmail-sync",{body:{workspace,action:"sync"}});
  if(error||data?.error){gmailMessage(data?.error||error?.message||"Gmail check failed.",true);if(button)button.disabled=false;return;}
  gmailMessage(data.message||"Inbox checked.");
  await showReplyInbox();
  if(button)button.disabled=false;
}
export function initReplyInbox(context){
  getContext=context.getContext;
  if(wired)return;wired=true;
  $("incomingReplyForm")?.addEventListener("submit",saveIncomingReply);
  $("replyInboxList")?.addEventListener("click",handleReplyAction);
  $("connectGmailBtn")?.addEventListener("click",connectGmail);
  $("syncGmailBtn")?.addEventListener("click",syncGmail);
}
export async function showReplyInbox(){
  const {user,leads,workspace}=getContext();
  if(!user)return;
  const select=$("replyLead");if(!select)return;
  const oauthUrl=new URL(window.location.href);
  const connected=oauthUrl.searchParams.get("gmail_connected");
  const oauthError=oauthUrl.searchParams.get("gmail_error");
  if(connected){gmailMessage("Google account connected for "+connected+".");oauthUrl.searchParams.delete("gmail_connected");history.replaceState(null,"",oauthUrl.pathname+oauthUrl.search+oauthUrl.hash);}
  if(oauthError){gmailMessage(oauthError,true);oauthUrl.searchParams.delete("gmail_error");history.replaceState(null,"",oauthUrl.pathname+oauthUrl.search+oauthUrl.hash);}
  const selected=select.value;
  const options=leads.filter(x=>x.workspace===workspace).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.business_name)+' · '+esc(x.platform)+'</option>').join("");
  select.innerHTML='<option value="">Select a saved lead</option>'+options;
  if(leads.some(x=>x.id===selected&&x.workspace===workspace))select.value=selected;
  const {data,error}=await supabase.from("lead_replies").select("*").eq("user_id",user.id).eq("workspace",workspace).order("received_at",{ascending:false}).limit(100);
  const list=$("replyInboxList");if(error){list.innerHTML='<p class="empty">Reply inbox database setup is required. Run reply-inbox-schema.sql in Supabase.</p>';$("replyInboxCount").textContent="SETUP REQUIRED";return;}
  const rows=data||[];$("replyInboxCount").textContent=rows.length+" REPLIES";
  list.innerHTML=rows.length?rows.map(row=>'<article class="reply-card" data-reply-id="'+esc(row.id)+'"><div class="reply-card-head"><div><h3>'+esc(row.business_name)+(row.sender_name?' · '+esc(row.sender_name):'')+'</h3><p class="reply-meta">'+esc(row.workspace)+' · '+esc(row.platform)+' · '+esc(new Date(row.received_at).toLocaleString())+'</p>'+(row.sender_email?'<p class="reply-meta">'+esc(row.sender_email)+(row.email_subject?' · '+esc(row.email_subject):'')+'</p>':'')+'</div><span class="reply-badge">'+esc(row.status)+'</span></div><p>'+esc(row.incoming_message)+'</p>'+(row.response_draft?'<div class="reply-draft"><strong>Prepared response</strong><pre>'+esc(row.response_draft)+'</pre></div>':'')+'<div class="reply-actions"><button data-reply-action="generate">Generate Reply</button>'+(row.response_draft?'<button data-reply-action="copy" class="primary">Copy Reply</button>':'')+'<button data-reply-action="replied">Mark Replied</button></div></article>').join(""):'<p class="empty">No incoming replies saved yet for '+esc(workspace)+'.</p>';
  await refreshGmailStatus(workspace);
}
async function saveIncomingReply(event){
  event.preventDefault();const {user,leads}=getContext();const lead=leads.find(x=>x.id===$("replyLead").value);
  if(!user||!lead){message("Choose a saved lead first.",true);return;}
  const incoming=$("incomingReplyText").value.trim();if(!incoming){message("Paste the incoming reply first.",true);return;}
  const row={user_id:user.id,lead_id:lead.id,workspace:lead.workspace,business_name:lead.business_name,platform:lead.platform||"Other",sender_name:$("replySender").value.trim(),incoming_message:incoming,status:"Unread"};
  const {error}=await supabase.from("lead_replies").insert(row);
  if(error){message("Could not save reply: "+error.message,true);return;}
  $("incomingReplyForm").reset();message("Incoming reply saved. Generate its business-specific response below.");await showReplyInbox();
}
async function handleReplyAction(event){
  const button=event.target.closest("[data-reply-action]");if(!button)return;
  const card=button.closest("[data-reply-id]");const {user}=getContext();if(!card||!user)return;
  const {data:row,error}=await supabase.from("lead_replies").select("*").eq("id",card.dataset.replyId).eq("user_id",user.id).single();
  if(error||!row)return;
  if(button.dataset.replyAction==="generate"){
    const draft=buildReply(row);
    const {error:updateError}=await supabase.from("lead_replies").update({response_draft:draft,status:"Drafted"}).eq("id",row.id).eq("user_id",user.id);
    if(updateError){alert("Could not save response draft: "+updateError.message);return;}
  }else if(button.dataset.replyAction==="copy"){
    if(!row.response_draft)return;
    try{await navigator.clipboard.writeText(row.response_draft);button.textContent="Copied";}catch{alert("Clipboard access was blocked by the browser.");return;}
  }else if(button.dataset.replyAction==="replied"){
    const {error:updateError}=await supabase.from("lead_replies").update({status:"Replied"}).eq("id",row.id).eq("user_id",user.id);
    if(updateError){alert(updateError.message);return;}
  }
  await showReplyInbox();
}