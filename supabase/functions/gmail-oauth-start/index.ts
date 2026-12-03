import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const GOOGLE_CLIENT_ID = Deno.env.get("GOOGLE_CLIENT_ID") || "";
const GOOGLE_CLIENT_SECRET = Deno.env.get("GOOGLE_CLIENT_SECRET") || "";
const REDIRECT_URI = SUPABASE_URL + "/functions/v1/gmail-oauth-callback";
const APP_RETURN_URL = "https://sameer-cj.github.io/SClom/";
const cors = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
function json(body: unknown, status = 200) { return new Response(JSON.stringify(body), {status,headers:{...cors,"Content-Type":"application/json"}}); }
function base64url(bytes: Uint8Array) { let binary=""; bytes.forEach(b=>binary+=String.fromCharCode(b)); return btoa(binary).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,""); }
async function signState(payload: Record<string,unknown>) {
  const encoded=base64url(new TextEncoder().encode(JSON.stringify(payload)));
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(GOOGLE_CLIENT_SECRET),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const signature=new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(encoded)));
  return encoded+"."+base64url(signature);
}
Deno.serve(async req=>{
  if(req.method==="OPTIONS") return new Response("ok",{headers:cors});
  if(req.method!=="POST") return json({error:"POST required"},405);
  if(!GOOGLE_CLIENT_ID||!GOOGLE_CLIENT_SECRET||!SERVICE_ROLE_KEY||!ANON_KEY) return json({error:"Google OAuth or Supabase server configuration is incomplete."},503);
  const authorization=req.headers.get("Authorization")||"";
  if(!authorization.startsWith("Bearer ")) return json({error:"Sign in to LeadHunter first."},401);
  const userClient=createClient(SUPABASE_URL,ANON_KEY,{global:{headers:{Authorization:authorization}},auth:{persistSession:false}});
  const {data:authData,error:authError}=await userClient.auth.getUser();
  if(authError||!authData.user) return json({error:"Your LeadHunter session is invalid. Sign in again."},401);
  const service=createClient(SUPABASE_URL,SERVICE_ROLE_KEY,{auth:{persistSession:false}});
  const {data:profile,error:profileError}=await service.from("profiles").select("id,email,role,active").eq("id",authData.user.id).single();
  if(profileError||!profile?.active||profile.role!=="admin") return json({error:"Only the active LeadHunter owner can connect the two business inboxes."},403);
  let body:{workspace?:string;return_url?:string}; try{body=await req.json();}catch{return json({error:"Invalid request body."},400);}
  const workspace=body.workspace==="BAJWA"?"BAJWA":body.workspace==="SCLOM"?"SCLOM":"";
  if(!workspace) return json({error:"Choose SCLOM or BAJWA workspace."},400);
  const referer=req.headers.get("Referer")||"";
  const origin=req.headers.get("Origin")||"";
  let returnUrl="https://sameer-cj.github.io/SClom/";
  try { const candidate=new URL(body.return_url||referer); if(candidate.protocol==="https:"&&candidate.hostname==="sameer-cj.github.io"){candidate.search="";candidate.hash="";returnUrl=candidate.toString();} else if(origin==="https://sameer-cj.github.io") returnUrl=origin+"/SClom/"; } catch { if(origin==="https://sameer-cj.github.io") returnUrl=origin+"/SClom/"; }
  const nonce=crypto.randomUUID();
  const expiresAt=new Date(Date.now()+10*60*1000).toISOString();
  const {error:stateError}=await service.from("gmail_oauth_states").insert({nonce,user_id:authData.user.id,workspace,expires_at:expiresAt});
  if(stateError) return json({error:"Could not prepare a secure Google sign-in. Apply gmail-integration-schema.sql first. "+stateError.message},500);
  const state=await signState({nonce,user_id:authData.user.id,workspace,return_url:returnUrl,exp:Date.now()+10*60*1000});
  const params=new URLSearchParams({client_id:GOOGLE_CLIENT_ID,redirect_uri:REDIRECT_URI,response_type:"code",scope:"openid email https://www.googleapis.com/auth/gmail.readonly",access_type:"offline",prompt:"consent",include_granted_scopes:"true",state});
  return json({authorization_url:"https://accounts.google.com/o/oauth2/v2/auth?"+params.toString(),workspace});
});