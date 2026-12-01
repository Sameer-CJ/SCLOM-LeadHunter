
/*
 * SCLOM LeadHunter
 * Outreach Management Engine
 * Drafts, approvals, follow-ups and opt-out protection
 */

(() => {
  "use strict";

  const STORAGE_KEY = "sclom_outreach_data";

  const DEFAULT_DATA = {
    drafts: [],
    history: [],
    followUps: [],
    unsubscribedEmails: [],
    unsubscribedContacts: []
  };

  function getChromeStorage() {
    return new Promise((resolve, reject) => {
      if (!chrome?.storage?.local) {
        reject(new Error("Chrome storage is unavailable."));
        return;
      }

      chrome.storage.local.get(STORAGE_KEY, result => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }

        const rawStored = result?.[STORAGE_KEY];
        const stored = rawStored && typeof rawStored === "object" && !Array.isArray(rawStored)
          ? rawStored
          : {};
        resolve({
          ...DEFAULT_DATA,
          ...stored,
          drafts: Array.isArray(stored.drafts) ? stored.drafts.filter(item => item && typeof item === "object" && !Array.isArray(item)) : [],
          history: Array.isArray(stored.history) ? stored.history.filter(item => item && typeof item === "object" && !Array.isArray(item)) : [],
          followUps: Array.isArray(stored.followUps) ? stored.followUps.filter(item => item && typeof item === "object" && !Array.isArray(item)) : [],
          unsubscribedEmails: Array.isArray(stored.unsubscribedEmails) ? stored.unsubscribedEmails.filter(item => typeof item === "string").map(normalizeEmail).filter(Boolean) : [],
          unsubscribedContacts: Array.isArray(stored.unsubscribedContacts) ? stored.unsubscribedContacts.filter(item => typeof item === "string").map(normalizeContact).filter(Boolean) : []
        });
      });
    });
  }

  function saveChromeStorage(data) {
    return new Promise((resolve, reject) => {
      chrome.storage.local.set(
        { [STORAGE_KEY]: data },
        () => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
            return;
          }

          resolve(true);
        }
      );
    });
  }

  function makeId() {
    return (
      "OUT-" +
      Date.now().toString(36) +
      "-" +
      Math.random().toString(36).slice(2, 8)
    );
  }

  function normalizeEmail(email) {
    return String(email || "").trim().toLowerCase();
  }

  function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
      normalizeEmail(email)
    );
  }

  function normalizeContact(contact) {
    return String(contact || "")
      .trim()
      .toLowerCase();
  }

  async function isUnsubscribed(email, contact) {
    const data = await getChromeStorage();

    const normalizedEmail = normalizeEmail(email);
    const normalizedContact = normalizeContact(contact);

    return (
      (normalizedEmail &&
        data.unsubscribedEmails.includes(normalizedEmail)) ||
      (normalizedContact &&
        data.unsubscribedContacts.includes(normalizedContact))
    );
  }

  async function createDraft(options = {}) {
    if (!options || typeof options !== "object" || Array.isArray(options)) {
      throw new Error("Invalid outreach draft data.");
    }
    const channel = options.channel || "email";
    const recipient = String(options.recipient || "").trim();
    const contact = String(options.contact || "").trim();
    const subject = String(options.subject || "").trim();
    const message = String(options.message || "").trim();

    if (!recipient && !contact) {
      throw new Error("Recipient or contact is required.");
    }

    if (!["email", "message"].includes(channel)) {
      throw new Error("Unsupported outreach channel.");
    }

    if (!message) {
      throw new Error("Message cannot be empty.");
    }

    if (channel === "email" && !subject) {
      throw new Error("Email subject is required.");
    }

    if (channel === "email" && !isValidEmail(recipient)) {
      throw new Error("A valid email address is required.");
    }

    if (await isUnsubscribed(recipient, contact)) {
      throw new Error("This contact has opted out.");
    }

    const data = await getChromeStorage();

    const duplicate = data.drafts.some(draft =>
      draft.channel === channel &&
      draft.status !== "rejected" &&
      (
        (channel === "email" && normalizeEmail(draft.recipient) === normalizeEmail(recipient)) ||
        (channel !== "email" && normalizeContact(draft.contact) === normalizeContact(contact))
      )
    );

    if (duplicate) {
      throw new Error("An active draft already exists for this recipient or contact.");
    }

    const draft = {
      id: makeId(),
      leadId: options.leadId || null,
      businessType: options.businessType === "BAJWA" ? "BAJWA" : "SCLOM",
      businessName: options.businessName || "",
      channel,
      recipient,
      contact,
      subject,
      message,
      status: "pending_approval",
      createdAt: new Date().toISOString(),
      approvedAt: null,
      sentAt: null,
      notes: ""
    };

    data.drafts.unshift(draft);
    await saveChromeStorage(data);

    return draft;
  }

  async function getDrafts(filters = {}) {
    const data = await getChromeStorage();

    let drafts = [...data.drafts];

    if (filters.status) {
      drafts = drafts.filter(
        draft => draft.status === filters.status
      );
    }

    if (filters.channel) {
      drafts = drafts.filter(
        draft => draft.channel === filters.channel
      );
    }

    return drafts;
  }

  async function approveDraft(id) {
    if (typeof id !== "string" || !id.trim()) throw new Error("Invalid draft ID.");
    const data = await getChromeStorage();

    const draft = data.drafts.find(item => item.id === id);

    if (!draft) {
      throw new Error("Draft not found.");
    }

    if (draft.status !== "pending_approval") {
      throw new Error("This draft is not awaiting approval.");
    }

    if (
      await isUnsubscribed(
        draft.recipient,
        draft.contact
      )
    ) {
      throw new Error("This contact has opted out.");
    }

    draft.status = "approved";
    draft.approvedAt = new Date().toISOString();

    await saveChromeStorage(data);

    return draft;
  }

  async function rejectDraft(id, reason = "") {
    if (typeof id !== "string" || !id.trim()) throw new Error("Invalid draft ID.");
    const data = await getChromeStorage();

    const draft = data.drafts.find(item => item.id === id);

    if (!draft) {
      throw new Error("Draft not found.");
    }

    draft.status = "rejected";
    draft.notes = String(reason).slice(0, 500);

    await saveChromeStorage(data);

    return draft;
  }

  async function markSent(id, details = {}) {
    if (typeof id !== "string" || !id.trim()) throw new Error("Invalid draft ID.");
    if (!details || typeof details !== "object" || Array.isArray(details)) {
      throw new Error("Invalid send details.");
    }
    const data = await getChromeStorage();

    const draft = data.drafts.find(item => item.id === id);

    if (!draft) {
      throw new Error("Draft not found.");
    }

    if (draft.status !== "approved") {
      throw new Error("Only approved drafts can be marked sent.");
    }

    if (
      await isUnsubscribed(
        draft.recipient,
        draft.contact
      )
    ) {
      throw new Error("This contact has opted out.");
    }

    draft.status = "sent";
    draft.sentAt = new Date().toISOString();

    data.history.unshift({
      id: makeId(),
      draftId: draft.id,
      channel: draft.channel,
      recipient: draft.recipient,
      contact: draft.contact,
      businessName: draft.businessName,
      businessType: draft.businessType || "SCLOM",
      sentAt: draft.sentAt,
      provider: details.provider || "manual",
      result: "sent"
    });

    await saveChromeStorage(data);

    return draft;
  }

  async function deleteDraft(id) {
    if (typeof id !== "string" || !id.trim()) throw new Error("Invalid draft ID.");
    const data = await getChromeStorage();

    const originalLength = data.drafts.length;

    data.drafts = data.drafts.filter(
      draft => draft.id !== id
    );

    if (data.drafts.length === originalLength) {
      throw new Error("Draft not found.");
    }

    await saveChromeStorage(data);

    return true;
  }

  async function unsubscribeEmail(email) {
    const normalized = normalizeEmail(email);

    if (!isValidEmail(normalized)) {
      throw new Error("Valid email is required.");
    }

    const data = await getChromeStorage();

    if (!data.unsubscribedEmails.includes(normalized)) {
      data.unsubscribedEmails.push(normalized);
    }

    data.drafts = data.drafts.filter(
      draft => normalizeEmail(draft.recipient) !== normalized
    );

    await saveChromeStorage(data);

    return true;
  }

  async function unsubscribeContact(contact) {
    const normalized = normalizeContact(contact);

    if (!normalized) {
      throw new Error("Contact is required.");
    }

    const data = await getChromeStorage();

    if (!data.unsubscribedContacts.includes(normalized)) {
      data.unsubscribedContacts.push(normalized);
    }

    data.drafts = data.drafts.filter(
      draft => normalizeContact(draft.contact) !== normalized
    );

    await saveChromeStorage(data);

    return true;
  }

  async function addFollowUp(options = {}) {
    if (!options || typeof options !== "object" || Array.isArray(options)) {
      throw new Error("Invalid follow-up data.");
    }
    const leadId = options.leadId;
    if (typeof leadId !== "string" || !leadId.trim()) {
      throw new Error("Lead ID is required.");
    }

    if (!leadId) {
      throw new Error("Lead ID is required.");
    }

    const date = new Date(options.date);

    if (Number.isNaN(date.getTime())) {
      throw new Error("A valid follow-up date is required.");
    }

    if (date.getTime() <= Date.now()) {
      throw new Error("Choose a future date and time for the follow-up.");
    }

    const data = await getChromeStorage();

    const followUp = {
      id: makeId(),
      leadId,
      date: date.toISOString(),
      note: String(options.note || "").slice(0, 500),
      status: "scheduled",
      createdAt: new Date().toISOString()
    };

    data.followUps.push(followUp);

    await saveChromeStorage(data);

    if (globalThis.chrome?.alarms?.create) {
      await chrome.alarms.create(`sclom-followup-${followUp.id}`, {
        when: date.getTime()
      });
    }

    return followUp;
  }

  async function getFollowUps() {
    const data = await getChromeStorage();

    return [...data.followUps].sort(
      (a, b) => new Date(a.date) - new Date(b.date)
    );
  }

  async function completeFollowUp(id) {
    if (typeof id !== "string" || !id.trim()) throw new Error("Invalid follow-up ID.");
    const data = await getChromeStorage();

    const item = data.followUps.find(
      followUp => followUp.id === id
    );

    if (!item) {
      throw new Error("Follow-up not found.");
    }

    item.status = "completed";
    item.completedAt = new Date().toISOString();

    await saveChromeStorage(data);

    if (globalThis.chrome?.alarms?.clear) {
      await chrome.alarms.clear(`sclom-followup-${id}`);
    }

    return item;
  }

  async function getStatistics() {
    const data = await getChromeStorage();

    return {
      totalDrafts: data.drafts.length,
      pendingApproval: data.drafts.filter(
        item => item.status === "pending_approval"
      ).length,
      approved: data.drafts.filter(
        item => item.status === "approved"
      ).length,
      sent: data.history.length,
      rejected: data.drafts.filter(
        item => item.status === "rejected"
      ).length,
      scheduledFollowUps: data.followUps.filter(
        item => item.status === "scheduled"
      ).length,
      unsubscribedEmails: data.unsubscribedEmails.length,
      unsubscribedContacts: data.unsubscribedContacts.length
    };
  }

  globalThis.SCLOM_OUTREACH = {
    createDraft,
    getDrafts,
    approveDraft,
    rejectDraft,
    markSent,
    deleteDraft,
    unsubscribeEmail,
    unsubscribeContact,
    addFollowUp,
    getFollowUps,
    completeFollowUp,
    getStatistics
  };
})();
