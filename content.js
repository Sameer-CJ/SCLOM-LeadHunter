
/* =====================================
   SCLOM LEADHUNTER
   PLATFORM CONTENT ANALYZER
   ===================================== */

(() => {
  if (window.__SCLOM_LEADHUNTER__) return;
  window.__SCLOM_LEADHUNTER__ = true;

  const SERVICE_KEYWORDS = {
    "Online Media Management": [
      "social media manager",
      "manage social media",
      "social media management",
      "content management"
    ],

    "Digital Marketing": [
      "digital marketing",
      "marketing specialist",
      "digital marketer",
      "marketing services"
    ],

    "Digital Direct Marketing": [
      "direct marketing",
      "email marketing",
      "marketing campaign"
    ],

    "PDF Conversion": [
      "pdf conversion",
      "pdf to word",
      "convert pdf",
      "pdf editing"
    ],

    "Document Formatting": [
      "document formatting",
      "format word document",
      "document editing",
      "ms word formatting"
    ],

    "Copy Paste Tasks": [
      "copy paste",
      "copy and paste",
      "data copying"
    ],

    "Web Development": [
      "web developer",
      "website development",
      "website developer",
      "build a website"
    ],

    "Excel to PDF": [
      "excel to pdf",
      "convert excel",
      "spreadsheet conversion"
    ],

    "Web Design": [
      "web designer",
      "website design",
      "redesign website",
      "website redesign"
    ],

    "Data Entry": [
      "data entry",
      "data entry operator",
      "data processing",
      "enter data"
    ],

    "Microsoft Office": [
      "microsoft office",
      "ms office",
      "excel assistance",
      "word assistance"
    ],

    "Account Management": [
      "account manager",
      "account management",
      "manage business accounts"
    ],

    "Typing": [
      "typing work",
      "typing services",
      "document typing",
      "transcription"
    ]
  };

  const BUYING_INTENT = [
    "looking for",
    "need someone",
    "need a freelancer",
    "hiring",
    "seeking a",
    "in search of",
    "any recommendations",
    "can anyone help",
    "want to hire",
    "require a"
  ];

  function getPlatform() {
    const host = location.hostname;

    if (host.includes("linkedin.com")) return "LinkedIn";
    if (host.includes("facebook.com")) return "Facebook";
    if (host.includes("instagram.com")) return "Instagram";
    if (host.includes("tiktok.com")) return "TikTok";
    if (host.includes("google.com")) return "Google";

    return "Unknown";
  }

  function normalizeText(text) {
    return String(text || "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function detectService(text) {
    const content = normalizeText(text);

    for (const [service, keywords] of
      Object.entries(SERVICE_KEYWORDS)) {

      if (keywords.some(keyword =>
        content.includes(keyword)
      )) {
        return service;
      }
    }

    return null;
  }

  function analyzeRequirement(text) {
    const content = normalizeText(text);

    const matchedIntents = BUYING_INTENT.filter(
      phrase => content.includes(phrase)
    );

    return {
      buyingIntent: matchedIntents.length > 0,
      intentMatches: matchedIntents.length
    };
  }

  function calculateScore(text, service) {
    const content = normalizeText(text);

    let score = 0;

    const intent = analyzeRequirement(content);

    if (intent.buyingIntent) score += 40;

    if (service) score += 25;

    if (
      content.includes("budget") ||
      content.includes("paid") ||
      content.includes("freelancer")
    ) {
      score += 15;
    }

    if (
      content.includes("urgent") ||
      content.includes("asap")
    ) {
      score += 10;
    }

    if (content.length > 100) score += 10;

    return Math.min(score, 100);
  }

  function getVisibleText() {
    const selectors = [
      "article",
      '[role="article"]',
      '[data-id]',
      ".feed-shared-update-v2",
      ".x1yztbdb"
    ];

    const elements = new Set();

    selectors.forEach(selector => {
      document.querySelectorAll(selector).forEach(el => {
        if (el.innerText?.trim()) {
          elements.add(el);
        }
      });
    });

    return Array.from(elements);
  }

  function extractCandidates() {
    const platform = getPlatform();
    const candidates = [];

    getVisibleText().forEach(element => {
      const text = element.innerText || "";

      if (text.length < 30) return;

      const service = detectService(text);
      if (!service) return;

      const intent = analyzeRequirement(text);
      if (!intent.buyingIntent) return;

      const score = calculateScore(text, service);

      if (score < 40) return;

      candidates.push({
        business: "Potential Client",
        requirement: text.slice(0, 1500),
        service,
        source: platform,
        sourceUrl: location.href,
        score,
        status: "New",
        createdAt: new Date().toISOString()
      });
    });

    return candidates;
  }

  function getCandidates() {
    return extractCandidates();
  }

  chrome.runtime.onMessage.addListener(
    (request, sender, sendResponse) => {

      if (request?.type === "SCLOM_SCAN_PAGE") {
        try {
          const leads = getCandidates();

          sendResponse({
            success: true,
            platform: getPlatform(),
            count: leads.length,
            leads
          });

        } catch (error) {
          sendResponse({
            success: false,
            error: error.message
          });
        }
      }

      return true;
    }
  );

  console.log(
    "SCLOM LeadHunter analyzer ready:",
    getPlatform()
  );

})();
