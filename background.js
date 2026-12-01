importScripts("campaign-engine.js");

const DEFAULT_DATA = {
  leads: [],
  scanResults: [],
  settings: {
    country: "Worldwide",
    service: "",
    industry: ""
  }
};

async function initializeStorage() {
  const data = await chrome.storage.local.get([
    "leads",
    "scanResults",
    "settings"
  ]);

  const updates = {};

  for (const [key, value] of Object.entries(DEFAULT_DATA)) {
    if (data[key] === undefined) {
      updates[key] = value;
    }
  }

  if (Object.keys(updates).length) {
    await chrome.storage.local.set(updates);
  }
}

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeWebUrl(value) {
  const input = normalizeText(value);
  if (!input) return "";
  try {
    const url = new URL(input);
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

function normalizeLead(lead) {
  return {
    id: lead.id || crypto.randomUUID(),
    business: normalizeText(lead.business || lead.name),
    website: normalizeWebUrl(lead.website),
    email: normalizeText(lead.email).toLowerCase(),
    country: normalizeText(lead.country),
    platform: normalizeText(lead.platform || lead.source),
    service: normalizeText(lead.service || lead.services?.[0]),
    businessType: normalizeText(lead.businessType || "SCLOM"),
    messageDraft: normalizeText(lead.messageDraft),
    services: Array.isArray(lead.services)
      ? lead.services.filter(service => typeof service === "string").slice(0, 13)
      : [],
    score: Math.max(0, Math.min(100, Number(lead.score) || 0)),
    priority: normalizeText(lead.priority || lead.classification),
    sourceUrl: normalizeWebUrl(lead.sourceUrl),
    notes: normalizeText(lead.notes || lead.requirement || lead.text),
    status: lead.status || "New",
    createdAt: lead.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

function isDuplicate(existing, incoming) {
  const emailMatch =
    incoming.email &&
    existing.email &&
    incoming.email.toLowerCase() === existing.email.toLowerCase();

  const websiteMatch =
    incoming.website &&
    existing.website &&
    incoming.website.toLowerCase().replace(/\/$/, "") ===
      existing.website.toLowerCase().replace(/\/$/, "");

  const sourceAndContentMatch =
    incoming.sourceUrl &&
    existing.sourceUrl &&
    incoming.sourceUrl === existing.sourceUrl &&
    normalizeText(incoming.notes).slice(0, 180).toLowerCase() ===
      normalizeText(existing.notes).slice(0, 180).toLowerCase();

  return emailMatch || websiteMatch || sourceAndContentMatch;
}

async function getLeads() {
  const data = await chrome.storage.local.get("leads");
  return Array.isArray(data.leads)
    ? data.leads.filter(lead => lead && typeof lead === "object" && !Array.isArray(lead))
    : [];
}

async function saveLeads(input) {
  const incoming = Array.isArray(input) ? input : [input];
  const existing = await getLeads();

  const saved = [];
  const skipped = [];

  for (const item of incoming) {
    if (!item || typeof item !== "object") {
      skipped.push(item);
      continue;
    }

    const lead = normalizeLead(item);

    if (!lead.business && !lead.email && !lead.website && !lead.sourceUrl) {
      skipped.push(item);
      continue;
    }

    if (existing.some(oldLead => isDuplicate(oldLead, lead))) {
      skipped.push(lead);
      continue;
    }

    existing.push(lead);
    saved.push(lead);
  }

  await chrome.storage.local.set({ leads: existing });

  return {
    success: true,
    savedCount: saved.length,
    skippedCount: skipped.length,
    saved
  };
}

async function updateLead(id, changes) {
  if (typeof id !== "string" || !id.trim() ||
      !changes || typeof changes !== "object" || Array.isArray(changes)) {
    return { success: false, error: "Invalid lead update." };
  }

  const leads = await getLeads();
  const index = leads.findIndex(lead => lead && lead.id === id);

  if (index === -1) {
    return { success: false, error: "Lead not found" };
  }

  const safeChanges = { ...changes };
  delete safeChanges.id;
  delete safeChanges.createdAt;

  if (Object.hasOwn(safeChanges, "website")) {
    safeChanges.website = normalizeWebUrl(safeChanges.website);
  }
  if (Object.hasOwn(safeChanges, "sourceUrl")) {
    safeChanges.sourceUrl = normalizeWebUrl(safeChanges.sourceUrl);
  }
  if (Object.hasOwn(safeChanges, "email")) {
    safeChanges.email = normalizeText(safeChanges.email).toLowerCase();
  }

  leads[index] = {
    ...leads[index],
    ...safeChanges,
    id,
    updatedAt: new Date().toISOString()
  };

  await chrome.storage.local.set({ leads });

  return { success: true, lead: leads[index] };
}

async function deleteLead(id) {
  const leads = await getLeads();
  const updated = leads.filter(lead => lead.id !== id);

  await chrome.storage.local.set({ leads: updated });

  return {
    success: true,
    deleted: leads.length !== updated.length
  };
}

async function createDraft(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { success: false, error: "Invalid draft data." };
  }

  const stored = await chrome.storage.local.get("drafts");
  const drafts = Array.isArray(stored.drafts) ? stored.drafts : [];

  const draft = {
    ...data,
    id: crypto.randomUUID(),
    status: "Draft",
    createdAt: new Date().toISOString()
  };

  drafts.push(draft);
  await chrome.storage.local.set({ drafts });

  return { success: true, draft };
}

async function getStats() {
  const data = await chrome.storage.local.get([
    "leads",
    "scanResults",
    "sclom_outreach_data",
    "drafts"
  ]);

  const leads = Array.isArray(data.leads)
    ? data.leads.filter(lead => lead && typeof lead === "object" && !Array.isArray(lead))
    : [];
  const scans = Array.isArray(data.scanResults)
    ? data.scanResults.filter(scan => scan && typeof scan === "object" && !Array.isArray(scan))
    : [];
  const outreachDrafts = data.sclom_outreach_data?.drafts;
  const rawDrafts = Array.isArray(outreachDrafts)
    ? outreachDrafts
    : (Array.isArray(data.drafts) ? data.drafts : []);
  const drafts = rawDrafts.filter(draft => draft && typeof draft === "object" && !Array.isArray(draft));

  return {
    totalLeads: leads.length,
    totalScans: scans.length,
    totalDrafts: drafts.length,
    pendingDrafts: drafts.filter(draft =>
      ["pending_approval", "Pending Approval"].includes(draft.status)
    ).length,
    newLeads: leads.filter(lead => lead && lead.status === "New").length
  };
}

async function saveScanResult(result) {
  if (!result || typeof result !== "object" || Array.isArray(result)) {
    return { success: false, error: "Invalid scan result." };
  }
  const data = await chrome.storage.local.get("scanResults");
  const results = Array.isArray(data.scanResults)
    ? data.scanResults.filter(scan => scan && typeof scan === "object" && !Array.isArray(scan))
    : [];

  const record = {
    id: crypto.randomUUID(),
    platform: normalizeText(result.platform),
    pageUrl: normalizeWebUrl(result.pageUrl),
    candidates: Array.isArray(result.candidates)
      ? result.candidates.filter(candidate => candidate && typeof candidate === "object" && !Array.isArray(candidate)).slice(0, 500)
      : [],
    scannedAt: new Date().toISOString()
  };

  results.unshift(record);

  // Keep only the latest 100 scan records.
  await chrome.storage.local.set({
    scanResults: results.slice(0, 100)
  });

  return { success: true, record };
}

async function getScanResults() {
  const data = await chrome.storage.local.get("scanResults");
  return Array.isArray(data.scanResults)
    ? data.scanResults.filter(scan => scan && typeof scan === "object" && !Array.isArray(scan))
    : [];
}

async function restoreFollowUpAlarms() {
  const stored = await chrome.storage.local.get("sclom_outreach_data");
  const rawOutreach = stored.sclom_outreach_data;
  const outreach = rawOutreach && typeof rawOutreach === "object" && !Array.isArray(rawOutreach)
    ? rawOutreach
    : {};
  const followUps = Array.isArray(outreach.followUps) ? outreach.followUps : [];
  const now = Date.now();
  let changed = false;

  for (const item of followUps) {
    if (!item || typeof item !== "object" || item.status !== "scheduled" || !item.id) continue;

    const dueTime = new Date(item.date).getTime();
    if (!Number.isFinite(dueTime)) continue;

    if (dueTime <= now) {
      item.status = "due";
      item.dueAt = item.dueAt || new Date().toISOString();
      changed = true;
    } else {
      await chrome.alarms.create(`sclom-followup-${item.id}`, {
        when: dueTime
      });
    }
  }

  if (changed) {
    await chrome.storage.local.set({
      sclom_outreach_data: {
        ...outreach,
        followUps
      }
    });
  }
}

async function quarantineKnownBadCampaignRecords() {
  const blockedHosts = ["indeed.com","rozee.pk","glassdoor.com","ziprecruiter.com","monster.com","simplyhired.com","careerbuilder.com","jobstreet.com","jooble.org","talent.com","naukri.com","workable.com","greenhouse.io","lever.co"];
  const jobTerms = /\b(remote jobs?|job search|job listings?|careers?|vacanc(?:y|ies)|salary|apply now|job description|resume required|cv required|internship)\b/i;
  const generic = /^(web results?|search results?|public prospect|potential client|home|login|sign in|facebook|instagram|linkedin|tiktok|indeed)$/i;
  const data = await chrome.storage.local.get(["leads","sclom_outreach_data"]);
  const leads = Array.isArray(data.leads) ? data.leads : [];
  const raw = data.sclom_outreach_data;
  const outreach = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const drafts = Array.isArray(outreach.drafts) ? outreach.drafts : [];
  const flaggedIds = new Set();
  let leadsChanged = false;
  let draftsChanged = false;

  for (const lead of leads) {
    if (!lead || typeof lead !== "object") continue;
    let blocked = generic.test(String(lead.business || "").trim()) ||
      jobTerms.test(String(lead.business || "") + " " + String(lead.notes || ""));
    try {
      const host = new URL(lead.sourceUrl || lead.website || "").hostname.toLowerCase().replace(/^www\./,"");
      if (blockedHosts.some(domain => host === domain || host.endsWith("." + domain))) blocked = true;
    } catch {}
    if (blocked) {
      flaggedIds.add(lead.id);
      if (!/^rejected/i.test(String(lead.status || ""))) {
        lead.status = "Rejected - Low Quality";
        lead.qualityNote = "Automatically quarantined: job-board, employment, or generic search-result record. Verify before re-adding.";
        lead.updatedAt = new Date().toISOString();
        leadsChanged = true;
      }
    }
  }

  for (const draft of drafts) {
    if (!draft || typeof draft !== "object") continue;
    let blocked = flaggedIds.has(draft.leadId) ||
      generic.test(String(draft.businessName || "").trim()) ||
      jobTerms.test(String(draft.businessName || "") + " " + String(draft.contact || ""));
    try {
      const host = new URL(draft.contact || "").hostname.toLowerCase().replace(/^www\./,"");
      if (blockedHosts.some(domain => host === domain || host.endsWith("." + domain))) blocked = true;
    } catch {}
    if (blocked && draft.status !== "rejected") {
      draft.status = "rejected";
      draft.notes = "Quarantined by lead-quality update: this is a job-search or generic result, not a verified buyer. Not sent.";
      draftsChanged = true;
    }
  }

  if (leadsChanged) await chrome.storage.local.set({leads});
  if (draftsChanged) await chrome.storage.local.set({sclom_outreach_data:{...outreach,drafts}});
  return {quarantinedLeads:flaggedIds.size,quarantinedDrafts:drafts.filter(d => d && d.status === "rejected").length};
}

async function initializeAndRestore() {
  await initializeStorage();
  await quarantineKnownBadCampaignRecords();
  await restoreFollowUpAlarms();
  if (globalThis.SCLOM_CAMPAIGN_ENGINE) await globalThis.SCLOM_CAMPAIGN_ENGINE.restoreDailySchedule();
}

function runLifecycleInitialization() {
  initializeAndRestore().catch(error => {
    console.error("SCLOM LeadHunter initialization failed:", error);
  });
}

chrome.runtime.onInstalled.addListener(runLifecycleInitialization);

chrome.runtime.onStartup.addListener(runLifecycleInitialization);

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    try {
      if (sender.id !== chrome.runtime.id) {
        throw new Error("Untrusted message sender.");
      }
      if (!message || typeof message !== "object" || typeof message.type !== "string") {
        throw new Error("Invalid extension message.");
      }

      let result;

      switch (message.type) {
        case "SCLOM_CAMPAIGN_COLLECT_PENDING":\n          result = await collectPendingCampaignTabs();\n          break;\n\n        case "SCLOM_CAMPAIGN_RUN_NOW":
          result = await globalThis.SCLOM_CAMPAIGN_ENGINE.runDailyCycle();
          break;
        case "SCLOM_CAMPAIGN_RUN_SCLOM":
          result = await globalThis.SCLOM_CAMPAIGN_ENGINE.runScLomSearch(normalizeText(message.country) || "Worldwide");
          break;
        case "BAJWA_CAMPAIGN_RUN_NOW":
          result = await globalThis.SCLOM_CAMPAIGN_ENGINE.runBajwaSearch();
          break;
        case "SCLOM_CAMPAIGN_ENABLE_DAILY":
          result = await globalThis.SCLOM_CAMPAIGN_ENGINE.enableDaily();
          break;
        case "SCLOM_CAMPAIGN_DISABLE_DAILY":
          result = await globalThis.SCLOM_CAMPAIGN_ENGINE.disableDaily();
          break;
        case "SAVE_LEADS":
          result = await saveLeads(message.leads || message.lead);
          break;

        case "GET_LEADS":
          result = await getLeads();
          break;

        case "UPDATE_LEAD":
          result = await updateLead(message.id, message.changes || {});
          break;

        case "DELETE_LEAD":
          result = await deleteLead(message.id);
          break;

        case "CREATE_DRAFT":
          result = await createDraft(message.data || {});
          break;

        case "GET_STATS":
          result = await getStats();
          break;

        case "SCLOM_PLATFORM_SCAN_RESULT":
          result = await saveScanResult(message.data || {});
          break;

        case "GET_SCAN_RESULTS":
          result = await getScanResults();
          break;

        default:
          result = {
            success: false,
            error: "Unknown message type"
          };
      }

      sendResponse(result);
    } catch (error) {
      sendResponse({
        success: false,
        error: error.message || "Background operation failed"
      });
    }
  })();

  return true;
});


