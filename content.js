/* SCLOM LeadHunter: visible public-page buyer-intent scanner. */
(() => {
  "use strict";
  if (window.__SCLOM_LEADHUNTER__) return;
  window.__SCLOM_LEADHUNTER__ = true;

  const SERVICE_TERMS = {
  "Online Media Management": [
    "social media management",
    "social media manager",
    "manage social media",
    "instagram management",
    "facebook management",
    "content scheduling"
  ],
  "Digital Marketing": [
    "digital marketing",
    "digital marketer",
    "online marketing",
    "marketing campaign",
    "marketing strategy",
    "business promotion"
  ],
  "Digital Direct Marketing": [
    "direct marketing",
    "email marketing",
    "cold email",
    "lead generation",
    "email outreach",
    "marketing outreach"
  ],
  "PDF Conversion": [
    "pdf conversion",
    "pdf to word",
    "word to pdf",
    "convert pdf",
    "convert documents"
  ],
  "Document Formatting": [
    "document formatting",
    "word formatting",
    "format a document",
    "document editing",
    "microsoft word formatting"
  ],
  "Copy Paste Tasks": [
    "copy paste",
    "copy and paste",
    "copy paste tasks",
    "data copying",
    "copy data"
  ],
  "Web Development": [
    "web development",
    "web developer",
    "website development",
    "build a website",
    "website developer",
    "custom website"
  ],
  "Excel to PDF": [
    "excel to pdf",
    "spreadsheet to pdf",
    "convert excel",
    "convert xlsx to pdf"
  ],
  "Web Design": [
    "web design",
    "web designer",
    "website design",
    "website redesign",
    "redesign website",
    "business website"
  ],
  "Data Entry": [
    "data entry",
    "data entry specialist",
    "data processing",
    "enter data",
    "spreadsheet data",
    "database updating"
  ],
  "Microsoft Office": [
    "microsoft office",
    "microsoft word",
    "microsoft excel",
    "powerpoint",
    "office documentation"
  ],
  "Account Management": [
    "account management",
    "account manager",
    "manage accounts",
    "account administration"
  ],
  "Typing": [
    "typing",
    "typist",
    "document typing",
    "typing services",
    "transcription"
  ]
};
  const BUYING_INTENT = [
    "looking to hire","want to hire","need to hire","freelancer needed",
    "need someone to build","need someone to design","need a website",
    "website redesign needed","need social media manager","need data entry help",
    "need a virtual assistant","need document formatting","need pdf conversion",
    "looking for a freelancer","need a freelancer","looking for an agency",
    "need an agency","want to outsource","request for proposal","need help with"
  ];
  const SELLER_INTENT = ["we offer","our services","our portfolio","hire our team","we provide services","our agency offers","looking for clients","seeking clients","available for work","fabric supplier","textile supplier","we sell fabric","we supply fabric","fabric for sale","buy fabric online","fabric shop","fabric store"];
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
      if (SELLER_INTENT.some(term => lower.includes(term))) continue;
      if (WEAK_INTENT.some(term => lower.includes(term)) && !/need|hiring|looking to hire|freelancer needed/.test(lower)) continue;
      const score = Math.min(100, 45 + (lower.length > 150 ? 10 : 0) + (/(budget|paid|urgent|asap|deadline)/.test(lower) ? 15 : 0));
      const heading = node.querySelector("h1, h2, h3, [role='heading']");
      const business = (heading?.innerText || "").trim().slice(0, 160);
      const links = [...node.querySelectorAll("a[href]")].map(link => link.href);
      const candidateLink = links.find(href => {
        try {
          const url = new URL(href);
          return ["http:", "https:"].includes(url.protocol) &&
            !url.hostname.endsWith("google.com") &&
            url.href !== location.href;
        } catch {
          return false;
        }
      }) || "";
      const websiteLink = links.find(href => {
        try {
          const url = new URL(href);
          const host = url.hostname.toLowerCase();
          const platformHosts = ["google.com", "linkedin.com", "facebook.com", "instagram.com", "tiktok.com"];
          return ["http:", "https:"].includes(url.protocol) &&
            !platformHosts.some(domain => host === domain || host.endsWith("." + domain));
        } catch {
          return false;
        }
      }) || "";
      const emailMatch = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
      found.push({
        business,
        email: emailMatch ? emailMatch[0].toLowerCase() : "",
        website: websiteLink,
        requirement: text,
        text,
        service,
        services: [service],
        platform: source,
        source,
        sourceUrl: candidateLink || location.href,
        score,
        priority: score >= 70 ? "High Priority" : "Potential",
        status: "New",
        createdAt: new Date().toISOString()
      });
    }
    return found;
  }

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (sender.id !== chrome.runtime.id) return;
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