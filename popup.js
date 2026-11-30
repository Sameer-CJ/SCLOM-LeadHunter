
document.addEventListener("DOMContentLoaded", async () => {
  const industry = document.getElementById("industry");
  const country = document.getElementById("country");
  const service = document.getElementById("service");

  const searchBtn = document.getElementById("searchBtn");
  const addLeadBtn = document.getElementById("addLeadBtn");
  const dashboardBtn = document.getElementById("dashboardBtn");
  const leadCount = document.getElementById("leadCount");

  const business = document.getElementById("business");
  const website = document.getElementById("website");
  const email = document.getElementById("email");
  const leadCountry = document.getElementById("leadCountry");

  // Update saved lead count
  async function updateCount() {
    const result = await chrome.storage.local.get("leads");
    const leads = result.leads || [];
    leadCount.textContent = leads.length;
  }

  await updateCount();

  // Service-specific buyer search
  function buildSearchQuery(selectedService, selectedCountry, niche) {
    const countryTerm = `"${selectedCountry}"`;

    if (selectedService === "Website Design") {
      const businesses = niche
        ? `"${niche}"`
        : '("small business" OR restaurant OR clinic OR "real estate agency" OR "law firm")';

      return `${businesses} ${countryTerm} ("contact us" OR "about us") -("web design agency" OR "web development company")`;
    }

    if (selectedService === "Data Entry") {
      const businesses = niche
        ? `"${niche}"`
        : '("ecommerce store" OR "online retailer" OR wholesaler OR distributor)';

      return `${businesses} ${countryTerm} ("product catalog" OR inventory OR "contact us") -("data entry service" OR "data entry company")`;
    }

    return `${niche} ${countryTerm} business contact`;
  }

  // Find potential buyers
  searchBtn.addEventListener("click", () => {
    const selectedCountry = country.value;
    const selectedService = service.value;
    const niche = industry.value.trim();

    const allowedCountries = [
      "USA",
      "UK",
      "Canada",
      "Australia"
    ];

    if (!allowedCountries.includes(selectedCountry)) {
      alert("Please select a target country.");
      return;
    }

    const query = buildSearchQuery(
      selectedService,
      selectedCountry,
      niche
    );

    const googleURL =
      "https://www.google.com/search?q=" +
      encodeURIComponent(query);

    chrome.tabs.create({ url: googleURL });
  });

  // Save a business lead manually
  addLeadBtn.addEventListener("click", async () => {
    const name = business.value.trim();
    const site = website.value.trim();
    const mail = email.value.trim().toLowerCase();

    if (!name) {
      alert("Please enter business name.");
      business.focus();
      return;
    }

    if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
      alert("Please enter a valid email.");
      email.focus();
      return;
    }

    const result = await chrome.storage.local.get("leads");
    const leads = result.leads || [];

    const duplicate = leads.some(lead =>
      (mail && lead.email?.toLowerCase() === mail) ||
      (site && lead.website?.toLowerCase() === site.toLowerCase())
    );

    if (duplicate) {
      alert("This lead already exists!");
      return;
    }

    leads.push({
      business: name,
      website: site,
      email: mail,
      country: leadCountry.value,
      service: service.value,
      status: "New",
      source: "Manual"
    });

    await chrome.storage.local.set({ leads });

    business.value = "";
    website.value = "";
    email.value = "";

    await updateCount();

    alert("Business lead saved successfully!");
  });

  // Open dashboard
  dashboardBtn.addEventListener("click", () => {
    chrome.tabs.create({
      url: chrome.runtime.getURL("dashboard.html")
    });
  });
});
