
/*
 * SCLOM LeadHunter
 * Worldwide Public Search Engine
 *
 * Creates targeted Google searches for public business information.
 * Does not bypass logins, scrape private content or send messages.
 */

(() => {
  "use strict";

  const SERVICES = {
    "Online Media Management": [
      "social media management",
      "social media manager",
      "manage business social media"
    ],
    "Digital Marketing": [
      "digital marketing services",
      "digital marketing agency",
      "need digital marketing"
    ],
    "Digital Direct Marketing": [
      "direct marketing services",
      "marketing campaign services"
    ],
    "PDF Conversion": [
      "PDF conversion service",
      "convert PDF documents"
    ],
    "Document Formatting": [
      "document formatting service",
      "Word document formatting"
    ],
    "Copy Paste Tasks": [
      "copy paste data entry",
      "copy paste work required"
    ],
    "Web Development": [
      "website developer needed",
      "web development services",
      "need a website"
    ],
    "Excel to PDF": [
      "Excel to PDF conversion",
      "spreadsheet formatting service"
    ],
    "Web Design": [
      "website designer needed",
      "web design services",
      "need website redesign"
    ],
    "Data Entry": [
      "data entry services",
      "data entry specialist needed",
      "data entry work"
    ],
    "Microsoft Office": [
      "Microsoft Office assistance",
      "Excel Word PowerPoint services"
    ],
    "Account Management": [
      "account management services",
      "business account manager needed"
    ],
    "Typing": [
      "typing services",
      "document typing service",
      "transcription typing work"
    ]
  };

  const BUYING_INTENT = [
    "looking for",
    "need",
    "hiring",
    "seeking",
    "recommend",
    "anyone know",
    "looking to hire",
    "project",
    "freelancer needed",
    "service required"
  ];

  const COUNTRY_OPTIONS = [
    "Worldwide",
    "United States",
    "United Kingdom",
    "Canada",
    "Australia",
    "Pakistan",
    "United Arab Emirates",
    "Saudi Arabia",
    "Germany",
    "France",
    "Netherlands",
    "New Zealand"
  ];

  const PLATFORMS = [
    {
      id: "google",
      name: "Google",
      query: ""
    },
    {
      id: "linkedin",
      name: "LinkedIn",
      query: "site:linkedin.com/posts OR site:linkedin.com/feed"
    },
    {
      id: "facebook",
      name: "Facebook",
      query: "site:facebook.com"
    },
    {
      id: "instagram",
      name: "Instagram",
      query: "site:instagram.com"
    },
    {
      id: "tiktok",
      name: "TikTok",
      query: "site:tiktok.com"
    },
    {
      id: "email",
      name: "Public Business Emails",
      query: '("contact us" OR "business email" OR email)'
    }
  ];

  function normalize(value) {
    return String(value || "").trim();
  }

  function getServiceKeywords(service) {
    return SERVICES[service] || [];
  }

  function getSearchTerms(service, customKeyword) {
    const keywords = getServiceKeywords(service);

    if (keywords.length === 0 && !customKeyword) {
      throw new Error("Select a valid SCLOM service or enter a keyword.");
    }

    const terms = [
      ...keywords,
      ...BUYING_INTENT
    ];

    if (customKeyword) {
      terms.unshift(normalize(customKeyword));
    }

    return [...new Set(terms)].slice(0, 12);
  }

  function buildQuery(options = {}, platform = "google") {
    const service = normalize(options.service);
    const country = normalize(options.country);
    const customKeyword = normalize(options.keyword);

    const selectedPlatform = PLATFORMS.find(
      item => item.id === platform
    );

    if (!selectedPlatform) {
      throw new Error("Unsupported search platform.");
    }

    const terms = getSearchTerms(service, customKeyword);

    const intentTerms = BUYING_INTENT
      .slice(0, 7)
      .map(term => `"${term}"`)
      .join(" OR ");

    const serviceTerms = terms
      .slice(0, 5)
      .map(term => `"${term}"`)
      .join(" OR ");

    let query = `(${serviceTerms}) AND (${intentTerms})`;

    if (selectedPlatform.query) {
      query = `${selectedPlatform.query} ${query}`;
    }

    if (
      country &&
      country.toLowerCase() !== "worldwide"
    ) {
      query += ` "${country}"`;
    }

    return query;
  }

  function buildSearchUrl(options = {}, platform = "google") {
    const query = buildQuery(options, platform);

    return (
      "https://www.google.com/search?q=" +
      encodeURIComponent(query)
    );
  }

  function buildAllSearches(options = {}) {
    return PLATFORMS.map(platform => ({
      id: platform.id,
      name: platform.name,
      query: buildQuery(options, platform.id),
      url: buildSearchUrl(options, platform.id)
    }));
  }

  async function openSearch(options = {}, platform = "google") {
    const url = buildSearchUrl(options, platform);

    if (!chrome?.tabs?.create) {
      throw new Error("Chrome tabs permission is unavailable.");
    }

    return new Promise((resolve, reject) => {
      chrome.tabs.create({ url, active: true }, tab => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }

        resolve(tab);
      });
    });
  }

  async function openAllSearches(options = {}) {
    const searches = buildAllSearches(options);
    const openedTabs = [];

    for (const search of searches) {
      const tab = await new Promise((resolve, reject) => {
        chrome.tabs.create(
          { url: search.url, active: false },
          result => {
            if (chrome.runtime.lastError) {
              reject(new Error(chrome.runtime.lastError.message));
              return;
            }

            resolve(result);
          }
        );
      });

      openedTabs.push({
        platform: search.name,
        tabId: tab.id,
        url: search.url
      });
    }

    return openedTabs;
  }

  function getServices() {
    return Object.keys(SERVICES);
  }

  function getCountries() {
    return [...COUNTRY_OPTIONS];
  }

  function getPlatforms() {
    return PLATFORMS.map(({ id, name }) => ({
      id,
      name
    }));
  }

  globalThis.SCLOM_SEARCH_ENGINE = {
    getServices,
    getCountries,
    getPlatforms,
    getServiceKeywords,
    buildQuery,
    buildSearchUrl,
    buildAllSearches,
    openSearch,
    openAllSearches
  };
})();
