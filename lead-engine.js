
/* ==========================================
   SCLOM LEADHUNTER
   ADVANCED LEAD QUALIFICATION ENGINE
   ========================================== */

const SCLOM_LEAD_ENGINE = (() => {

  "use strict";

  const SERVICES = {
    "Online Media Management": {
      keywords: ["social media management","social media manager","manage social media","instagram management","facebook management","content scheduling"]
    },
    "Digital Marketing": {
      keywords: ["digital marketing","digital marketer","online marketing","marketing campaign","marketing strategy","business promotion"]
    },
    "Digital Direct Marketing": {
      keywords: ["direct marketing","email marketing","cold email","lead generation","email outreach","marketing outreach"]
    },
    "PDF Conversion": {
      keywords: ["pdf conversion","pdf to word","word to pdf","convert pdf","convert documents"]
    },
    "Document Formatting": {
      keywords: ["document formatting","word formatting","format a document","document editing","microsoft word formatting"]
    },
    "Copy Paste Tasks": {
      keywords: ["copy paste","copy and paste","copy paste tasks","data copying","copy data"]
    },
    "Web Development": {
      keywords: ["web development","web developer","website development","build a website","website developer","custom website"]
    },
    "Excel to PDF": {
      keywords: ["excel to pdf","spreadsheet to pdf","convert excel","convert xlsx to pdf"]
    },
    "Web Design": {
      keywords: ["web design","web designer","website design","website redesign","redesign website","business website"]
    },
    "Data Entry": {
      keywords: ["data entry","data entry specialist","data processing","enter data","spreadsheet data","database updating"]
    },
    "Microsoft Office": {
      keywords: ["microsoft office","microsoft word","microsoft excel","powerpoint","office documentation"]
    },
    "Account Management": {
      keywords: ["account management","account manager","manage accounts","account administration"]
    },
    "Typing": {
      keywords: ["typing","typist","document typing","typing services","transcription"]
    }
  };

  const BUYING_INTENT = [
    "looking for a freelancer","need someone","need a freelancer","hiring a freelancer",
    "seeking an agency","in search of a service","any recommendations for",
    "can anyone help with","want to hire","require a web designer","looking to hire",
    "freelancer needed","who can help with","need help with","need assistance with",
    "recommend someone for","searching for a freelancer","looking for someone to build"
  ];

  const SELLER_INTENT = ["we offer","our services","our portfolio","hire our team","we provide services","our agency offers","looking for clients","seeking clients","available for work"];

  const WEAK_INTENT = [
    "interested in",
    "want to learn",
    "how to become",
    "tutorial",
    "course",
    "training",
    "tips for",
    "free resources"
  ];

  const URGENT_WORDS = [
    "urgent",
    "asap",
    "immediately",
    "deadline",
    "this week",
    "today"
  ];

  const COUNTRIES = [
    "United States",
    "USA",
    "United Kingdom",
    "UK",
    "Canada",
    "Australia",
    "Pakistan"
  ];

  function normalize(value) {
    return String(value || "")
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function matchKeywords(text, keywords) {
    const normalized = normalize(text);

    return keywords.filter(keyword => {
      const pattern = new RegExp(
        `(^|\\s)${normalize(keyword).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=\\s|$)`
      );

      return pattern.test(normalized);
    });
  }

  function detectServices(text) {
    const detected = [];

    for (const [service, data] of Object.entries(SERVICES)) {
      const matches = matchKeywords(text, data.keywords);

      if (matches.length > 0) {
        detected.push({
          name: service,
          matches
        });
      }
    }

    return detected;
  }

  function detectIntent(text) {
    const normalized = normalize(text);

    const strongMatches = matchKeywords(
      normalized,
      BUYING_INTENT
    );

    const weakMatches = matchKeywords(
      normalized,
      WEAK_INTENT
    );

    return {
      strong: strongMatches.length > 0,
      strongMatches,
      weakMatches,
      rejected: weakMatches.length > 0 &&
        strongMatches.length === 0
    };
  }

  function detectUrgency(text) {
    return matchKeywords(text, URGENT_WORDS).length > 0;
  }

  function detectCountry(text, suppliedCountry) {
    if (
      suppliedCountry &&
      suppliedCountry !== "Worldwide" &&
      suppliedCountry !== "Unknown"
    ) {
      return suppliedCountry;
    }

    const normalized = normalize(text);

    return COUNTRIES.find(country =>
      normalized.includes(normalize(country))
    ) || "Unknown";
  }

  function calculateScore(data) {
    let score = 0;

    const content = normalize(data.requirement);
    const services = data.services || [];
    const intent = data.intent || {};

    if (services.length > 0) score += 30;

    if (intent.strong) score += 35;

    if (intent.strongMatches?.length > 1) {
      score += 5;
    }

    if (detectUrgency(content)) score += 10;

    if (
      content.includes("budget") ||
      content.includes("paid") ||
      content.includes("project") ||
      content.includes("freelancer")
    ) {
      score += 10;
    }

    if (content.length >= 150) score += 5;

    if (data.sourceUrl) score += 5;

    return Math.min(score, 100);
  }

  function classifyLead(score) {
    if (score >= 80) return "High Priority";
    if (score >= 60) return "Qualified";
    if (score >= 40) return "Potential";
    return "Low Priority";
  }

  function analyzeLead(rawLead) {
    if (!rawLead || typeof rawLead !== "object" || Array.isArray(rawLead)) {
      return {
        qualified: false,
        reason: "Invalid lead data."
      };
    }

    const requirement = String(
      rawLead.requirement || rawLead.text || ""
    ).slice(0, 5000);

    const services = detectServices(requirement);
    const intent = detectIntent(requirement);

    if (SELLER_INTENT.some(phrase => normalize(requirement).includes(normalize(phrase)))) {
      return { qualified: false, reason: "Seller or service-provider content, not a buyer request." };
    }

    if (services.length === 0) {
      return {
        qualified: false,
        reason: "No matching SCLOM service."
      };
    }

    if (intent.rejected) {
      return {
        qualified: false,
        reason: "Educational or informational content."
      };
    }

    if (!intent.strong) {
      return {
        qualified: false,
        reason: "No clear buying intent."
      };
    }

    const country = detectCountry(
      requirement,
      rawLead.country
    );

    const score = calculateScore({
      requirement,
      services,
      intent,
      sourceUrl: rawLead.sourceUrl
    });

    return {
      qualified: true,
      lead: {
        id: rawLead.id || crypto.randomUUID(),
        business: rawLead.business || "Potential Client",
        requirement,
        services: services.map(item => item.name),
        service: services[0].name,
        country,
        source: rawLead.source || "Unknown",
        sourceUrl: rawLead.sourceUrl || "",
        email: rawLead.email || "",
        website: rawLead.website || "",
        score,
        priority: classifyLead(score),
        status: "New",
        createdAt: new Date().toISOString()
      }
    };
  }

  function analyzeMultiple(leads) {
    if (!Array.isArray(leads)) {
      return {
        qualified: [],
        rejected: [],
        total: 0
      };
    }

    const qualified = [];
    const rejected = [];

    leads.slice(0, 500).forEach(item => {
      const result = analyzeLead(item);

      if (result.qualified) {
        qualified.push(result.lead);
      } else {
        rejected.push({
          input: item,
          reason: result.reason
        });
      }
    });

    qualified.sort((a, b) => b.score - a.score);

    return {
      qualified,
      rejected,
      total: leads.length,
      processedCount: Math.min(leads.length, 500),
      truncated: leads.length > 500,
      qualifiedCount: qualified.length,
      rejectedCount: rejected.length
    };
  }

  function getServices() {
    return Object.keys(SERVICES);
  }

  return {
    analyzeLead,
    analyzeMultiple,
    detectServices,
    detectIntent,
    calculateScore,
    classifyLead,
    detectCountry,
    getServices
  };

})();

// Browser and extension access
if (typeof globalThis !== "undefined") {
  globalThis.SCLOM_LEAD_ENGINE = SCLOM_LEAD_ENGINE;
}
