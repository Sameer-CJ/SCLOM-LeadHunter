
(() => {
  "use strict";

  const REVIEW_KEY = "sclom_review_candidates";

  const SELECTORS = {
    linkedin: [
      ".feed-shared-update-v2",
      ".occludable-update",
      ".search-result"
    ],

    facebook: [
      '[role="article"]'
    ],

    instagram: [
      "article"
    ],

    tiktok: [
      '[data-e2e="search-card"]',
      '[data-e2e="recommend-list-item-container"]'
    ],

    google: [
      ".MjjYud",
      ".g",
      ".local-results"
    ]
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

  function getSelectors(platform) {
    const key = platform.toLowerCase();
    return SELECTORS[key] || [];
  }

  function getVisibleText(element) {
    if (!element) return "";

    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);

    if (
      rect.width === 0 ||
      rect.height === 0 ||
      style.display === "none" ||
      style.visibility === "hidden"
    ) {
      return "";
    }

    return (element.innerText || element.textContent || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 3000);
  }

  function getSourceUrl(element) {
    const link = element.querySelector("a[href]");

    if (!link) return location.href;

    try {
      const url = new URL(link.href, location.origin);

      if (!["http:", "https:"].includes(url.protocol)) {
        return location.href;
      }

      return url.href;
    } catch {
      return location.href;
    }
  }

  function extractCandidates() {
    const platform = getPlatform();
    const selectors = getSelectors(platform);

    const elements = selectors.flatMap(selector => {
      try {
        return Array.from(document.querySelectorAll(selector));
      } catch {
        return [];
      }
    });

    const uniqueElements = [...new Set(elements)];
    const candidates = [];
    const seen = new Set();

    for (const element of uniqueElements) {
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
        website: "",
        email: "",
        country: "",
        service: "",
        collectedAt: new Date().toISOString()
      });

      if (candidates.length >= 40) break;
    }

    return candidates;
  }

  async function saveForReview(candidates) {
    const data = await chrome.storage.local.get(REVIEW_KEY);
    const existing = data[REVIEW_KEY] || [];

    const newCandidates = [];

    for (const candidate of candidates) {
      const duplicate = existing.some(item =>
        item.sourceUrl === candidate.sourceUrl &&
        item.text?.slice(0, 120) === candidate.text.slice(0, 120)
      );

      if (duplicate) continue;

      const analysis = globalThis.SCLOM_LEAD_ENGINE?.analyzeLead
        ? globalThis.SCLOM_LEAD_ENGINE.analyzeLead(candidate)
        : null;

      const score = Number(analysis?.score || 0);

      let classification = "Low Potential";

      if (score >= 60) {
        classification = "High Potential";
      } else if (score >= 30) {
        classification = "Medium Potential";
      }

      newCandidates.push({
        ...candidate,
        score,
        classification,
        reviewStatus: "Pending",
        analyzedAt: new Date().toISOString()
      });
    }

    await chrome.storage.local.set({
      [REVIEW_KEY]: [...existing, ...newCandidates]
    });

    return {
      savedCount: newCandidates.length,
      duplicateCount: candidates.length - newCandidates.length
    };
  }

  async function scanCurrentPage() {
    const platform = getPlatform();

    if (platform === "Unknown") {
      return {
        success: false,
        error: "This website is not supported."
      };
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

  chrome.runtime.onMessage.addListener(
    (message, sender, sendResponse) => {
      if (message.type !== "SCLOM_SCAN_VISIBLE_PAGE") {
        return;
      }

      scanCurrentPage()
        .then(sendResponse)
        .catch(error => {
          sendResponse({
            success: false,
            error: error.message
          });
        });

      return true;
    }
  );

  globalThis.SCLOM_PLATFORM_ADAPTERS = {
    getPlatform,
    extractCandidates,
    scanCurrentPage
  };
})();
