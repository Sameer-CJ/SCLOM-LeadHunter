
(() => {
  "use strict";

  const STORAGE_KEY = "sclom_review_candidates";
  const MAX_STORED_CANDIDATES = 5000;
  const MAX_INCOMING_CANDIDATES = 500;

  function normalize(value, maxLength = 3000) {
    return String(value || "").trim().slice(0, maxLength);
  }

  function getIntentScore(text) {
    const content = normalize(text).toLowerCase();

    const strongIntent = [
      "looking for",
      "need a",
      "need help",
      "hiring",
      "seeking",
      "recommend a",
      "anyone know",
      "looking to hire",
      "want to build",
      "need someone"
    ];

    const weakIntent = [
      "interested in",
      "thinking about",
      "planning to",
      "suggestions for"
    ];

    let score = 0;

    for (const phrase of strongIntent) {
      if (content.includes(phrase)) score += 15;
    }

    for (const phrase of weakIntent) {
      if (content.includes(phrase)) score += 5;
    }

    return Math.min(score, 60);
  }

  function analyzeCandidate(candidate) {
    const text = normalize(
      candidate.text || candidate.description || candidate.content ||
      candidate.requirement,
      3000
    );

    const serviceResult = globalThis.SCLOM_LEAD_ENGINE?.analyzeLead
      ? globalThis.SCLOM_LEAD_ENGINE.analyzeLead({
          ...candidate,
          requirement: text,
          text
        })
      : null;

    const analyzedLead = serviceResult?.qualified ? serviceResult.lead : null;
    const intentScore = getIntentScore(text);
    const score = analyzedLead
      ? Number(analyzedLead.score || 0)
      : Math.min(intentScore, 35);

    let classification = "Low Priority";
    if (score >= 80) classification = "High Priority";
    else if (score >= 60) classification = "Qualified";
    else if (score >= 40) classification = "Potential";

    const priority = classification;

    return {
      ...candidate,
      id: candidate.id || crypto.randomUUID(),
      text,
      requirement: text,
      services: analyzedLead?.services || candidate.services || [],
      service: analyzedLead?.service || candidate.service || "",
      country: analyzedLead?.country || candidate.country || "Unknown",
      score,
      classification,
      priority,
      qualificationReason: serviceResult?.reason || "",
      reviewStatus: "Pending",
      analyzedAt: new Date().toISOString()
    };
  }

  async function getCandidates() {
    const data = await chrome.storage.local.get(STORAGE_KEY);
    return Array.isArray(data[STORAGE_KEY])
      ? data[STORAGE_KEY].filter(item => item && typeof item === "object" && !Array.isArray(item))
      : [];
  }

  async function saveCandidates(candidates) {
    const existing = await getCandidates();
    const incoming = (Array.isArray(candidates)
      ? candidates
      : [candidates]).slice(0, MAX_INCOMING_CANDIDATES);

    const added = [];

    for (const candidate of incoming) {
      if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) continue;

      const analyzed = analyzeCandidate(candidate);

      const normalizedText = normalize(analyzed.text).toLowerCase().slice(0, 180);
      const duplicate = existing.some(item => {
        const sameSource = item.sourceUrl &&
          analyzed.sourceUrl &&
          item.sourceUrl === analyzed.sourceUrl;
        const sameText = normalize(item.text).toLowerCase().slice(0, 180) === normalizedText;
        return sameSource && sameText;
      });

      if (!duplicate) {
        existing.push(analyzed);
        added.push(analyzed);
      }
    }

    const boundedCandidates = existing.slice(-MAX_STORED_CANDIDATES);
    await chrome.storage.local.set({
      [STORAGE_KEY]: boundedCandidates
    });

    return {
      success: true,
      addedCount: added.length,
      candidates: added,
      truncated: Array.isArray(candidates) && candidates.length > MAX_INCOMING_CANDIDATES,
      evictedCount: Math.max(0, existing.length - boundedCandidates.length)
    };
  }

  async function approveCandidate(id) {
    if (typeof id !== "string" || !id.trim()) {
      return { success: false, error: "Invalid candidate ID." };
    }
    const candidates = await getCandidates();
    const candidate = candidates.find(item => item.id === id);

    if (!candidate) {
      return { success: false, error: "Candidate not found" };
    }

    if (candidate.reviewStatus === "Approved") {
      return { success: false, error: "Already approved" };
    }

    const lead = {
      business: normalize(candidate.business || candidate.name),
      businessType: normalize(candidate.businessType || "SCLOM"),
      website: normalize(candidate.website),
      email: normalize(candidate.email),
      country: normalize(candidate.country),
      platform: normalize(candidate.platform),
      service: normalize(candidate.service),
      services: Array.isArray(candidate.services) ? candidate.services : [],
      score: Math.max(0, Math.min(100, Number(candidate.score) || 0)),
      priority: normalize(candidate.priority || candidate.classification || "Low Priority"),
      sourceUrl: normalize(candidate.sourceUrl),
      notes: normalize(candidate.text || candidate.requirement),
      status: "New"
    };

    if (!lead.business && !lead.email && !lead.website && !lead.sourceUrl) {
      return {
        success: false,
        error: "Candidate needs a business name, website, email or source page"
      };
    }

    const response = await chrome.runtime.sendMessage({
      type: "SAVE_LEADS",
      lead
    });

    if (!response?.success || response.savedCount !== 1) {
      return {
        success: false,
        error: response?.savedCount === 0
          ? "Lead already exists or could not be saved"
          : "Could not save lead"
      };
    }

    candidate.reviewStatus = "Approved";
    candidate.approvedAt = new Date().toISOString();

    await chrome.storage.local.set({
      [STORAGE_KEY]: candidates
    });

    return {
      success: true,
      lead: response.saved[0]
    };
  }

  async function rejectCandidate(id) {
    if (typeof id !== "string" || !id.trim()) {
      return { success: false, error: "Invalid candidate ID." };
    }
    const candidates = await getCandidates();
    const candidate = candidates.find(item => item.id === id);

    if (!candidate) {
      return { success: false, error: "Candidate not found" };
    }

    candidate.reviewStatus = "Rejected";
    candidate.rejectedAt = new Date().toISOString();

    await chrome.storage.local.set({
      [STORAGE_KEY]: candidates
    });

    return { success: true };
  }

  async function deleteCandidate(id) {
    if (typeof id !== "string" || !id.trim()) {
      return { success: false, error: "Invalid candidate ID." };
    }
    const candidates = await getCandidates();
    const updated = candidates.filter(item => item.id !== id);

    await chrome.storage.local.set({
      [STORAGE_KEY]: updated
    });

    return { success: true };
  }

  globalThis.SCLOM_REVIEW_ENGINE = {
    analyzeCandidate,
    saveCandidates,
    getCandidates,
    approveCandidate,
    rejectCandidate,
    deleteCandidate
  };
})();
