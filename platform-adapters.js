
/*
 * SCLOM LeadHunter
 * Platform Adapters
 *
 * Reads limited, currently visible page content only.
 * No private data access, hidden API calls or login bypass.
 */

(() => {
  "use strict";

  const MAX_ITEMS = 40;
  const MAX_TEXT_LENGTH = 1500;

  const PLATFORM_CONFIG = {
    linkedin: {
      name: "LinkedIn",
      selectors: [
        "main",
        "article",
        '[role="article"]'
      ]
    },

    facebook: {
      name: "Facebook",
      selectors: [
        '[role="main"]',
        '[role="article"]',
        "main"
      ]
    },

    instagram: {
      name: "Instagram",
      selectors: [
        "main",
        "article"
      ]
    },

    tiktok: {
      name: "TikTok",
      selectors: [
        "main",
        '[data-e2e="recommend-list-item-container"]',
        '[data-e2e="search-card-container"]'
      ]
    },

    google: {
      name: "Google",
      selectors: [
        "#search",
        "#rso",
        "main"
      ]
    }
  };

  function getPlatform() {
    const host = location.hostname.toLowerCase();

    if (host.includes("linkedin.com")) return "linkedin";
    if (host.includes("facebook.com")) return "facebook";
    if (host.includes("instagram.com")) return "instagram";
    if (host.includes("tiktok.com")) return "tiktok";
    if (host.includes("google.com")) return "google";

    return null;
  }

  function isVisible(element) {
    if (!element || !element.isConnected) {
      return false;
    }

    const style = window.getComputedStyle(element);
    const rect = element.getBoundingClientRect();

    return (
      style.display !== "none" &&
      style.visibility !== "hidden" &&
      Number(style.opacity) !== 0 &&
      rect.width > 0 &&
      rect.height > 0
    );
  }

  function cleanText(value) {
    return String(value || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, MAX_TEXT_LENGTH);
  }

  function collectVisibleContainers(platform) {
    const config = PLATFORM_CONFIG[platform];

    if (!config) return [];

    const found = new Set();

    for (const selector of config.selectors) {
      document.querySelectorAll(selector).forEach(element => {
        if (found.size >= MAX_ITEMS * 3) return;

        if (isVisible(element)) {
          found.add(element);
        }
      });
    }

    return [...found];
  }

  function extractText(container) {
    if (!container) return "";

    const text = cleanText(container.innerText);

    if (!text || text.length < 25) {
      return "";
    }

    return text;
  }

  function extractLinks(container) {
    const links = [];

    if (!container) return links;

    container.querySelectorAll("a[href]").forEach(anchor => {
      if (links.length >= 5) return;
      if (!isVisible(anchor)) return;

      try {
        const url = new URL(anchor.href);

        if (
          url.protocol !== "https:" &&
          url.protocol !== "http:"
        ) {
          return;
        }

        links.push({
          text: cleanText(anchor.innerText).slice(0, 100),
          url: url.href
        });
      } catch {
        // Ignore malformed links.
      }
    });

    return links;
  }

  function extractCandidates(platform) {
    const containers = collectVisibleContainers(platform);
    const results = [];
    const seen = new Set();

    for (const container of containers) {
      if (results.length >= MAX_ITEMS) break;

      const text = extractText(container);

      if (!text) continue;

      const fingerprint = text.toLowerCase();

      if (seen.has(fingerprint)) continue;

      seen.add(fingerprint);

      results.push({
        platform,
        platformName: PLATFORM_CONFIG[platform].name,
        text,
        links: extractLinks(container),
        pageUrl: location.href,
        capturedAt: new Date().toISOString(),
        sourceType: "visible_page_content",
        requiresReview: true
      });
    }

    return results;
  }

  function scanCurrentPage() {
    const platform = getPlatform();

    if (!platform) {
      return {
        success: false,
        error: "This website is not supported.",
        candidates: []
      };
    }

    const candidates = extractCandidates(platform);

    return {
      success: true,
      platform,
      platformName: PLATFORM_CONFIG[platform].name,
      pageUrl: location.href,
      totalFound: candidates.length,
      candidates,
      notice: "Review every result before saving it as a lead."
    };
  }

  function sendScanResult() {
    const result = scanCurrentPage();

    if (!chrome?.runtime?.sendMessage) {
      return Promise.resolve(result);
    }

    return new Promise(resolve => {
      chrome.runtime.sendMessage(
        {
          type: "SCLOM_PLATFORM_SCAN_RESULT",
          payload: result
        },
        response => {
          if (chrome.runtime.lastError) {
            resolve(result);
            return;
          }

          resolve({
            ...result,
            backgroundResponse: response || null
          });
        }
      );
    });
  }

  globalThis.SCLOM_PLATFORM_ADAPTERS = {
    getPlatform,
    scanCurrentPage,
    sendScanResult
  };

  chrome.runtime?.onMessage?.addListener(
    (message, sender, sendResponse) => {
      if (message?.type !== "SCLOM_SCAN_VISIBLE_PAGE") {
        return;
      }

      sendScanResult()
        .then(sendResponse)
        .catch(error => {
          sendResponse({
            success: false,
            error: error.message,
            candidates: []
          });
        });

      return true;
    }
  );
})();
