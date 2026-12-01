(() => {
  "use strict";

  const REVIEW_KEY = "sclom_review_candidates";

  const SELECTORS = {
    linkedin: [".feed-shared-update-v2", ".occludable-update", ".search-result"],
    facebook: ['[role="article"]'],
    instagram: ["article"],
    tiktok: ['[data-e2e="search-card"]', '[data-e2e="recommend-list-item-container"]'],
    google: [".MjjYud", ".g", ".local-results"]
  };

  function getPlatform() {
    const host = location.hostname.toLowerCase();
    if (host.includes("linkedin.com")) return "LinkedIn";
    if (host.includes("facebook.com")) return "Facebook";
    if (host.includes("instagram.com")) return "Instagram";
    if (host.includes("tiktok.com")) return "TikTok";
    if (host.includes("google.")) return "Google";
    return "Unknown";
  }

  function getVisibleText(element) {
    if (!element) return "";
    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    if (rect.width === 0 || rect.height === 0 ||
        style.display === "none" || style.visibility === "hidden") return "";
    return (element.innerText || element.textContent || "")
      .replace(/\s+/g, " ").trim().slice(0, 3000);
  }

  function getSourceUrl(element) {
    const link = element.querySelector("a[href]");
    if (!link) return location.href;
    try {
      const url = new URL(link.href, location.origin);
      return ["http:", "https:"].includes(url.protocol) ? url.href : location.href;
    } catch {
      return location.href;
    }
  }

  function extractEmail(text) {
    const match = String(text || "").match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    return match ? match[0].toLowerCase() : "";
  }

  function extractWebsite(element) {
    const links = Array.from(element.querySelectorAll("a[href]"));
    for (const link of links) {
      try {
        const url = new URL(link.href, location.href);
        if (url.protocol !== "https:" && url.protocol !== "http:") continue;
        const host = url.hostname.toLowerCase();
        if (host === location.hostname.toLowerCase()) continue;
        if (/google|linkedin|facebook|instagram|tiktok/.test(host)) continue;
        return url.href;
      } catch {
        // Ignore malformed or non-web links.
      }
    }
    return "";
  }

  function extractCandidates() {
    const platform = getPlatform();
    const selectors = SELECTORS[platform.toLowerCase()] || [];
    const elements = selectors.flatMap(selector => {
      try { return Array.from(document.querySelectorAll(selector)); }
      catch { return []; }
    });

    const candidates = [];
    const seen = new Set();

    for (const element of new Set(elements)) {
      const text = getVisibleText(element);
      if (text.length < 35) continue;

      const sourceUrl = getSourceUrl(element);
      const uniqueKey = `${sourceUrl}|${text.slice(0, 120)}`;
      if (seen.has(uniqueKey)) continue;
      seen.add(uniqueKey);

      candidates.push({
        id: crypto.randomUUID(),
        text,
        platform,
        sourceUrl,
        pageUrl: location.href,
        business: "",
        website: extractWebsite(element),
        email: extractEmail(text),
        country: "",
        service: "",
        collectedAt: new Date().toISOString()
      });
      if (candidates.length >= 40) break;
    }
    return candidates;
  }

  async function saveForReview(candidates) {
    if (globalThis.SCLOM_REVIEW_ENGINE?.saveCandidates) {
      const result = await globalThis.SCLOM_REVIEW_ENGINE.saveCandidates(
        candidates.map(candidate => ({
          ...candidate,
          requirement: candidate.text
        }))
      );
      return {
        savedCount: result.addedCount || 0,
        duplicateCount: candidates.length - (result.addedCount || 0)
      };
    }

    // Fallback keeps the same review storage format if the review engine
    // has not loaded for any reason.
    const data = await chrome.storage.local.get(REVIEW_KEY);
    const existing = Array.isArray(data[REVIEW_KEY])
      ? data[REVIEW_KEY].filter(item => item && typeof item === "object" && !Array.isArray(item))
      : [];
    const validCandidates = Array.isArray(candidates)
      ? candidates.filter(candidate => candidate && typeof candidate === "object" && !Array.isArray(candidate))
      : [];
    const additions = validCandidates.filter(candidate =>
      !existing.some(item =>
        item.sourceUrl === candidate.sourceUrl &&
        item.text?.slice(0, 120) === String(candidate.text || "").slice(0, 120)
      )
    ).map(candidate => ({
      ...candidate,
      score: 0,
      classification: "Unclassified",
      reviewStatus: "Pending",
      analyzedAt: new Date().toISOString()
    }));

    await chrome.storage.local.set({
      [REVIEW_KEY]: [...existing, ...additions]
    });

    return {
      savedCount: additions.length,
      duplicateCount: validCandidates.length - additions.length
    };
  }

  async function scanCurrentPage() {
    const platform = getPlatform();
    if (platform === "Unknown") {
      return { success: false, error: "This website is not supported." };
    }

    const candidates = extractCandidates();
    const result = await saveForReview(candidates);
    return {
      success: true,
      platform,
      found: candidates.length,
      ...result,
      pageUrl: location.href
    };
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (sender.id !== chrome.runtime.id || !sender.tab?.id) return;
    if (message?.type !== "SCLOM_SCAN_VISIBLE_PAGE") return;
    scanCurrentPage()
      .then(sendResponse)
      .catch(error => sendResponse({
        success: false,
        error: error.message || "Page scan failed."
      }));
    return true;
  });

  globalThis.SCLOM_PLATFORM_ADAPTERS = {
    getPlatform,
    extractCandidates,
    scanCurrentPage
  };
})();
