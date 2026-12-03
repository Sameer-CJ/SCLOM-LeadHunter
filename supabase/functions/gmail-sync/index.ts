import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const SUPABASE_URL=Deno.env.get("SUPABASE_URL")!;
const ANON_KEY=Deno.env.get("SUPABASE_ANON_KEY")||Deno.env.get("SUPABASE_PUBLISHABLE_KEY")||"";
const SERVICE_ROLE_KEY=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const GOOGLE_CLIENT_ID=Deno.env.get("GOOGLE_CLIENT_ID")||"";
const GOOGLE_CLIENT_SECRET=Deno.env.get("GOOGLE_CLIENT_SECRET")||"";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
function json(body:unknown,status=200){return new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});}
function clean(value:string,max=6000){return String(value||"").replace(/\0/g,"").trim().slice(0,max);}
function decodeBase64Url(value:string){const normalized=value.replace(/-/g,"+").replace(/_/g,"/");const binary=atob(normalized+"=".repeat((4-normalized.length%4)%4));const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));return new TextDecoder("utf-8",{fatal:false}).decode(bytes);}
function findBody(payload:any):string{
  if(!payload)return "";
  if(payload.mimeType==="text/plain"&&payload.body?.data)return decodeBase64Url(payload.body.data);
  for(const part of payload.parts||[]){const found=findBody(part);if(found)return found;}
  if(payload.mimeType==="text/html"&&payload.body?.data)return decodeBase64Url(payload.body.data).replace(/<style[\s\S]*?<\/style>/gi," ").replace(/<script[\s\S]*?<\/script>/gi," ").replace(/<[^>]+>/g," ").replace(/&nbsp;/gi," ").replace(/&amp;/gi,"&").replace(/&lt;/gi,"<").replace(/&gt;/gi,">").replace(/\s+/g," ");
  if(payload.body?.data)return decodeBase64Url(payload.body.data);
  return "";
}
function header(headers:any[],name:string){return String(headers?.find(h=>String(h.name).toLowerCase()===name.toLowerCase())?.value||"");}
function parseFrom(value:string){const email=(value.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0]||"").toLowerCase();const name=value.replace(/<[^>]*>/g,"").replace(email,"").replace(/^["'\s]+|["'\s]+$/g,"").trim();return {email,name};}
function makeDraft(workspace:string,incoming:string){
  const lower=incoming.toLowerCase();const optOut=/not interested|no thanks|unsubscribe|stop contacting|remove me|do not contact/.test(lower);
  let opening="Thank you for getting back to us. We'd be happy to understand your requirement in more detail.";
  if(/price|pricing|cost|rate|quote|quotation|budget/.test(lower))opening="Thank you for your reply and interest. We can discuss pricing once we confirm the exact requirement, quantity and specifications.";
  else if(/sample|swatch/.test(lower))opening="Thank you for your interest. We can discuss the suitable sample options and the details needed to proceed.";
  else if(/meeting|call|discuss|talk/.test(lower))opening="Thank you for your reply. We'd be glad to discuss this with you and understand the next steps.";
  else if(optOut)return "Thank you for letting us know. We respect your preference and will not follow up further.\n\nBest regards,\n"+(workspace==="BAJWA"?"Bajwa Industries":"SCLOM | Office & Web Solutions");
  else if(/send details|more information|info|catalog|portfolio/.test(lower))opening="Thank you for your reply. Here are our contact details so we can share the relevant information and discuss your requirement.";
  const details=workspace==="BAJWA"?"To help us guide you accurately, please confirm the fabric type (fleece, rib, single jersey or interlock), required GSM, quantity, colour and delivery destination.":"To help us understand the project, please share the exact scope, expected deliverables, timeline and any useful reference or sample files.";
  const brand=workspace==="BAJWA"?"Bajwa Industries":"SCLOM | Office & Web Solutions";
  const whatsapp=workspace==="BAJWA"?"+92 321 1137545":"+92 308 1600067";
  const email=workspace==="BAJWA"?"bajwaindustryfsd@gmail.com":"naqvishahvlog@gmail.com";
  const website=workspace==="BAJWA"?"https://www.bajwaindustries.co/":"https://sameer-cj.github.io/SClom/";
  return opening+"\n\n"+details+"\n\nBest regards,\n"+brand+"\nWhatsApp: "+whatsapp+"\nEmail: "+email+"\nWebsite: "+website;
}
Deno.serve(async req=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
  if(req.method!=="POST")return json({error:"POST required"},405);
  if(!ANON_KEY||!SERVICE_ROLE_KEY||!GOOGLE_CLIENT_ID||!GOOGLE_CLIENT_SECRET)return json({error:"Gmail integration server configuration is incomplete."},503);
  const authorization=req.headers.get("Authorization")||"";if(!authorization.startsWith("Bearer "))return json({error:"Sign in to LeadHunter first."},401);
  const userClient=createClient(SUPABASE_URL,ANON_KEY,{global:{headers:{Authorization:authorization}},auth:{persistSession:false}});
  const {data:authData,error:authError}=await userClient.auth.getUser();if(authError||!authData.user)return json({error:"Your LeadHunter session is invalid. Sign in again."},401);
  let body:{workspace?:string;action?:string};try{body=await req.json();}catch{return json({error:"Invalid request body."},400);}
  const workspace=body.workspace==="BAJWA"?"BAJWA":body.workspace==="SCLOM"?"SCLOM":"";if(!workspace)return json({error:"Choose SCLOM or BAJWA workspace."},400);
  const service=createClient(SUPABASE_URL,SERVICE_ROLE_KEY,{auth:{persistSession:false}});
  const {data:admin,error:adminError}=await service.from("profiles").select("id,role,active").eq("id",authData.user.id).single();
  if(adminError||!admin?.active||admin.role!=="admin")return json({error:"Only the active LeadHunter owner can read the connected business inboxes."},403);
  const {data:connection,error:connectionError}=await service.from("gmail_connections").select("gmail_email,refresh_token,connected_at,last_synced_at,last_sync_status,last_sync_message").eq("user_id",authData.user.id).eq("workspace",workspace).maybeSingle();
  if(connectionError)return json({error:"Could not read Gmail connection status: "+connectionError.message},500);
  if(body.action==="status")return json({connected:!!connection,email:connection?.gmail_email||"",last_synced_at:connection?.last_synced_at||null,last_sync_status:connection?.last_sync_status||""});
  if(!connection)return json({error:"Connect the "+workspace+" Gmail account first.",connected:false},404);
  try{
    const tokenResponse=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:GOOGLE_CLIENT_ID,client_secret:GOOGLE_CLIENT_SECRET,refresh_token:connection.refresh_token,grant_type:"refresh_token"})});
    const tokenData=await tokenResponse.json();if(!tokenResponse.ok||!tokenData.access_token)throw new Error(tokenData.error_description||tokenData.error||"Google access token refresh failed. Reconnect Gmail.");
    const query=encodeURIComponent("in:inbox newer_than:30d -from:"+connection.gmail_email);
    const listResponse=await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=100&q="+query,{headers:{Authorization:"Bearer "+tokenData.access_token}});
    const listData=await listResponse.json();if(!listResponse.ok)throw new Error(listData.error?.message||"Gmail inbox search failed.");
    const messages=Array.isArray(listData.messages)?listData.messages:[];
    const {data:leads,error:leadsError}=await service.from("leads").select("id,email,business_name,platform").eq("user_id",authData.user.id).eq("workspace",workspace).not("email","is",null);
    if(leadsError)throw new Error("Could not match incoming emails to saved leads: "+leadsError.message);
    const leadByEmail=new Map<string,any>();for(const lead of leads||[]){const email=String(lead.email||"").trim().toLowerCase();if(email&&!leadByEmail.has(email))leadByEmail.set(email,lead);}
    const rows:any[]=[];let unmatched=0;
    for(const item of messages){
      const messageResponse=await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/"+encodeURIComponent(item.id)+"?format=full",{headers:{Authorization:"Bearer "+tokenData.access_token}});
      if(!messageResponse.ok)continue;
      const message=await messageResponse.json();const headers=message.payload?.headers||[];const from=parseFrom(header(headers,"From"));
      if(!from.email||from.email===connection.gmail_email)continue;
      const lead=leadByEmail.get(from.email);if(!lead){unmatched++;continue;}
      const bodyText=clean(findBody(message.payload),6000);if(!bodyText)continue;
      const subject=clean(header(headers,"Subject"),300);const draft=makeDraft(workspace,bodyText);
      rows.push({user_id:authData.user.id,lead_id:lead.id,workspace,business_name:lead.business_name||from.email,platform:"Email",sender_name:from.name,sender_email:from.email,email_subject:subject,incoming_message:bodyText,response_draft:draft,status:"Drafted",received_at:message.internalDate?new Date(Number(message.internalDate)).toISOString():new Date().toISOString(),gmail_message_id:message.id,gmail_thread_id:message.threadId||null});
    }
    let saved=0;
    if(rows.length){const {data,error}=await service.from("lead_replies").upsert(rows,{onConflict:"user_id,gmail_message_id",ignoreDuplicates:true}).select("id");if(error)throw new Error("Could not save incoming email replies: "+error.message);saved=data?.length||0;}
    const now=new Date().toISOString();await service.from("gmail_connections").update({last_synced_at:now,last_sync_status:"Success",last_sync_message:saved+" new matched replies; "+unmatched+" unmatched emails checked."}).eq("user_id",authData.user.id).eq("workspace",workspace);
    return json({ok:true,workspace,account:connection.gmail_email,checked:messages.length,saved,unmatched,message:saved+" new reply/replies saved to "+workspace+" Reply Inbox. Drafts are ready for review; no email was sent."});
  }catch(error){const detail=error instanceof Error?error.message:"Gmail sync failed.";await service.from("gmail_connections").update({last_sync_status:"Error",last_sync_message:detail}).eq("user_id",authData.user.id).eq("workspace",workspace);return json({error:detail},500);}
});