import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const SUPABASE_URL=Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const GOOGLE_CLIENT_ID=Deno.env.get("GOOGLE_CLIENT_ID")||"";
const GOOGLE_CLIENT_SECRET=Deno.env.get("GOOGLE_CLIENT_SECRET")||"";
const REDIRECT_URI=SUPABASE_URL+"/functions/v1/gmail-oauth-callback";
const APP_RETURN_URL="https://sameer-cj.github.io/SClom/";
const supabase=createClient(SUPABASE_URL,SERVICE_ROLE_KEY,{auth:{persistSession:false}});
function redirect(message:string,ok=false,returnUrl=APP_RETURN_URL){const url=new URL(returnUrl);if(ok)url.searchParams.set("gmail_connected",message);else url.searchParams.set("gmail_error",message);return Response.redirect(url.toString(),302);}
function fromBase64url(value:string){const normalized=value.replace(/-/g,"+").replace(/_/g,"/");const binary=atob(normalized+"=".repeat((4-normalized.length%4)%4));return Uint8Array.from(binary,c=>c.charCodeAt(0));}
async function verifyState(state:string){
  const parts=state.split(".");if(parts.length!==2)throw new Error("Invalid Google authorization state.");
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(GOOGLE_CLIENT_SECRET),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
  const valid=await crypto.subtle.verify("HMAC",key,fromBase64url(parts[1]),new TextEncoder().encode(parts[0]));
  if(!valid)throw new Error("Google authorization state could not be verified.");
  const payload=JSON.parse(new TextDecoder().decode(fromBase64url(parts[0])));
  if(!payload.nonce||!payload.user_id||!["SCLOM","BAJWA"].includes(payload.workspace)||Number(payload.exp)<Date.now())throw new Error("Google authorization session expired. Start Connect Gmail again.");
  try { const target=new URL(payload.return_url); if(target.protocol!=="https:"||target.hostname!=="sameer-cj.github.io") payload.return_url=APP_RETURN_URL; } catch { payload.return_url=APP_RETURN_URL; }
  return payload as {nonce:string;user_id:string;workspace:"SCLOM"|"BAJWA";return_url:string;exp:number};
}
Deno.serve(async req=>{
  if(req.method!=="GET")return new Response("GET required",{status:405});
  const params=new URL(req.url).searchParams;const stateValue=params.get("state")||"";
  if(params.get("error"))return redirect("Google authorization was cancelled or denied.");
  const code=params.get("code")||"";
  if(!code||!stateValue||!GOOGLE_CLIENT_ID||!GOOGLE_CLIENT_SECRET)return redirect("Google did not return an authorization code. Please connect again.");
  let returnUrl=APP_RETURN_URL;
  try{
    const state=await verifyState(stateValue);
    returnUrl=state.return_url||APP_RETURN_URL;
    const {data:stateRow,error:stateReadError}=await supabase.from("gmail_oauth_states").select("nonce,user_id,workspace,expires_at,used_at").eq("nonce",state.nonce).eq("user_id",state.user_id).eq("workspace",state.workspace).gt("expires_at",new Date().toISOString()).is("used_at",null).maybeSingle();
    if(stateReadError||!stateRow)throw new Error("This Google authorization link has expired or was already used. Connect again.");
    const {data:consumed,error:consumeError}=await supabase.from("gmail_oauth_states").update({used_at:new Date().toISOString()}).eq("nonce",state.nonce).is("used_at",null).select("nonce").maybeSingle();
    if(consumeError||!consumed)throw new Error("This Google authorization link has already been used. Connect again.");
    const tokenResponse=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({code,client_id:GOOGLE_CLIENT_ID,client_secret:GOOGLE_CLIENT_SECRET,redirect_uri:REDIRECT_URI,grant_type:"authorization_code"})});
    const tokens=await tokenResponse.json();
    if(!tokenResponse.ok||!tokens.access_token)throw new Error(tokens.error_description||tokens.error||"Google token exchange failed.");
    if(!tokens.refresh_token)throw new Error("Google did not return a refresh token. Remove this app from your Google Account connections and connect again.");
    const profileResponse=await fetch("https://gmail.googleapis.com/gmail/v1/users/me/profile",{headers:{Authorization:"Bearer "+tokens.access_token}});
    const gmailProfile=await profileResponse.json();
    if(!profileResponse.ok||!gmailProfile.emailAddress)throw new Error("Could not verify the connected Gmail account.");
    const gmailEmail=String(gmailProfile.emailAddress).toLowerCase();
    const expectedEmail=state.workspace==="SCLOM"?"naqvishahvlog@gmail.com":"bajwaindustryfsd@gmail.com";
    if(gmailEmail!==expectedEmail)throw new Error("Wrong Gmail account. "+state.workspace+" must connect "+expectedEmail+".");
    const {data:account,error:profileError}=await supabase.from("profiles").select("id,role,active").eq("id",state.user_id).single();
    if(profileError||!account?.active||account.role!=="admin")throw new Error("The LeadHunter owner account is no longer active.");
    const {error:saveError}=await supabase.from("gmail_connections").upsert({user_id:state.user_id,workspace:state.workspace,gmail_email:gmailEmail,refresh_token:tokens.refresh_token,connected_at:new Date().toISOString(),last_synced_at:null,last_sync_status:"Connected",last_sync_message:""},{onConflict:"user_id,workspace"});
    if(saveError)throw new Error("Could not securely save the Gmail connection: "+saveError.message);
    return redirect(state.workspace,true,returnUrl);
  }catch(error){return redirect(error instanceof Error?error.message:"Gmail connection failed.",false,returnUrl);}
});