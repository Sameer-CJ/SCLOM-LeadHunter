
/* ==========================================
   SCLOM LEADHUNTER
   EMAIL OUTREACH ENGINE
   ========================================== */

const SCLOM_EMAIL_ENGINE = (() => {

  "use strict";

  const STORAGE = {
    LEADS: "leads",
    QUEUE: "outreachQueue",
    OPT_OUT: "unsubscribedEmails",
    EMAIL_LOG: "emailLogs"
  };

  const VALID_STATUSES = [
    "Pending Approval",
    "Approved",
    "Sent",
    "Replied",
    "Bounced",
    "Failed",
    "Unsubscribed"
  ];

  // Validate email address
  function validateEmail(email) {
    const value = String(email || "")
      .trim()
      .toLowerCase();

    const pattern =
      /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

    return pattern.test(value);
  }

  // Normalize email
  function normalizeEmail(email) {
    return String(email || "")
      .trim()
      .toLowerCase();
  }

  // Get stored data
  async function getData(key) {
    const result = await chrome.storage.local.get(key);
    if (!Array.isArray(result[key])) return [];
    if (key === STORAGE.OPT_OUT) {
      return result[key]
        .filter(item => typeof item === "string")
        .map(item => normalizeEmail(item))
        .filter(Boolean);
    }
    return result[key].filter(item =>
      item && typeof item === "object" && !Array.isArray(item)
    );
  }

  // Save data
  async function saveData(key, value) {
    await chrome.storage.local.set({
      [key]: value
    });
  }

  // Add email to opt-out list
  async function unsubscribe(email) {
    const value = normalizeEmail(email);

    if (!validateEmail(value)) {
      throw new Error("Invalid email address.");
    }

    const list = await getData(STORAGE.OPT_OUT);

    if (!list.includes(value)) {
      list.push(value);
      await saveData(STORAGE.OPT_OUT, list);
    }

    const queue = await getData(STORAGE.QUEUE);
    let changed = false;
    for (const draft of queue) {
      if (normalizeEmail(draft.email) === value && draft.status !== "Unsubscribed") {
        draft.status = "Unsubscribed";
        draft.approved = false;
        draft.lastUpdated = new Date().toISOString();
        changed = true;
      }
    }
    if (changed) await saveData(STORAGE.QUEUE, queue);

    return {
      success: true,
      email: value,
      unsubscribed: true
    };
  }

  // Check opt-out
  async function isUnsubscribed(email) {
    const list = await getData(STORAGE.OPT_OUT);

    return list.includes(normalizeEmail(email));
  }

  // Add email to outreach queue
  async function createEmailDraft(data = {}) {

    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new Error("Invalid email draft data.");
    }

    const email = normalizeEmail(data.email);

    if (!validateEmail(email)) {
      throw new Error("Please provide a valid email.");
    }

    if (await isUnsubscribed(email)) {
      throw new Error("This email has opted out.");
    }

    const queue = await getData(STORAGE.QUEUE);

    const duplicate = queue.some(item =>
      normalizeEmail(item.email) === email &&
      item.status !== "Failed"
    );

    if (duplicate) {
      throw new Error("Email already exists in outreach queue.");
    }

    const draft = {
      id: crypto.randomUUID(),
      email,
      business: String(data.business || "").trim(),
      country: data.country || "Unknown",
      service: data.service || "",
      subject: String(data.subject || "").trim(),
      body: String(data.body || "").trim(),
      status: "Pending Approval",
      approved: false,
      createdAt: new Date().toISOString(),
      sentAt: null,
      lastUpdated: new Date().toISOString()
    };

    if (!draft.subject || !draft.body) {
      throw new Error("Subject and email body are required.");
    }

    queue.push(draft);

    await saveData(STORAGE.QUEUE, queue);

    return {
      success: true,
      draft
    };
  }

  // Approve an email draft
  async function approveDraft(id) {

    if (typeof id !== "string" || !id.trim()) {
      throw new Error("Invalid email record ID.");
    }

    const queue = await getData(STORAGE.QUEUE);

    const draft = queue.find(item => item.id === id);

    if (!draft) {
      throw new Error("Draft not found.");
    }

    if (draft.status !== "Pending Approval") {
      throw new Error("Only pending drafts can be approved.");
    }

    if (await isUnsubscribed(draft.email)) {
      throw new Error("Recipient has opted out.");
    }

    draft.approved = true;
    draft.status = "Approved";
    draft.lastUpdated = new Date().toISOString();

    await saveData(STORAGE.QUEUE, queue);

    return {
      success: true,
      draft
    };
  }

  // Change email status
  async function updateStatus(id, status) {

    if (typeof id !== "string" || !id.trim()) {
      throw new Error("Invalid email record ID.");
    }

    if (!VALID_STATUSES.includes(status)) {
      throw new Error("Invalid email status.");
    }

    const queue = await getData(STORAGE.QUEUE);

    const draft = queue.find(item => item.id === id);

    if (!draft) {
      throw new Error("Email record not found.");
    }

    if (
      ["Sent", "Replied", "Bounced"].includes(status) &&
      !draft.approved
    ) {
      throw new Error("Email must be approved first.");
    }

    if (
      ["Sent", "Replied"].includes(status) &&
      await isUnsubscribed(draft.email)
    ) {
      throw new Error("Recipient has opted out.");
    }

    draft.status = status;
    draft.lastUpdated = new Date().toISOString();

    if (status === "Sent") {
      draft.sentAt = new Date().toISOString();
    }

    await saveData(STORAGE.QUEUE, queue);

    return {
      success: true,
      draft
    };
  }

  // Remove pending draft
  async function deleteDraft(id) {

    if (typeof id !== "string" || !id.trim()) {
      throw new Error("Invalid email record ID.");
    }

    const queue = await getData(STORAGE.QUEUE);

    const updated = queue.filter(item =>
      item.id !== id
    );

    await saveData(STORAGE.QUEUE, updated);

    return {
      success: true,
      deleted: queue.length - updated.length
    };
  }

  // Return outreach queue
  async function getQueue() {
    return await getData(STORAGE.QUEUE);
  }

  // Generate email statistics
  async function getStatistics() {

    const queue = await getQueue();

    const stats = {
      total: queue.length,
      pending: 0,
      approved: 0,
      sent: 0,
      replied: 0,
      bounced: 0,
      failed: 0,
      unsubscribed: 0
    };

    queue.forEach(item => {

      switch (item.status) {
        case "Pending Approval":
          stats.pending++;
          break;

        case "Approved":
          stats.approved++;
          break;

        case "Sent":
          stats.sent++;
          break;

        case "Replied":
          stats.replied++;
          break;

        case "Bounced":
          stats.bounced++;
          break;

        case "Failed":
          stats.failed++;
          break;

        case "Unsubscribed":
          stats.unsubscribed++;
          break;
      }
    });

    return stats;
  }

  // Filter leads with valid business emails
  async function getEmailLeads(filters = {}) {

    const leads = await getData(STORAGE.LEADS);
    const results = [];

    for (const lead of leads) {

      if (!validateEmail(lead.email)) continue;

      if (await isUnsubscribed(lead.email)) continue;

      if (
        filters.country &&
        filters.country !== "Worldwide" &&
        lead.country !== filters.country
      ) continue;

      const services = Array.isArray(lead.services) ? lead.services : [];
      if (
        filters.service &&
        lead.service !== filters.service &&
        !services.includes(filters.service)
      ) continue;

      results.push(lead);
    }

    return results;
  }

  // Export email records as CSV
  function exportCSV(records) {

    if (!Array.isArray(records)) {
      throw new Error("Invalid export data.");
    }

    const columns = [
      "email",
      "business",
      "country",
      "service",
      "subject",
      "status",
      "createdAt",
      "sentAt"
    ];

    function escapeCSV(value) {
      let text = String(value ?? "");

      if (/^[\s]*[=+\-@\t\r]/.test(text)) {
        text = "'" + text;
      }

      return '"' + text.replace(/"/g, '""') + '"';
    }

    const rows = [
      columns.join(","),
      ...records
        .filter(record => record && typeof record === "object" && !Array.isArray(record))
        .map(record =>
          columns.map(column =>
            escapeCSV(record[column])
          ).join(",")
        )
    ];

    return rows.join("\r\n");
  }

  return {
    validateEmail,
    normalizeEmail,
    unsubscribe,
    isUnsubscribed,
    createEmailDraft,
    approveDraft,
    updateStatus,
    deleteDraft,
    getQueue,
    getStatistics,
    getEmailLeads,
    exportCSV
  };

})();

globalThis.SCLOM_EMAIL_ENGINE = SCLOM_EMAIL_ENGINE;
