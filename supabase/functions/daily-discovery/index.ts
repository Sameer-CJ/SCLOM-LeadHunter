import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const TAVILY_API_KEY = Deno.env.get("TAVILY_API_KEY") || "";

const SCHEDULER_SECRET = Deno.env.get("SCHEDULER_SECRET") || "";
const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const countries = ["United States", "United Kingdom", "Canada", "Australia", "Pakistan"];
const intent = ['"looking for"', '"need a"', '"seeking"', '"any recommendations"', '"looking to hire"', '"require"'];
const excluded = ["we provide", "our services", "service provider", "digital agency", "marketing agency", "freelancer", "hire our team", "fabric supplier", "we are a textile manufacturer", "wholesale supplier", "job vacancy", "career opportunity", "apply now"];
const services = [
  "online media management", "digital marketing", "digital direct marketing",
  "PDF conversion", "document formatting", "copy paste tasks", "web development",
  "Excel to PDF", "web design", "data entry", "Microsoft Office support",
  "account management", "typing services"
];
const bajwaTerms = [
  "commercial knitting fabric buyer", "fabric dyeing and finishing buyer",
  "ready to use knitted fabric buyer", "fleece fabric buyer",
  "rib fabric buyer", "single jersey interlock 100 500 GSM garment manufacturer buyer"
];
const channels = [
  { platform: "LinkedIn", domains: ["linkedin.com"], tag: "LinkedIn public pages" },
  { platform: "Facebook", domains: ["facebook.com"], tag: "Facebook public pages" },
  { platform: "TikTok", domains: ["tiktok.com"], tag: "TikTok public pages" },
  { platform: "Instagram", domains: ["instagram.com"], tag: "Instagram public pages" },
  { platform: "Google", domains: [], tag: "Public web pages" },
  { platform: "Email", domains: [], tag: "Public business contact pages" }
];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
function clean(value: string, max = 3000) { return String(value || "").replace(/\s+/g, " ").trim().slice(0, max); }
function validHttpUrl(value: string) {
  try { const u = new URL(value); return ["http:", "https:"].includes(u.protocol) ? u.href : ""; }
  catch { return ""; }
}
function extractEmail(text: string) {
  const found = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  return found ? found[0].toLowerCase() : "";
}
function isBuyerSnippet(text: string) {
  const s = text.toLowerCase();
  return intent.some(term => s.includes(term.replaceAll('"', ""))) ||
    ["looking for", "need help", "need someone", "seeking", "recommend", "requirement", "in search of", "anyone who can"].some(term => s.includes(term));
}
function isSeller(text: string) {
  const s = text.toLowerCase();
  return excluded.some(term => s.includes(term));
}
async function fingerprint(value: string) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map(x => x.toString(16).padStart(2, "0")).join("");
}
function makeQueries() {
  const region = "(" + countries.map(country => String.fromCharCode(34) + country + String.fromCharCode(34)).join(" OR ") + ")";
  const daySlot = Math.floor(Date.now() / 86400000) % services.length;\n  const dailyServices = [0, 1, 2].map(offset => services[(daySlot + offset) % services.length]);\n  const serviceQuery = "(" + dailyServices.map(service => JSON.stringify(service)).join(" OR ") + ")";
  const buyerQuery = "(" + intent.join(" OR ") + ")";
  const out: Array<{ workspace: "SCLOM" | "BAJWA"; platform: string; service: string; query: string; domains: string[] }> = [];
  for (const channel of channels) {
    const contact = channel.platform === "Email" ? "(\"contact us\" OR \"contact@\" OR \"info@\" OR \"email\")" : "";
    const query = [serviceQuery, buyerQuery, contact, region].filter(Boolean).join(" ");
    out.push({ workspace: "SCLOM", platform: channel.platform, service: "Multiple SCLOM services", query, domains: channel.domains });
  }
  const fabricQuery = "(" + bajwaTerms.map(term => JSON.stringify(term)).join(" OR ") + ")";
  const bajwaQuery = [fabricQuery, "(\"looking for\" OR \"need supplier\" OR \"sourcing\" OR \"requirement\" OR \"buyer\")", region].join(" ");
  out.push({ workspace: "BAJWA", platform: "Google", service: "Knitted fabric / textile sourcing", query: bajwaQuery, domains: [] });
  return out;
}
async function tavilySearch(query: string, domains: string[]) {
  const response = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ api_key: TAVILY_API_KEY, query, topic: "general", search_depth: "basic", max_results: 10, include_answer: false, include_raw_content: false, ...(domains.length ? { include_domains: domains } : {}) })
  });
  if (!response.ok) throw new Error("Tavily Search returned HTTP " + response.status);
  const data = await response.json();
  return Array.isArray(data.results) ? data.results : [];
}
async function runPool<T>(items: T[], limit: number, task: (item: T) => Promise<void>) {
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      try { await task(items[index]); } catch { /* Individual search failures are counted in the caller. */ }
    }
  });
  await Promise.all(workers);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok");
  if (req.method !== "POST") return json({ error: "POST required" }, 405);
  if (!SCHEDULER_SECRET || req.headers.get("x-scheduler-secret") !== SCHEDULER_SECRET)
    return json({ error: "Unauthorized scheduler request" }, 401);
  if (!TAVILY_API_KEY)
    return json({ error: "Configure the TAVILY_API_KEY Edge Function secret first." }, 503);

  const { data: admins, error: adminError } = await supabase.from("profiles")
    .select("id,email").eq("role", "admin").eq("active", true);
  if (adminError || !admins?.length) return json({ error: "No active LeadHunter administrator is configured." }, 500);

  const queries = makeQueries();
  let resultCount = 0;
  let insertedCount = 0;
  let failedCount = 0;
  const runRows: Array<{ user_id: string; workspace: string; started_at: string; finished_at?: string; query_count: number; result_count: number; inserted_count: number; status: string; error_message: string }> = [];

  for (const admin of admins) {
    for (const workspace of ["SCLOM", "BAJWA"] as const) {
      const run = { user_id: admin.id, workspace, started_at: new Date().toISOString(), finished_at: undefined as string | undefined, query_count: 0, result_count: 0, inserted_count: 0, status: "running", error_message: "" };
      const candidates = new Map<string, Record<string, unknown>>();
      let runFailedCount = 0;
      const selected = queries.filter(q => q.workspace === workspace);
      await runPool(selected, 4, async item => {
        run.query_count++;
        let items: any[];
        try { items = await tavilySearch(item.query, item.domains); }
        catch (error) { failedCount++; runFailedCount++; run.error_message = clean(String(error), 500); return; }
        for (const hit of items) {
          const title = clean(hit.title || "", 180);
          const snippet = clean(hit.content || "", 3000);
          const link = validHttpUrl(hit.url || "");
          if (!title || !snippet || !link || !isBuyerSnippet(snippet) || isSeller(title + " " + snippet)) continue;
          run.result_count++;
          const email = extractEmail(title + " " + snippet);
          const sourceUrl = link;
          const hash = await fingerprint(`${workspace}|${sourceUrl.toLowerCase()}`);
          const key = hash;
          const businessName = title.replace(/\s*[|–-]\s*(LinkedIn|Facebook|Instagram|TikTok).*$/i, "").slice(0, 180);
          const score = Math.min(95, 45 + (email ? 15 : 0) + (snippet.length > 160 ? 10 : 0) + (item.platform !== "Google" ? 10 : 0) + (/(looking for|need|seeking|requirement)/i.test(snippet) ? 15 : 0));
          candidates.set(key, {
            user_id: admin.id, workspace, business_name: businessName,
            platform: item.platform, country: countries.find(c => (title + " " + snippet).toLowerCase().includes(c.toLowerCase())) || "Not specified",
            service: workspace === "BAJWA" ? (bajwaTerms.find(term => (title + " " + snippet).toLowerCase().includes(term.toLowerCase())) || item.service) : (services.find(term => (title + " " + snippet).toLowerCase().includes(term.toLowerCase())) || item.service),
            email, website: "", source_url: sourceUrl, requirement: snippet,
            score, status: "Needs Review", message_draft: "", lead_fingerprint: hash
          });
        }
      });
      const rows = Array.from(candidates.values());
      if (rows.length) {
        const { data, error } = await supabase.from("leads")
          .upsert(rows, { onConflict: "user_id,workspace,lead_fingerprint", ignoreDuplicates: true })
          .select("id");
        if (error) { run.error_message = clean(error.message, 500); failedCount++; runFailedCount++; }
        else { run.inserted_count = data?.length || 0; insertedCount += run.inserted_count; }
      }
      run.status = runFailedCount ? (run.inserted_count ? "partial" : "failed") : "completed";
      run.finished_at = new Date().toISOString();
      runRows.push(run);
      resultCount += run.result_count;
    }
  }
  const { error: logError } = await supabase.from("discovery_runs").insert(runRows);
  if (logError) return json({ error: "Discovery ran but run history could not be saved: " + logError.message, resultCount, insertedCount }, 500);
  return json({ ok: true, queryCount: queries.length, resultCount, insertedCount, failedCount, message: "New prospects were saved as Needs Review. Verify every lead before outreach." });
});
