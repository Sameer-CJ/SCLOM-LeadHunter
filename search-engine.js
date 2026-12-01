/* SCLOM LeadHunter: public buyer searches for six discovery channels. */
(() => {
  "use strict";
  const SERVICES = {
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
  const INTENT = ['"looking to hire"', '"want to hire"', '"need to hire"', '"freelancer needed"', '"need someone to build"', '"need someone to design"', '"looking for an agency"', '"need a virtual assistant"', '"need data entry help"', '"need a social media manager"', '"website redesign needed"', '"request for proposal"', '"need help with"'];
  const SELLER_EXCLUSIONS = '-"we offer" -"our services" -"our portfolio" -"hire our team" -"we provide services" -"our agency offers" -"contact us for services" -"fabric supplier" -"textile supplier" -"we sell fabric" -"we supply fabric" -"fabric for sale" -"buy fabric online" -"fabric shop" -"fabric store"';
  const COUNTRIES = ["United States", "United Kingdom", "Canada", "Australia", "Pakistan"];
  const PLATFORMS = [
    { id: "google", name: "Google", query: "" },
    { id: "linkedin", name: "LinkedIn", query: "site:linkedin.com/posts OR site:linkedin.com/feed" },
    { id: "facebook", name: "Facebook", query: "site:facebook.com" },
    { id: "instagram", name: "Instagram", query: "site:instagram.com" },
    { id: "tiktok", name: "TikTok", query: "site:tiktok.com" },
    { id: "email", name: "Public Business Emails", query: '("contact us" OR "business email" OR email)' }
  ];
  const clean = value => String(value || "").trim();
  function buildQuery(options = {}, channel = "google") {
    const service = clean(options.service);
    const keyword = clean(options.keyword);
    if (!SERVICES[service]) throw new Error("Choose one of the available SCLOM services.");
    const selected = PLATFORMS.find(item => item.id === channel);
    if (!selected) throw new Error("Unsupported discovery channel.");
    const quote = term => '"' + term.replace(/"/g, "") + '"';
    const serviceGroup = "(" + SERVICES[service].slice(0, 4).map(quote).join(" OR ") + ")";
    const intentGroup = "(" + INTENT.slice(0, 6).map(quote).join(" OR ") + ")";
    let query = selected.query ? "(" + selected.query + ") " : "";
    if (keyword) query += quote(keyword) + " ";
    query += serviceGroup + " " + intentGroup + " " + SELLER_EXCLUSIONS + " -jobs -careers -vacancies -salary -resume -internship";
    const country = clean(options.country) || "Worldwide";
    if (country === "Worldwide") {
      query += ' (' + COUNTRIES.map(item => '"' + item + '"').join(" OR ") + ')';
    } else if (COUNTRIES.includes(country)) {
      query += ' "' + country + '"';
    } else {
      throw new Error("Choose USA, UK, Canada, Australia or Pakistan.");
    }
    return query;
  }
  function buildSearchUrl(options, channel) {
    return "https://www.google.com/search?q=" + encodeURIComponent(buildQuery(options, channel));
  }
  function buildAllSearches(options) {
    return PLATFORMS.map(item => ({ id: item.id, name: item.name, query: buildQuery(options, item.id), url: buildSearchUrl(options, item.id) }));
  }
  async function openAllSearches(options) {
    // Build every URL before opening tabs so invalid selections never leave a partial batch.
    const searches = buildAllSearches(options);
    const opened = [];
    const failed = [];

    for (const item of searches) {
      try {
        const tab = await new Promise((resolve, reject) => {
          chrome.tabs.create({ url: item.url, active: false }, result => {
            if (chrome.runtime.lastError) {
              reject(new Error(chrome.runtime.lastError.message));
            } else if (!result || typeof result.id !== "number") {
              reject(new Error("The browser did not return a valid tab."));
            } else {
              resolve(result);
            }
          });
        });
        opened.push({ platform: item.name, tabId: tab.id, url: item.url });
      } catch (error) {
        failed.push({
          platform: item.name,
          error: String(error?.message || "Could not open search tab.").slice(0, 240)
        });
      }
    }

    // Preserve the existing array return type for callers that only need successful tabs.
    opened.failed = failed;
    return opened;
  }
  globalThis.SCLOM_SEARCH_ENGINE = {
    buildQuery, buildSearchUrl, buildAllSearches, openAllSearches,
    getServices: () => Object.keys(SERVICES),
    getCountries: () => ["Worldwide", ...COUNTRIES],
    getPlatforms: () => PLATFORMS.map(({id,name}) => ({id,name}))
  };
})();