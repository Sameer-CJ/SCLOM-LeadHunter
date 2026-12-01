/* Strict public-result extraction for buyer discovery. */
(() => {
  "use strict";
  if (globalThis.__SCLOM_CAMPAIGN_CONTENT__) return;
  globalThis.__SCLOM_CAMPAIGN_CONTENT__ = true;

  const norm = value => String(value || "").replace(/\s+/g, " ").trim();
  const blockedHosts = [
    "indeed.com","rozee.pk","glassdoor.com","ziprecruiter.com",
    "monster.com","simplyhired.com","careerbuilder.com","jobstreet.com",
    "jooble.org","talent.com","naukri.com","workable.com","greenhouse.io",
    "lever.co","smartrecruiters.com"
  ];
  const jobWords = /\b(remote jobs?|job search|job listings?|careers?|vacanc(?:y|ies)|salary|apply now|job description|resume required|cv required|internship)\b/i;
  const genericTitles = /^(web results?|search results?|public prospect|potential client|home|login|sign in|facebook|instagram|linkedin|tiktok|indeed)$/i;
  const buyerIntent = [
    "looking to hire","want to hire","need to hire","hiring a freelancer",
    "freelancer needed","looking for an agency","need an agency",
    "need someone to build","need someone to design","need a website",
    "website redesign needed","looking for digital marketing help",
    "need social media manager","need data entry help","need a virtual assistant",
    "need document formatting","need pdf conversion","need excel help",
    "seeking a marketing agency","request for proposal","rfp for website",
    "any recommendations for a web designer","anyone recommend a digital marketer",
    "looking for a freelancer","need a freelancer","want to outsource",
    "need lead generation","need typing services","need microsoft office help","looking for web design","need web design","looking for a web developer","need a web developer","looking for data entry","looking for a digital marketing agency","website developer needed","website designer needed"
  ];
  const sellerIntent = [
    "we offer","our services include","our services are","our portfolio",
    "hire our team","we provide services","our agency offers",
    "contact us for services","book our services","get a quote for our services",
    "fabric supplier in","textile supplier in","we manufacture fabric",
    "we supply fabric","we sell fabric","our fabric collection",
    "fabric for sale","buy fabric online","wholesale fabric supplier",
    "fabric shop","fabric store","fabric wholesaler","fabric exporter","fabric mill","textile mill","we manufacture knitted fabric",
    "we provide dyeing services","we provide fabric finishing","our fabric range","manufacturer of fabric",
    "we are fabric manufacturers","we are textile suppliers"
  ];
  const fabricIntent = [
    "looking for fabric supplier","need fabric supplier","supplier required",
    "fabric required","fabric requirement","bulk fabric order",
    "looking to source fabric","need knitted fabric","looking for knitted fabric",
    "fabric needed for hoodies","fabric needed for sportswear","garment factory fabric requirement",
    "garment manufacturer looking for fabric","sourcing fabrics","bulk order"
  ];

  function hostOf(value) {
    try { return new URL(value).hostname.toLowerCase().replace(/^www\./, ""); }
    catch { return ""; }
  }

  function isBlockedUrl(value) {
    const host = hostOf(value);
    return !host || blockedHosts.some(domain => host === domain || host.endsWith("." + domain));
  }

  function isSocialPost(value) {
    try {
      const url = new URL(value);
      const host = url.hostname.toLowerCase().replace(/^www\./, "");
      const path = url.pathname.toLowerCase();
      if (host === "linkedin.com" && (/\/posts\//.test(path) || /\/feed\/update\//.test(path))) return true;
      if (host === "facebook.com" && (/\/posts\//.test(path) || /\/groups\/[^/]+\/posts\//.test(path))) return true;
      if (host === "instagram.com" && (/\/p\//.test(path) || /\/reel\//.test(path))) return true;
      if (host === "tiktok.com" && /\/video\//.test(path)) return true;
      return false;
    } catch { return false; }
  }

  function cleanTitle(value) {
    return norm(value)
      .replace(/\s*[|·]\s*(Facebook|Instagram|LinkedIn|TikTok).*$/i, "")
      .replace(/\s*-\s*(Facebook|Instagram|LinkedIn|TikTok).*$/i, "")
      .trim();
  }

  function extract(task = {}) {
    const host = location.hostname.toLowerCase();
    const isGoogle = host === "google.com" || host.endsWith(".google.com");
    if (!isGoogle) return [];

    const nodes = new Set();
    [".MjjYud", "div.g", "[data-sokoban-container]"].forEach(selector => {
      document.querySelectorAll(selector).forEach(node => {
        if (norm(node.innerText).length > 60) nodes.add(node);
      });
    });

    const isBajwa = task.businessType === "BAJWA";
    const requiredTerms = isBajwa
      ? ["knitting","knitted fabric","dyeing","finishing","ready to use fabric","fleece","rib fabric","single jersey","interlock","garment manufacturing","fabric supplier","fabric sourcing","bulk fabric"]
      : (Array.isArray(task.serviceTerms) ? task.serviceTerms : [task.service || ""])
          .map(term => String(term).toLowerCase()).filter(Boolean);
    const intents = isBajwa ? fabricIntent : buyerIntent;
    const output = [];
    const seen = new Set();

    for (const node of nodes) {
      const text = norm(node.innerText).slice(0, 3000);
      const lower = text.toLowerCase();
      if (!requiredTerms.some(term => lower.includes(term))) continue;
      if (!intents.some(term => lower.includes(term))) continue;
      if (sellerIntent.some(term => lower.includes(term))) continue;
      if (jobWords.test(lower)) continue;
      if (isBajwa && !/\b(pakistan|pakistani|faisalabad|lahore|karachi|sialkot|gujranwala|multan|islamabad|rawalpindi|peshawar|quetta)\b/i.test(text)) continue;

      const heading = node.querySelector("h3");
      const anchor = heading?.closest("a[href]") || node.querySelector("a[href]");
      if (!anchor) continue;
      const sourceUrl = anchor.href;
      if (!/^https?:/i.test(sourceUrl) || isBlockedUrl(sourceUrl)) continue;
      if (/google\.[^/]+\/search/i.test(sourceUrl)) continue;

      const title = cleanTitle(heading?.innerText || anchor.innerText || anchor.getAttribute("aria-label"));
      if (!title || genericTitles.test(title) || title.length < 3 || jobWords.test(title)) continue;
      if (buyerIntent.some(term => title.toLowerCase().startsWith(term)) ||
          fabricIntent.some(term => title.toLowerCase().startsWith(term))) continue;

      const socialPost = isSocialPost(sourceUrl);
      const matchedService = isBajwa
        ? "Fabric & Garments"
        : (Object.entries(task.serviceMap || {}).find(([,terms]) => Array.isArray(terms) && terms.some(term => lower.includes(String(term).toLowerCase()))) || [task.service || "Unknown service"])[0];
      const emailMatch = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
      const email = emailMatch ? emailMatch[0].toLowerCase() : "";
      const links = Array.from(node.querySelectorAll("a[href]"))
        .map(link => link.href)
        .filter(url => /^https?:/i.test(url) && !isBlockedUrl(url));
      const website = links.find(url => {
        const h = hostOf(url);
        return h && !/(^|\.)?(google|linkedin|facebook|instagram|tiktok)\.com$/.test(h);
      }) || "";
      if (!email && !socialPost && !website) continue;
      const key = sourceUrl.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      output.push({
        business: title,
        website,
        email,
        requirement: text,
        text,
        sourceUrl,
        source: task.platform || "Google",
        platform: task.platform || "Google",
        country: isBajwa ? "Pakistan" : "Unknown",
        businessType: task.businessType || "SCLOM",
        service: matchedService,
        services: [matchedService],
        status: "New",
        createdAt: new Date().toISOString()
      });
      if (output.length >= 20) break;
    }
    return output;
  }

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request?.type !== "SCLOM_AUTO_COLLECT_PAGE") return;
    try {
      sendResponse({ success: true, candidates: extract(request.task || {}) });
    } catch (error) {
      sendResponse({ success: false, error: error.message || "Public page scan failed." });
    }
    return true;
  });
})();