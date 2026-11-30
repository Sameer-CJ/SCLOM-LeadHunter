
/* =====================================
   SCLOM LEADHUNTER
   BACKGROUND SERVICE WORKER
   ===================================== */

const DEFAULT_SETTINGS = {
  targetCountry: "Worldwide",
  searchPlatforms: [
    "Google",
    "LinkedIn",
    "Facebook",
    "Instagram",
    "TikTok",
    "Email"
  ],
  autoSend: false,
  requireApproval: true,
  duplicateProtection: true
};

// Installation and initialization
chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.local.get([
    "leads",
    "settings",
    "outreachQueue"
  ]);

  await chrome.storage.local.set({
    leads: existing.leads || [],
    settings: existing.settings || DEFAULT_SETTINGS,
    outreachQueue: existing.outreachQueue || [],
    systemStatus: "ready"
  });

  console.log("SCLOM LeadHunter initialized.");
});

// Normalize lead information
function normalizeLead(lead) {
  return {
    id: lead.id || crypto.randomUUID(),
    business: String(lead.business || "").trim(),
    website: String(lead.website || "").trim(),
    email: String(lead.email || "").trim().toLowerCase(),
    country: lead.country || "Unknown",
    service: lead.service || "",
    source: lead.source || "Unknown",
    requirement: lead.requirement || "",
    score: Number(lead.score || 0),
    status: lead.status || "New",
    createdAt: lead.createdAt || new Date().toISOString()
  };
}

// Duplicate detection
function isDuplicate(lead, existingLeads) {
  return existingLeads.some(existing => {
    const sameEmail =
      lead.email &&
      existing.email &&
      lead.email === existing.email.toLowerCase();

    const sameWebsite =
      lead.website &&
      existing.website &&
      lead.website.toLowerCase() ===
      existing.website.toLowerCase();

    return sameEmail || sameWebsite;
  });
}

// Save leads
async function saveLeads(newLeads) {
  if (!Array.isArray(newLeads)) {
    throw new Error("Invalid lead data.");
  }

  const result = await chrome.storage.local.get("leads");
  const leads = result.leads || [];

  let added = 0;
  let duplicates = 0;

  for (const item of newLeads) {
    if (!item || typeof item !== "object") continue;

    const lead = normalizeLead(item);

    if (!lead.business && !lead.email && !lead.website) {
      continue;
    }

    if (isDuplicate(lead, leads)) {
      duplicates++;
      continue;
    }

    leads.push(lead);
    added++;
  }

  await chrome.storage.local.set({ leads });

  return {
    success: true,
    added,
    duplicates,
    total: leads.length
  };
}

// Read saved leads
async function getLeads() {
  const result = await chrome.storage.local.get("leads");
  return result.leads || [];
}

// Update lead status
async function updateLead(id, updates) {
  const leads = await getLeads();

  const index = leads.findIndex(lead => lead.id === id);

  if (index === -1) {
    throw new Error("Lead not found.");
  }

  const allowedFields = [
    "status",
    "notes",
    "score",
    "requirement",
    "service"
  ];

  for (const field of allowedFields) {
    if (Object.hasOwn(updates, field)) {
      leads[index][field] = updates[field];
    }
  }

  await chrome.storage.local.set({ leads });

  return {
    success: true,
    lead: leads[index]
  };
}

// Delete a lead
async function deleteLead(id) {
  const leads = await getLeads();
  const updated = leads.filter(lead => lead.id !== id);

  await chrome.storage.local.set({
    leads: updated
  });

  return {
    success: true,
    deleted: leads.length - updated.length
  };
}

// Create an outreach draft
async function createDraft(data) {
  const name = String(data.business || "there").trim();
  const service = String(data.service || "our services").trim();
  const requirement = String(data.requirement || "").trim();

  const message = `Hello ${name},

I came across your business and noticed your requirement${requirement ? ": " + requirement : ""}.

I'm reaching out from SCLOM | Office & Web Solutions.

We provide professional ${service} services to help businesses improve their operations and achieve their goals.

Would you be interested in discussing your requirements?

Best regards,
SCLOM Team`;

  const draft = {
    id: crypto.randomUUID(),
    business: name,
    service,
    message,
    status: "Pending Approval",
    createdAt: new Date().toISOString()
  };

  const result = await chrome.storage.local.get("outreachQueue");
  const queue = result.outreachQueue || [];

  queue.push(draft);

  await chrome.storage.local.set({
    outreachQueue: queue
  });

  return {
    success: true,
    draft
  };
}

// Dashboard statistics
async function getStats() {
  const result = await chrome.storage.local.get([
    "leads",
    "outreachQueue"
  ]);

  const leads = result.leads || [];
  const queue = result.outreachQueue || [];

  return {
    totalLeads: leads.length,
    newLeads: leads.filter(l => l.status === "New").length,
    contacted: leads.filter(l => l.status === "Contacted").length,
    replied: leads.filter(l => l.status === "Replied").length,
    interested: leads.filter(l => l.status === "Interested").length,
    pendingDrafts: queue.filter(
      d => d.status === "Pending Approval"
    ).length
  };
}

// Central message handler
chrome.runtime.onMessage.addListener(
  (request, sender, sendResponse) => {

    const actions = {
      SAVE_LEADS: () => saveLeads(request.leads),
      GET_LEADS: () => getLeads(),
      UPDATE_LEAD: () => updateLead(request.id, request.updates),
      DELETE_LEAD: () => deleteLead(request.id),
      CREATE_DRAFT: () => createDraft(request.data),
      GET_STATS: () => getStats()
    };

    const action = actions[request?.type];

    if (!action) {
      sendResponse({
        success: false,
        error: "Unknown action."
      });
      return false;
    }

    action()
      .then(result => {
        sendResponse({
          success: true,
          data: result
        });
      })
      .catch(error => {
        sendResponse({
          success: false,
          error: error.message
        });
      });

    return true;
  }
);
