/* SCLOM LeadHunter: visible public-page buyer-intent scanner. */
(() => {
  "use strict";
  if (window.__SCLOM_LEADHUNTER__) return;
  window.__SCLOM_LEADHUNTER__ = true;

  const SERVICE_TERMS = {
    "Web Design": ["website design", "web design", "website redesign", "redesign my website", "web designer", "business website", "build a website", "new website"],
    "Data Entry": ["data entry", "data-entry", "data entry specialist", "data processing", "spreadsheet data", "enter data", "data management"]
  };
  const BUYING_INTENT = [
    "looking for", "need a", "need someone", "need help", "hiring",
    "want to hire", "seeking", "recommend someone", "anyone know",
    "looking to hire", "project", "require a", "freelancer needed"
  ];
  const WEAK_INTENT = ["learn web design", "web design course", "tutorial", "tips for", "how to become"];

  function platform() {
    const host = location.hostname;
    if (host.includes("linkedin.com")) return "LinkedIn";
    if (host.includes("facebook.com")) return "Facebook";
    if (host.includes("instagram.com")) return "Instagram";
    if (host.includes("tiktok.com")) return "TikTok";
    if (host.includes("google.")) return "Google";
    return "Unknown";
  }
  function normalize(text) { return String(text || "").replace(/\s+/g, " ").trim().toLowerCase(); }
  function getService(text, requested) {
    const content = normalize(text);
    const allowed = requested && SERVICE_TERMS[requested] ? [requested] : Object.keys(SERVICE_TERMS);
    return allowed.find(service => SERVICE_TERMS[service].some(term => content.includes(term))) || "";
  }
  function getPostElements() {
    const selectors = ["article", '[role="article"]', ".feed-shared-update-v2", '[data-testid*="post"]', '[data-e2e*="recommend"]', ".MjjYud"];
    const found = new Set();
    selectors.forEach(selector => document.querySelectorAll(selector).forEach(node => {
      if (node.innerText && node.innerText.trim().length >= 35) found.add(node);
    }));
    return [...found];
  }
  function extract(request = {}) {
    const found = [];
    const source = platform();
    const requestedService = request.service || "";
    for (const node of getPostElements()) {
      const text = (node.innerText || "").trim().slice(0, 3000);
      const lower = normalize(text);
      const service = getService(text, requestedService);
      if (!service || !BUYING_INTENT.some(term => lower.includes(term))) continue;
      if (WEAK_INTENT.some(term => lower.includes(term)) && !/need|hiring|looking to hire|freelancer needed/.test(lower)) continue;
      const score = Math.min(100, 45 + (lower.length > 150 ? 10 : 0) + (/(budget|paid|urgent|asap|deadline)/.test(lower) ? 15 : 0));
      found.push({
        business: "Potential Client",
        requirement: text,
        text,
        service,
        services: [service],
        platform: source,
        source,
        sourceUrl: location.href,
        score,
        priority: score >= 70 ? "High Priority" : "Potential",
        status: "New",
        createdAt: new Date().toISOString()
      });
    }
    return found;
  }

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request?.type !== "SCLOM_SCAN_VISIBLE_PAGE" && request?.type !== "SCLOM_SCAN_PAGE") return;
    try {
      const leads = extract(request);
      sendResponse({ success: true, platform: platform(), found: leads.length, leads });
    } catch (error) {
      sendResponse({ success: false, error: error.message || "Page scan failed." });
    }
    return true;
  });
  console.log("SCLOM LeadHunter public buyer scanner ready:", platform());
})();