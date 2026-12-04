import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://sameer-cj.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "Sign in required" }, 401);
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) return json({ error: "Server configuration is incomplete" }, 500);

  const callerClient = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } } });
  const { data: callerData, error: callerError } = await callerClient.auth.getUser();
  if (callerError || !callerData.user) return json({ error: "Invalid session" }, 401);

  const adminClient = createClient(url, serviceKey);
  const { data: adminProfile, error: profileError } = await adminClient
    .from("profiles").select("email,role,active").eq("id", callerData.user.id).single();
  if (profileError || !adminProfile || adminProfile.role !== "admin" || !adminProfile.active ||
      (adminProfile.email || "").toLowerCase() !== "naqvishahvlog@gmail.com") {
    return json({ error: "Only the registered workspace owner can manage users" }, 403);
  }

  let body: { action?: string; targetUserId?: string; email?: string; confirmDelete?: boolean };
  try { body = await req.json(); } catch { return json({ error: "Invalid request body" }, 400); }
  const action = body.action;
  const targetId = (body.targetUserId || "").trim();
  if (!targetId || targetId === callerData.user.id) return json({ error: "You cannot manage or delete your own administrator account" }, 400);

  const { data: target, error: targetError } = await adminClient
    .from("profiles").select("id,email,role,active").eq("id", targetId).maybeSingle();
  if (targetError || !target) return json({ error: "User account not found" }, 404);
  if (target.role === "admin" || (target.email || "").toLowerCase() === "naqvishahvlog@gmail.com") {
    return json({ error: "The workspace owner account is protected" }, 403);
  }

  if (action === "reset") {
    const resetClient = createClient(url, anonKey);
    const { error } = await resetClient.auth.resetPasswordForEmail(target.email, {
      redirectTo: "https://sameer-cj.github.io/SCLOM-LeadHunter/?setup=1"
    });
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true, message: "Password reset email sent to " + target.email });
  }

  if (action === "edit") {
    const email = (body.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Enter a valid email address" }, 400);
    if (email === "naqvishahvlog@gmail.com") return json({ error: "This email is reserved for the administrator" }, 400);
    const { data: duplicate } = await adminClient.from("profiles").select("id").eq("email", email).neq("id", targetId).maybeSingle();
    if (duplicate) return json({ error: "Another user already has this email address" }, 409);
    const { error: authError } = await adminClient.auth.admin.updateUserById(targetId, { email, email_confirm: true });
    if (authError) return json({ error: authError.message }, 400);
    const { error: updateError } = await adminClient.from("profiles").update({ email }).eq("id", targetId);
    if (updateError) return json({ error: "Login email changed, but profile update failed: " + updateError.message }, 500);
    await adminClient.from("access_invites").update({ email }).eq("email", target.email);
    return json({ ok: true, message: "User email updated to " + email });
  }

  if (action === "delete") {
    if (body.confirmDelete !== true) return json({ error: "Deletion confirmation is required" }, 400);
    const email = (target.email || "").toLowerCase();

    // Archive ownership before deleting Auth user. The workspace field stays intact.
    for (const table of ["leads", "outreach_logs", "lead_replies"]) {
      const { error } = await adminClient.from(table)
        .update({ archived_owner_email: email, user_id: null })
        .eq("user_id", targetId);
      if (error && !["42P01", "PGRST205"].includes(error.code || "") && !error.message.toLowerCase().includes("does not exist")) {
        return json({ error: "Could not preserve " + table + " history: " + error.message }, 500);
      }
    }
    await adminClient.from("access_invites").update({ status: "revoked" }).eq("email", email);
    const { error: deleteError } = await adminClient.auth.admin.deleteUser(targetId);
    if (deleteError) return json({ error: "History was archived, but account deletion failed: " + deleteError.message }, 500);
    return json({ ok: true, message: "User deleted. SCLOM/Bajwa leads, replies and outreach history have been preserved." });
  }

  return json({ error: "Unsupported user action" }, 400);
});
