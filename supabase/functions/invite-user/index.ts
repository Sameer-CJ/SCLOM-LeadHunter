import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const corsHeaders = {
  "Access-Control-Allow-Origin": "https://sameer-cj.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
Deno.serve(async (req) => {
  const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...corsHeaders,"Content-Type":"application/json"}});
  if(req.method==="OPTIONS") return new Response("ok",{headers:corsHeaders});
  if(req.method!=="POST") return json({error:"Method not allowed"},405);
  const authHeader=req.headers.get("Authorization");
  if(!authHeader) return json({error:"Sign in required"},401);
  const url=Deno.env.get("SUPABASE_URL")!;
  const callerClient=createClient(url,Deno.env.get("SUPABASE_ANON_KEY")!,{global:{headers:{Authorization:authHeader}}});
  const {data:callerData,error:callerError}=await callerClient.auth.getUser();
  if(callerError||!callerData.user) return json({error:"Invalid session"},401);
  const adminClient=createClient(url,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const {data:profile,error:profileError}=await adminClient.from("profiles").select("email,role,active").eq("id",callerData.user.id).single();
  if(profileError||!profile||profile.role!=="admin"||!profile.active||(profile.email||"").toLowerCase()!=="naqvishahvlog@gmail.com")
    return json({error:"Only the workspace owner can invite users"},403);
  let body:{email?:string}; try{body=await req.json();}catch{return json({error:"Invalid request body"},400);}
  const email=(body.email||"").trim().toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({error:"Enter a valid email address"},400);
  if(email==="naqvishahvlog@gmail.com") return json({error:"This email is already the administrator"},400);
  const {error:inviteError}=await adminClient.auth.admin.inviteUserByEmail(email,{redirectTo:"https://sameer-cj.github.io/SCLOM-LeadHunter/?setup=1",data:{invited_by:callerData.user.id,role:"user"}});
  if(inviteError) return json({error:inviteError.message},400);
  const {error:recordError}=await adminClient.from("access_invites").upsert({email,invited_by:callerData.user.id,status:"pending"},{onConflict:"email"});
  if(recordError) return json({error:"Invite sent, but invitation record could not be saved"},500);
  return json({ok:true,message:"Invitation email sent"});
});
