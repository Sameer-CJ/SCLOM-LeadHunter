const $ = (id) => document.getElementById(id);
const STORAGE_KEY = "sclom_leadhunter_guest_leads_v1";
let activeWorkspace = "SCLOM";
let leads = [];

function message(id, text, error = false) {
  const el = $(id);
  if (!el) return;
  el.textContent = text;
  el.style.color = error ? "var(--red, #ff6b6b)" : "var(--lime, #b7ed3b)";
}
function safeUrl(value) {
  try { const u = new URL(value); return ["https:","http:"].includes(u.protocol) ? u.href : ""; }
  catch { return ""; }
}
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function readSavedLeads() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function persistLeads() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(leads));
    return true;
  } catch {
    message("leadMessage", "Could not save in this browser. Check available storage space or privacy settings.", true);
    return false;
  }
}
function serviceDetails(service, workspace) {
  if (workspace === "BAJWA") return "knitted fabrics including fleece, rib, single jersey and interlock, with dyeing and finishing options";
  const map = {
    "Online Media Management":"social media management and content scheduling",
    "Digital Marketing":"digital marketing and online business promotion",
    "Digital Direct Marketing":"email outreach and direct marketing support",
    "PDF Conversion":"accurate PDF conversion and document processing",
    "Document Formatting":"Microsoft Word document formatting and editing",
    "Copy Paste Tasks":"copy-paste and administrative data processing",
    "Web Development":"website development and web solutions",
    "Excel to PDF":"Excel spreadsheet conversion into formatted PDF files",
    "Web Design":"responsive website design",
    "Data Entry":"data entry and spreadsheet management",
    "Microsoft Office":"Word, Excel and office documentation support",
    "Account Management":"business account administration",
    "Typing":"typing and document preparation"
  };
  return map[service] || "professional office and business support services";
}
function generateMessage(lead) {
  const brand = lead.workspace === "BAJWA" ? "Bajwa Industries, Faisalabad" : "SCLOM | Office & Web Solutions";
  const offering = serviceDetails(lead.service, lead.workspace);
  const requirement = lead.requirement ? "\\n\\nI noticed your public post mentioning: " + lead.requirement.slice(0,500) : "";
  return "Hello " + (lead.business_name || "there") + ",\\n\\nI came across your public post and noticed you may have a requirement related to " + (lead.service || "business support") + "." + requirement + "\\n\\nI'm reaching out from " + brand + ". We provide " + offering + ".\\n\\nWould you be open to sharing a little more about the scope and timeline so we can see whether we may be able to help?\\n\\nBest regards,\\n" + brand;
}
function render() {
  const scoped = leads.filter(x => x.workspace === activeWorkspace);
  $("totalCount").textContent = scoped.length;
  $("reviewCount").textContent = scoped.filter(x => x.status === "Needs Review").length;
  $("contactedCount").textContent = scoped.filter(x => x.status === "Contacted").length;
  $("interestedCount").textContent = scoped.filter(x => x.status === "Interested").length;
  const term = $("searchInput").value.trim().toLowerCase();
  const platform = $("platformFilter").value;
  const status = $("statusFilter").value;
  const filtered = scoped.filter(x => {
    const hay = [x.business_name,x.email,x.website,x.country,x.service,x.requirement,x.platform].join(" ").toLowerCase();
    return (!term || hay.includes(term)) && (platform === "All" || x.platform === platform) && (status === "All" || x.status === status);
  });
  $("leadList").innerHTML = filtered.length ? filtered.map(lead => {
    const msg = lead.message_draft || "";
    const open = safeUrl(lead.source_url) || safeUrl(lead.website);
    return `<article class="lead-card" data-id="${escapeHtml(lead.id)}">
      <div class="lead-card-head"><div><h3>${escapeHtml(lead.business_name)}</h3><p class="lead-meta">${escapeHtml(lead.platform)} · ${escapeHtml(lead.country || "Country unknown")} · ${escapeHtml(lead.service || "Service not set")}</p></div><span class="status">${escapeHtml(lead.status)}</span></div>
      <p class="lead-notes">${escapeHtml(lead.requirement || lead.email || lead.website || "No additional notes")}</p>
      <p class="lead-meta">${lead.email ? "Email: "+escapeHtml(lead.email)+" · " : ""}${lead.website ? "Website available" : "No website recorded"}</p>
      <div class="lead-actions"><button class="generate" data-action="generate">Generate Message</button><button data-action="copy" ${msg ? "" : "disabled"}>Copy Message</button>${open ? `<a class="open" href="${escapeHtml(open)}" target="_blank" rel="noopener noreferrer">Open Lead</a>` : ""}
      <select data-action="status" aria-label="Update status"><option ${lead.status==="Needs Review"?"selected":""}>Needs Review</option><option ${lead.status==="New"?"selected":""}>New</option><option ${lead.status==="Contacted"?"selected":""}>Contacted</option><option ${lead.status==="Interested"?"selected":""}>Interested</option><option ${lead.status==="Not Interested"?"selected":""}>Not Interested</option></select></div>
      ${msg ? `<details><summary>Generated message</summary><pre class="lead-notes">${escapeHtml(msg)}</pre></details>` : ""}
    </article>`;
  }).join("") : '<p class="empty">No leads match this filter yet. Add a prospect above to get started.</p>';
}
function saveLead(event) {
  event.preventDefault();
  const row = {
    id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2)),
    workspace: activeWorkspace,
    business_name: $("businessName").value.trim(),
    platform: $("platform").value,
    country: $("country").value.trim(),
    service: $("service").value.trim(),
    email: $("email").value.trim(),
    website: safeUrl($("website").value),
    source_url: safeUrl($("sourceUrl").value),
    requirement: $("requirement").value.trim(),
    status: "Needs Review",
    score: 0,
    created_at: new Date().toISOString(),
    message_draft: ""
  };
  if (!row.business_name) return;
  leads.unshift(row);
  if (!persistLeads()) { leads.shift(); return; }
  $("leadForm").reset();
  message("leadMessage", "Lead saved in this browser.");
  render();
}
async function handleLeadAction(event) {
  const control = event.target.closest("[data-action]");
  if (!control) return;
  const card = event.target.closest("[data-id]");
  const lead = leads.find(x => x.id === card?.dataset.id);
  if (!lead) return;
  if (control.dataset.action === "generate") {
    lead.message_draft = generateMessage(lead);
    if (persistLeads()) render();
  } else if (control.dataset.action === "copy") {
    if (!lead.message_draft) return;
    try {
      await navigator.clipboard.writeText(lead.message_draft);
      control.textContent = "Copied";
    } catch {
      alert("Clipboard access was blocked by the browser.");
    }
  } else if (control.dataset.action === "status") {
    lead.status = control.value;
    if (persistLeads()) render();
  }
}
$("leadForm").addEventListener("submit", saveLead);
$("leadList").addEventListener("click", handleLeadAction);
$("leadList").addEventListener("change", handleLeadAction);
$("searchInput").addEventListener("input", render);
$("platformFilter").addEventListener("change", render);
$("statusFilter").addEventListener("change", render);
document.querySelectorAll("[data-workspace]").forEach(btn => btn.addEventListener("click", () => {
  activeWorkspace = btn.dataset.workspace;
  document.querySelectorAll("[data-workspace]").forEach(x => x.classList.toggle("active",x===btn));
  $("leadForm").reset();
  message("leadMessage", "");
  render();
}));
leads = readSavedLeads();
render();