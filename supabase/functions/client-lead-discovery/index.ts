import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const url = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const tavilyKey = Deno.env.get("TAVILY_API_KEY") || "";
const adminDb = createClient(url, serviceKey, { auth: { persistSession: false } });

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const clean = (v: unknown, max = 1200) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const canonical = (value: string) => {
  try { const u = new URL(value); return u.hostname.toLowerCase().replace(/^www\./, "") + u.pathname.replace(/\/+$/, "").toLowerCase(); }
  catch { return ""; }
};
const normalize = (value: string) => clean(value, 250).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const fingerprint = async (value: string) => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map(x => x.toString(16).padStart(2, "0")).join("");
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok");
  if (req.method !== "POST") return json({ error: "POST required" }, 405);
  if (!tavilyKey) return json({ error: "TAVILY_API_KEY Edge Function secret is missing." }, 503);

  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Sign in as a LeadHunter administrator first." }, 401);

  const authClient = createClient(url, anonKey, { auth: { persistSession: false } });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData.user) return json({ error: "Invalid login session." }, 401);

  const { data: adminProfile } = await adminDb.from("profiles")
    .select("id,role,active").eq("id", authData.user.id).maybeSingle();
  if (!adminProfile || adminProfile.role !== "admin" || !adminProfile.active)
    return json({ error: "Only an active LeadHunter administrator can run discovery." }, 403);

  let requestId = "";
  try { requestId = clean((await req.json()).request_id, 80); }
  catch { return json({ error: "A valid request_id is required." }, 400); }
  if (!requestId) return json({ error: "A valid request_id is required." }, 400);

  const { data: leadRequest, error: requestError } = await adminDb.from("lead_requests")
    .select("*").eq("id", requestId).maybeSingle();
  if (requestError || !leadRequest) return json({ error: "Lead request not found." }, 404);
  if (leadRequest.status !== "Approved") return json({ error: "Approve this request before running discovery." }, 409);

  const [{ data: business, error: businessError }, { data: subscription, error: subError }] = await Promise.all([
    adminDb.from("client_businesses").select("*").eq("id", leadRequest.business_id).maybeSingle(),
    adminDb.from("lead_subscriptions").select("*").eq("id", leadRequest.subscription_id).maybeSingle()
  ]);
  if (businessError || !business || business.status !== "Active") return json({ error: "Client business is missing or not approved." }, 409);
  if (subError || !subscription || subscription.client_user_id !== leadRequest.client_user_id ||
      subscription.status !== "Active" || !subscription.expires_at || new Date(subscription.expires_at) <= new Date())
    return json({ error: "Client subscription is not active." }, 409);
  const remaining = subscription.lead_limit - subscription.leads_delivered;
  if (leadRequest.requested_leads > remaining) return json({ error: "Requested quantity exceeds remaining subscription quota." }, 409);

  const targeting = leadRequest.targeting || {};
  const countries = clean(targeting.countries || (business.target_countries || []).join(", "), 400);
  const buyers = clean(targeting.buyers || (business.buyer_types || []).join(", "), 400);
  const platforms = clean(targeting.platforms || "Google, LinkedIn, company websites", 250);
  const instructions = clean(targeting.instructions || business.notes || "", 900);
  const products = clean(business.products_services, 500);
  const industry = clean(business.industry, 180);
  const businessName = clean(business.business_name, 160);
  const query = [
    '"looking for" OR "need supplier" OR "seeking" OR "request for quotation" OR "bulk purchase" OR "hiring"',
    products, industry, buyers, countries, instructions,
    'buyer prospect customer company contact requirement'
  ].filter(Boolean).join(" ");

  await adminDb.from("lead_requests").update({ status: "Processing", updated_at: new Date().toISOString() }).eq("id", requestId);

  try {
    const response = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: tavilyKey, query, topic: "general", search_depth: "advanced",
        max_results: Math.min(20, Math.max(10, leadRequest.requested_leads * 2)),
        include_answer: false, include_raw_content: false
      })
    });
    if (!response.ok) throw new Error("Tavily search failed with HTTP " + response.status);
    const payload = await response.json();
    const results = Array.isArray(payload.results) ? payload.results : [];

    const { data: existing, error: existingError } = await adminDb.from("leads")
      .select("lead_fingerprint").eq("workspace", "SCLOM").limit(10000);
    if (existingError) throw new Error(existingError.message);
    const seen = new Set((existing || []).map((x: any) => x.lead_fingerprint).filter(Boolean));
    const rows: Record<string, unknown>[] = [];
    let duplicateCount = 0;

    for (const hit of results) {
      if (rows.length >= leadRequest.requested_leads) break;
      const title = clean(hit.title, 180);
      const snippet = clean(hit.content, 2400);
      let sourceUrl = "";
      try {
        const parsed = new URL(String(hit.url || ""));
        if (["http:", "https:"].includes(parsed.protocol)) sourceUrl = parsed.href;
      } catch {}
      if (!title || !snippet || !sourceUrl) continue;
      const combined = (title + " " + snippet).toLowerCase();
      if (["we provide", "our services", "we manufacture", "we supply", "hire our team", "service provider"].some(x => combined.includes(x))) continue;
      const emailMatch = combined.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i);
      const email = emailMatch ? emailMatch[0].toLowerCase() : "";
      const name = title.replace(/\s*[|–-]\s*(linkedin|facebook|instagram|tiktok).*$/i, "").slice(0, 180);
      const sourceKey = canonical(sourceUrl);
      const identity = email ? "email:" + email : sourceKey ? "source:" + sourceKey : "name:" + normalize(name);
      const hash = await fingerprint("SCLOM|client-request|" + identity);
      if (seen.has(hash)) { duplicateCount++; continue; }
      seen.add(hash);
      const country = (business.target_countries || []).find((c: string) =>
        (title + " " + snippet).toLowerCase().includes(String(c).toLowerCase())) || countries.split(",")[0]?.trim() || "Not specified";
      rows.push({
        user_id: adminProfile.id, workspace: "SCLOM", business_name: name || businessName,
        platform: /linkedin\.com/i.test(sourceUrl) ? "LinkedIn" : /facebook\.com/i.test(sourceUrl) ? "Facebook" : "Google",
        country: clean(country, 100), service: clean(products || industry || "Client targeted discovery", 180),
        email, website: "", source_url: sourceUrl, requirement: snippet,
        score: Math.min(98, 55 + (email ? 15 : 0) + (/(looking for|need|seeking|rfq|requirement|procurement|bulk purchase)/i.test(snippet) ? 15 : 0)),
        status: "Needs Review", message_draft: "", lead_fingerprint: hash
      });
    }

    let insertedCount = 0;
    if (rows.length) {
      const { data, error } = await adminDb.from("leads")
        .upsert(rows, { onConflict: "workspace,lead_fingerprint", ignoreDuplicates: true })
        .select("id");
      if (error) throw new Error(error.message);
      insertedCount = data?.length || 0;
    }
    await adminDb.from("lead_requests").update({
      status: "Completed",
      admin_notes: clean("Targeted discovery complete: " + insertedCount + " new leads saved for manual review; " + duplicateCount + " duplicates skipped.", 1000),
      updated_at: new Date().toISOString()
    }).eq("id", requestId);
    return json({ ok: true, request_id: requestId, inserted_count: insertedCount, duplicate_count: duplicateCount, results_checked: results.length, platforms_requested: platforms });
  } catch (error) {
    const message = clean(error instanceof Error ? error.message : error, 1000);
    await adminDb.from("lead_requests").update({ status: "Approved", admin_notes: "Discovery error: " + message, updated_at: new Date().toISOString() }).eq("id", requestId);
    return json({ error: message }, 500);
  }
});