async function recordCampaignCollection(entry) {
  const stored = await chrome.storage.local.get("sclom_campaign_collection_log");
  const log = Array.isArray(stored.sclom_campaign_collection_log) ? stored.sclom_campaign_collection_log : [];
  log.unshift({...entry,at:new Date().toISOString()});
  await chrome.storage.local.set({sclom_campaign_collection_log:log.slice(0,300)});
}

async function handleCampaignPage(tabId) {
  const stored = await chrome.storage.local.get("sclom_campaign_tab_tasks");
  const tasks = Array.isArray(stored.sclom_campaign_tab_tasks) ? stored.sclom_campaign_tab_tasks : [];
  const index = tasks.findIndex(item => item && item.tabId === tabId);
  if (index < 0) return;
  const [task] = tasks.splice(index, 1);
  await chrome.storage.local.set({sclom_campaign_tab_tasks:tasks});
  await new Promise(resolve => setTimeout(resolve, 1800));

  const blockedHosts = [
    "indeed.com","rozee.pk","glassdoor.com","ziprecruiter.com",
    "monster.com","simplyhired.com","careerbuilder.com","jobstreet.com",
    "jooble.org","talent.com","naukri.com","workable.com","greenhouse.io","lever.co"
  ];
  const isBlocked = value => {
    try {
      const host = new URL(value).hostname.toLowerCase().replace(/^www\./,"");
      return blockedHosts.some(domain => host === domain || host.endsWith("." + domain));
    } catch { return true; }
  };
  const isValidEmail = value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value||"").trim());
  const isValidSocialPost = value => {
    try {
      const url = new URL(value);
      const host = url.hostname.toLowerCase().replace(/^www\./,"");
      const path = url.pathname.toLowerCase();
      return (host === "linkedin.com" && (/\/posts\//.test(path) || /\/feed\/update\//.test(path))) ||
        (host === "facebook.com" && (/\/posts\//.test(path) || /\/groups\/[^/]+\/posts\//.test(path))) ||
        (host === "instagram.com" && (/\/p\//.test(path) || /\/reel\//.test(path))) ||
        (host === "tiktok.com" && /\/video\//.test(path));
    } catch { return false; }
  };
  const generic = /^(web results?|search results?|public prospect|potential client|home|login|sign in|facebook|instagram|linkedin|tiktok|indeed)$/i;
  try {
    const response = await chrome.tabs.sendMessage(tabId, {type:"SCLOM_AUTO_COLLECT_PAGE",task});
    const candidates = Array.isArray(response?.candidates) ? response.candidates : [];
    if (!candidates.length) { await recordCampaignCollection({tabId,businessType:task.businessType,service:task.service,platform:task.platform,found:0,qualified:0,saved:0,status:"No buyer matches"}); return; }

    const qualified = candidates.filter(item => {
      const business = normalizeText(item.business);
      const sourceUrl = normalizeWebUrl(item.sourceUrl);
      const requirement = normalizeText(item.requirement || item.text);
      const lower = (requirement + " " + business).toLowerCase();
      const buyerPhrases = task.businessType === "BAJWA"
        ? ["looking for fabric supplier","need fabric supplier","supplier required","fabric required","fabric requirement","need knitted fabric","bulk fabric order","looking to source fabric","fabric sourcing for garments","fabric needed for hoodies","fabric needed for sportswear","garment factory fabric requirement","garment manufacturer looking for fabric","sourcing fabrics"]
        : ["looking to hire","want to hire","need to hire","hiring a freelancer","freelancer needed","looking for an agency","need an agency","looking for a service provider","need a service provider","need someone to build","need someone to design","need a website","website redesign needed","looking for digital marketing help","need social media manager","need data entry help","need a virtual assistant","need document formatting","need pdf conversion","need excel help","seeking a marketing agency","request for proposal","rfp for website","any recommendations for a web designer","anyone recommend a digital marketer","looking for web design","need web design","looking for a web developer","need a web developer","looking for data entry","looking for a digital marketing agency","website developer needed","website designer needed","looking for a freelancer","need a freelancer","want to outsource","need lead generation"];
      const sellerPhrases = ["we offer","our services include","our services are","our portfolio","hire our team","we provide services","our agency offers","contact us for services","book our services","fabric supplier in","textile supplier in","we manufacture fabric","we supply fabric","we sell fabric","our fabric collection","fabric for sale","buy fabric online","wholesale fabric supplier","fabric shop","fabric store","fabric wholesaler","fabric exporter"];
      if (!business || generic.test(business) || business.length < 3) return false;
      if (!sourceUrl || isBlocked(sourceUrl)) return false;
      if (/\b(remote jobs?|job search|job listings?|careers?|vacanc(?:y|ies)|salary|apply now|job description|resume required|cv required|internship)\b/i.test(requirement + " " + business)) return false;
      if (!buyerPhrases.some(phrase => lower.includes(phrase))) return false;
      if (sellerPhrases.some(phrase => lower.includes(phrase))) return false;
      if (task.businessType === "BAJWA" && !/\b(pakistan|pakistani|faisalabad|lahore|karachi|sialkot|gujranwala|multan|islamabad|rawalpindi|peshawar|quetta)\b/i.test(requirement)) return false;
      const socialPost = isValidSocialPost(sourceUrl);
      const sourceHost = (() => { try { return new URL(sourceUrl).hostname.toLowerCase().replace(/^www\\./,""); } catch { return ""; } })();
      const platformHost = ["google.com","linkedin.com","facebook.com","instagram.com","tiktok.com"].some(domain => sourceHost === domain || sourceHost.endsWith("." + domain));
      const hasBusinessWebsite = !!normalizeWebUrl(item.website) || (!!sourceHost && !platformHost && !isBlocked(sourceUrl));
      return isValidEmail(item.email) || socialPost || hasBusinessWebsite;
    });
    if (!qualified.length) { await recordCampaignCollection({tabId,businessType:task.businessType,service:task.service,platform:task.platform,found:candidates.length,qualified:0,saved:0,status:"Filtered out"}); return; }

    const leads = qualified.map(item => ({
      ...item,
      businessType: task.businessType,
      service: item.service || task.service,
      country: task.businessType === "BAJWA" ? "Pakistan" : (item.country || "Unknown"),
      status: "Needs Review",
      messageDraft: ""
    }));
    const savedResult = await saveLeads(leads);
    const outreachStored = await chrome.storage.local.get("sclom_outreach_data");
    const rawOutreach = outreachStored.sclom_outreach_data;
    const outreach = rawOutreach && typeof rawOutreach === "object" && !Array.isArray(rawOutreach) ? rawOutreach : {};
    const drafts = Array.isArray(outreach.drafts) ? outreach.drafts : [];

    for (const lead of (savedResult.saved || [])) {
      const email = String(lead.email || "").trim().toLowerCase();
      const contact = String(lead.sourceUrl || "").trim();
      const socialPost = isValidSocialPost(contact);
      if (drafts.some(d => d && d.leadId === lead.id && d.status !== "rejected")) continue;
      if (email && (outreach.unsubscribedEmails || []).map(x => String(x).toLowerCase()).includes(email)) continue;
      if (contact && (outreach.unsubscribedContacts || []).map(x => String(x).toLowerCase()).includes(contact.toLowerCase())) continue;

      let channel = "";
      let recipient = "";
      let message = "";
      if (email && isValidEmail(email)) {
        channel = "email";
        recipient = email;
        message = task.businessType === "BAJWA"
          ? "Hello, we are Bajwa Industries, Faisalabad. We supply knitted fabrics including fleece, rib, single jersey and interlock, with fabric dyeing and finishing options. Your public post appears to mention a relevant sourcing requirement. Would you be open to sharing your specifications and estimated quantity so we can check suitability?"
          : "Hello, we are SCLOM | Office & Web Solutions. Your public post appears to mention a requirement related to " + lead.service + ". We would be glad to understand the scope, timeline and deliverables before suggesting how we could help. Would you be open to a brief conversation?";
      } else if (socialPost) {
        channel = "message";
        recipient = contact;
        message = task.businessType === "BAJWA"
          ? "Hello, we are Bajwa Industries, Faisalabad. We provide knitted fabrics including fleece, rib, single jersey and interlock, plus dyeing and finishing. I came across your public post about a possible fabric/manufacturing requirement. Are you still sourcing this product? We can share specifications after understanding your needs."
          : "Hello, I came across your public post about " + lead.service + ". We are SCLOM | Office & Web Solutions and may be able to help. Is this requirement still active? If so, could you share a little more about the scope and timeline?";
      }
      if (!channel || !message) continue;
      drafts.unshift({
        id:"AUTO-"+crypto.randomUUID(),
        leadId:lead.id,
        businessName:lead.business,
        businessType:task.businessType || "SCLOM",
        channel,
        recipient:channel === "email" ? recipient : "",
        contact:channel === "message" ? recipient : lead.sourceUrl,
        subject:channel === "email" ? (task.businessType === "BAJWA" ? "Fabric sourcing enquiry — Bajwa Industries" : "Regarding your " + lead.service + " requirement") : "",
        message,
        status:"pending_approval",
        createdAt:new Date().toISOString(),
        notes:"Buyer-intent match; verify the post, contact identity and relevance before approval. Not sent automatically."
      });
    }
    await chrome.storage.local.set({sclom_outreach_data:{...outreach,drafts:drafts.slice(0,1000)}});
    await recordCampaignCollection({tabId,businessType:task.businessType,service:task.service,platform:task.platform,found:candidates.length,qualified:qualified.length,saved:savedResult.savedCount,status:savedResult.savedCount ? "Saved" : "Duplicates"});
  } catch (error) {
    await recordCampaignCollection({tabId,businessType:task.businessType,service:task.service,platform:task.platform,found:0,qualified:0,saved:0,status:"Scan error",error:String(error?.message||error).slice(0,240)});
    console.warn("SCLOM campaign page scan skipped:",error?.message||error);
  }
}

let campaignScanQueue = Promise.resolve();

function queueCampaignTab(tabId) {
  campaignScanQueue = campaignScanQueue.then(() => handleCampaignPage(tabId)).catch(error => {
    console.warn("Campaign scan failed:",error);
  });
  return campaignScanQueue;
}

async function collectPendingCampaignTabs() {
  const stored = await chrome.storage.local.get("sclom_campaign_tab_tasks");
  const tasks = Array.isArray(stored.sclom_campaign_tab_tasks) ? stored.sclom_campaign_tab_tasks : [];
  let queued = 0;
  for (const task of tasks) {
    if (!task || !Number.isInteger(task.tabId)) continue;
    try {
      const tab = await chrome.tabs.get(task.tabId);
      if (tab?.status === "complete") {
        queueCampaignTab(task.tabId);
        queued += 1;
      }
    } catch {}
  }
  return {success:true,queued,pending:tasks.length};
}

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === "complete") {
    campaignScanQueue = campaignScanQueue.then(() => handleCampaignPage(tabId)).catch(error => {
      console.warn("Campaign scan failed:",error);
    });
  }
});

chrome.alarms.onAlarm.addListener(async alarm => {
  try {
    if (alarm?.name === "sclom-daily-discovery") {
      const enabled = await chrome.storage.local.get("sclom_daily_enabled");
      if (enabled.sclom_daily_enabled && globalThis.SCLOM_CAMPAIGN_ENGINE) {
        await globalThis.SCLOM_CAMPAIGN_ENGINE.runDailyCycle();
      }
      return;
    }
    if (!alarm?.name?.startsWith("sclom-followup-")) return;

    const followUpId = alarm.name.slice("sclom-followup-".length);
    const stored = await chrome.storage.local.get("sclom_outreach_data");
    const rawOutreach = stored.sclom_outreach_data;
    const outreach = rawOutreach && typeof rawOutreach === "object" && !Array.isArray(rawOutreach)
      ? rawOutreach
      : {};
    const followUps = Array.isArray(outreach.followUps) ? outreach.followUps : [];
    const item = followUps.find(entry => entry && entry.id === followUpId);

    if (!item || item.status !== "scheduled") return;

    item.status = "due";
    item.dueAt = new Date().toISOString();

    await chrome.storage.local.set({
      sclom_outreach_data: {
        ...outreach,
        followUps
      }
    });
  } catch (error) {
    console.error("SCLOM LeadHunter follow-up alarm failed:", error);
  }
});
