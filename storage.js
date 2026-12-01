
/* ==========================================
   SCLOM LEADHUNTER
   CENTRAL STORAGE MANAGER
   ========================================== */

const SCLOM_STORAGE = (() => {

  "use strict";

  const KEYS = {
    LEADS: "leads",
    SETTINGS: "settings",
    QUEUE: "outreachQueue",
    OPT_OUT: "unsubscribedEmails",
    HISTORY: "outreachHistory",
    CAMPAIGNS: "campaigns",
    SEARCH_HISTORY: "searchHistory",
    SYSTEM: "systemData"
  };

  const DEFAULTS = {
    [KEYS.LEADS]: [],
    [KEYS.SETTINGS]: {
      targetCountry: "Worldwide",
      platforms: [
        "LinkedIn",
        "Facebook",
        "Instagram",
        "TikTok",
        "Google",
        "Email"
      ],
      services: [],
      requireApproval: true,
      autoSend: false,
      duplicateProtection: true,
      minimumLeadScore: 60,
      dailyOutreachLimit: 20,
      theme: "dark"
    },
    [KEYS.QUEUE]: [],
    [KEYS.OPT_OUT]: [],
    [KEYS.HISTORY]: [],
    [KEYS.CAMPAIGNS]: [],
    [KEYS.SEARCH_HISTORY]: [],
    [KEYS.SYSTEM]: {
      version: "2.0.0",
      initialized: false,
      lastBackup: null,
      createdAt: null
    }
  };

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  async function get(key) {
    const result = await chrome.storage.local.get(key);
    return result[key] ?? null;
  }

  function getArray(value) {
    return Array.isArray(value) ? value : [];
  }

  async function set(key, value) {
    await chrome.storage.local.set({
      [key]: value
    });

    return value;
  }

  async function initialize() {

    const existing = await chrome.storage.local.get(
      Object.keys(DEFAULTS)
    );

    const updates = {};

    for (const [key, defaultValue] of
      Object.entries(DEFAULTS)) {

      if (existing[key] === undefined) {
        updates[key] = clone(defaultValue);
      }
    }

    if (Object.keys(updates).length) {
      await chrome.storage.local.set(updates);
    }

    const rawSystem = existing[KEYS.SYSTEM];
    const system = rawSystem && typeof rawSystem === "object" && !Array.isArray(rawSystem)
      ? { ...clone(DEFAULTS[KEYS.SYSTEM]), ...rawSystem }
      : clone(DEFAULTS[KEYS.SYSTEM]);

    system.version = "2.0.0";
    system.initialized = true;
    system.createdAt ||= new Date().toISOString();

    await set(KEYS.SYSTEM, system);

    return {
      success: true,
      version: system.version
    };
  }

  // LEAD MANAGEMENT

  async function getLeads() {
    return getArray(await get(KEYS.LEADS));
  }

  function normalizeLead(lead) {

    return {
      id: lead.id || crypto.randomUUID(),
      business: String(lead.business || "").trim(),
      email: String(lead.email || "")
        .trim()
        .toLowerCase(),
      website: String(lead.website || "").trim(),
      country: lead.country || "Unknown",
      service: lead.service || "",
      services: Array.isArray(lead.services)
        ? lead.services
        : [],
      source: lead.source || "Unknown",
      sourceUrl: lead.sourceUrl || "",
      requirement: lead.requirement || "",
      score: Number(lead.score || 0),
      priority: lead.priority || "Potential",
      status: lead.status || "New",
      notes: lead.notes || "",
      createdAt: lead.createdAt ||
        new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  }

  function isDuplicate(lead, leads) {

    return leads.some(existing => {
      if (!existing || typeof existing !== "object") return false;

      const emailMatch =
        lead.email &&
        existing.email &&
        lead.email === existing.email.toLowerCase();

      const websiteMatch =
        lead.website &&
        existing.website &&
        lead.website.toLowerCase() ===
        existing.website.toLowerCase();

      const sourceMatch =
        lead.sourceUrl &&
        existing.sourceUrl &&
        lead.sourceUrl === existing.sourceUrl;

      return emailMatch || websiteMatch || sourceMatch;
    });
  }

  async function saveLead(input) {

    if (!input || typeof input !== "object") {
      throw new Error("Invalid lead.");
    }

    const lead = normalizeLead(input);
    const leads = await getLeads();
    const settings = await getSettings();

    if (!lead.business && !lead.email && !lead.website) {
      throw new Error("Lead information is missing.");
    }

    if (
      settings.duplicateProtection &&
      isDuplicate(lead, leads)
    ) {
      return {
        success: false,
        duplicate: true
      };
    }

    leads.push(lead);

    await set(KEYS.LEADS, leads);

    return {
      success: true,
      lead,
      total: leads.length
    };
  }

  async function saveManyLeads(items) {

    if (!Array.isArray(items)) {
      throw new Error("Expected an array.");
    }

    const results = {
      added: 0,
      duplicates: 0,
      invalid: 0
    };

    for (const item of items) {

      try {
        const result = await saveLead(item);

        if (result.success) {
          results.added++;
        } else if (result.duplicate) {
          results.duplicates++;
        }

      } catch {
        results.invalid++;
      }
    }

    results.total = (await getLeads()).length;

    return results;
  }

  async function updateLead(id, changes) {

    const leads = await getLeads();

    const index = leads.findIndex(
      lead => lead.id === id
    );

    if (index === -1) {
      throw new Error("Lead not found.");
    }

    const allowed = [
      "business",
      "email",
      "website",
      "country",
      "service",
      "services",
      "requirement",
      "score",
      "priority",
      "status",
      "notes"
    ];

    for (const key of allowed) {
      if (Object.hasOwn(changes, key)) {
        leads[index][key] = changes[key];
      }
    }

    leads[index].updatedAt = new Date().toISOString();

    await set(KEYS.LEADS, leads);

    return leads[index];
  }

  async function deleteLead(id) {

    const leads = await getLeads();

    const updated = leads.filter(
      lead => lead.id !== id
    );

    await set(KEYS.LEADS, updated);

    return {
      deleted: leads.length - updated.length
    };
  }

  // SETTINGS

  async function getSettings() {
    const raw = await get(KEYS.SETTINGS);
    const stored = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    return {
      ...clone(DEFAULTS[KEYS.SETTINGS]),
      ...stored
    };
  }

  async function updateSettings(changes) {

    const current = await getSettings();

    const updated = {
      ...current,
      ...changes
    };

    await set(KEYS.SETTINGS, updated);

    return updated;
  }

  // OPT OUT MANAGEMENT

  async function getOptOuts() {
    return getArray(await get(KEYS.OPT_OUT));
  }

  async function addOptOut(email) {

    const value = String(email || "")
      .trim()
      .toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      throw new Error("Invalid email address.");
    }

    const list = await getOptOuts();

    if (!list.includes(value)) {
      list.push(value);
      await set(KEYS.OPT_OUT, list);
    }

    return {
      success: true,
      email: value
    };
  }

  async function isOptedOut(email) {

    const list = await getOptOuts();

    return list.includes(
      String(email || "").trim().toLowerCase()
    );
  }

  // OUTREACH HISTORY

  async function addHistory(record) {

    const history = getArray(await get(KEYS.HISTORY));

    history.push({
      id: crypto.randomUUID(),
      ...record,
      createdAt: new Date().toISOString()
    });

    await set(KEYS.HISTORY, history);

    return {
      success: true
    };
  }

  async function getHistory() {
    return getArray(await get(KEYS.HISTORY));
  }

  // CAMPAIGNS

  async function getCampaigns() {
    return getArray(await get(KEYS.CAMPAIGNS));
  }

  async function saveCampaign(campaign) {

    const campaigns = await getCampaigns();

    const item = {
      id: campaign.id || crypto.randomUUID(),
      name: campaign.name || "New Campaign",
      service: campaign.service || "",
      country: campaign.country || "Worldwide",
      platforms: campaign.platforms || [],
      status: campaign.status || "Draft",
      createdAt: new Date().toISOString()
    };

    campaigns.push(item);

    await set(KEYS.CAMPAIGNS, campaigns);

    return item;
  }

  // SEARCH HISTORY

  async function saveSearch(search) {

    const history = getArray(await get(KEYS.SEARCH_HISTORY));

    history.unshift({
      id: crypto.randomUUID(),
      service: search.service || "",
      country: search.country || "Worldwide",
      platform: search.platform || "",
      keyword: search.keyword || "",
      createdAt: new Date().toISOString()
    });

    await set(
      KEYS.SEARCH_HISTORY,
      history.slice(0, 200)
    );
  }

  async function getSearchHistory() {
    return getArray(await get(KEYS.SEARCH_HISTORY));
  }

  // BACKUP AND RESTORE

  async function createBackup() {

    const data = await chrome.storage.local.get(
      Object.keys(DEFAULTS)
    );

    const backup = {
      application: "SCLOM LeadHunter",
      version: "2.0.0",
      exportedAt: new Date().toISOString(),
      data
    };

    const rawSystem = await get(KEYS.SYSTEM);
    const system = rawSystem && typeof rawSystem === "object" && !Array.isArray(rawSystem)
      ? { ...clone(DEFAULTS[KEYS.SYSTEM]), ...rawSystem }
      : clone(DEFAULTS[KEYS.SYSTEM]);

    system.lastBackup = backup.exportedAt;

    await set(KEYS.SYSTEM, system);

    return backup;
  }

  async function restoreBackup(backup) {

    if (
      !backup ||
      backup.application !== "SCLOM LeadHunter" ||
      !backup.data
    ) {
      throw new Error("Invalid backup file.");
    }

    const restored = {};

    for (const key of Object.keys(DEFAULTS)) {
      if (backup.data[key] !== undefined) {
        restored[key] = backup.data[key];
      }
    }

    await chrome.storage.local.set(restored);

    return {
      success: true,
      restoredKeys: Object.keys(restored)
    };
  }

  // DASHBOARD STATISTICS

  async function getStatistics() {

    const leads = await getLeads();
    const history = await getHistory();
    const campaigns = await getCampaigns();

    return {
      totalLeads: leads.length,

      newLeads: leads.filter(
        l => l && l.status === "New"
      ).length,

      contacted: leads.filter(
        l => l && l.status === "Contacted"
      ).length,

      replied: leads.filter(
        l => l && l.status === "Replied"
      ).length,

      interested: leads.filter(
        l => l && l.status === "Interested"
      ).length,

      highPriority: leads.filter(
        l => l && l.score >= 80
      ).length,

      outreachRecords: history.length,
      campaigns: campaigns.length
    };
  }

  return {
    initialize,
    get,
    set,

    getLeads,
    saveLead,
    saveManyLeads,
    updateLead,
    deleteLead,

    getSettings,
    updateSettings,

    getOptOuts,
    addOptOut,
    isOptedOut,

    addHistory,
    getHistory,

    getCampaigns,
    saveCampaign,

    saveSearch,
    getSearchHistory,

    createBackup,
    restoreBackup,

    getStatistics
  };

})();

globalThis.SCLOM_STORAGE = SCLOM_STORAGE;
