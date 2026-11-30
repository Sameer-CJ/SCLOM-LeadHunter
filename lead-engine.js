
/* ==========================================
   SCLOM LEADHUNTER
   ADVANCED LEAD QUALIFICATION ENGINE
   ========================================== */

const SCLOM_LEAD_ENGINE = (() => {

  "use strict";

  const SERVICES = {
    "Online Media Management": {
      keywords: [
        "social media manager",
        "social media management",
        "manage social media",
        "social media assistant",
        "content management",
        "instagram management",
        "facebook management"
      ]
    },

    "Digital Marketing": {
      keywords: [
        "digital marketing",
        "digital marketer",
        "marketing specialist",
        "online marketing",
        "marketing campaign",
        "marketing strategy"
      ]
    },

    "Digital Direct Marketing": {
      keywords: [
        "direct marketing",
        "email marketing",
        "cold email",
        "lead generation",
        "email outreach",
        "marketing outreach"
      ]
    },

    "PDF Conversion": {
      keywords: [
        "pdf conversion",
        "pdf to word",
        "word to pdf",
        "convert pdf",
        "pdf editing",
        "pdf formatting"
      ]
    },

    "Document Formatting": {
      keywords: [
        "document formatting",
        "format word document",
        "document editing",
        "ms word formatting",
        "professional formatting",
        "report formatting"
      ]
    },

    "Copy Paste Tasks": {
      keywords: [
        "copy paste",
        "copy and paste",
        "copy typing",
        "data copying",
        "manual data transfer"
      ]
    },

    "Web Development": {
      keywords: [
        "web developer",
        "website development",
        "website developer",
        "build a website",
        "website creation",
        "web development services"
      ]
    },

    "Excel to PDF": {
      keywords: [
        "excel to pdf",
        "convert excel to pdf",
        "spreadsheet conversion",
        "excel conversion"
      ]
    },

    "Web Design": {
      keywords: [
        "web designer",
        "website design",
        "redesign website",
        "website redesign",
        "ui design",
        "business website design"
      ]
    },

    "Data Entry": {
      keywords: [
        "data entry",
        "data entry specialist",
        "data entry operator",
        "data processing",
        "enter data",
        "database updating"
      ]
    },

    "Microsoft Office": {
      keywords: [
        "microsoft office",
        "ms office",
        "excel assistance",
        "word assistance",
        "powerpoint presentation",
        "office documentation"
      ]
    },

    "Account Management": {
      keywords: [
        "account manager",
        "account management",
        "manage business accounts",
        "account assistant",
        "business account management"
      ]
    },

    "Typing": {
      keywords: [
        "typing work",
        "typing services",
        "document typing",
        "transcription",
        "typing assistant",
        "audio transcription"
      ]
    }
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
    "require a",
    "looking to hire",
    "freelancer needed",
    "job opening",
    "open position",
    "who can help",
    "need help with",
    "need assistance",
    "recommend someone",
    "searching for a",
    "looking for someone"
  ];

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
    "Pakistan",
    "Germany",
    "France",
    "United Arab Emirates",
    "UAE",
    "Saudi Arabia",
    "India",
    "Singapore",
    "New Zealand",
    "South Africa",
    "Ireland",
    "Netherlands",
    "Sweden",
    "Norway",
    "Japan"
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
    if (!rawLead || typeof rawLead !== "object") {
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

    leads.forEach(item => {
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
