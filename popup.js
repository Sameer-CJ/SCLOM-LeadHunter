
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

  async function updateCount() {
    const result = await chrome.storage.local.get("leads");
    leadCount.textContent = (result.leads || []).length;
  }

  await updateCount();

  // Search across six channels
  searchBtn.addEventListener("click", async () => {
    const selectedService = service.value;
    const selectedCountry = country.value;
    const selectedIndustry = industry.value.trim();

    const keywords = `"looking for" OR "need" OR "hiring" OR "seeking"`;
    const location = selectedCountry === "Worldwide"
      ? ""
      : ` "${selectedCountry}"`;

    const niche = selectedIndustry
      ? ` "${selectedIndustry}"`
      : "";

    const query =
      `${keywords} "${selectedService}"${niche}${location}`;

    const searches = [
      {
        name: "Google",
        url: "https://www.google.com/search?q=" +
          encodeURIComponent(query + " business contact")
      },
      {
        name: "LinkedIn",
        url: "https://www.linkedin.com/search/results/content/?keywords=" +
          encodeURIComponent(query)
      },
      {
        name: "Facebook",
        url: "https://www.facebook.com/search/posts/?q=" +
          encodeURIComponent(query)
      },
      {
        name: "Instagram",
        url: "https://www.google.com/search?q=" +
          encodeURIComponent(
            `site:instagram.com ${query}`
          )
      },
      {
        name: "TikTok",
        url: "https://www.tiktok.com/search?q=" +
          encodeURIComponent(query)
      },
      {
        name: "Business Email",
        url: "https://www.google.com/search?q=" +
          encodeURIComponent(
            query + ' ("email" OR "contact us")'
          )
      }
    ];

    for (const search of searches) {
      await chrome.tabs.create({
        url: search.url,
        active: false
      });
    }
  });

  // Save lead
  addLeadBtn.addEventListener("click", async () => {
    const name = business.value.trim();
    const site = website.value.trim();
    const mail = email.value.trim().toLowerCase();

    if (!name) {
      alert("Please enter business name.");
      return;
    }

    if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
      alert("Please enter a valid email.");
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
      source: "Manual",
      status: "New",
      createdAt: new Date().toISOString()
    });

    await chrome.storage.local.set({ leads });

    business.value = "";
    website.value = "";
    email.value = "";

    await updateCount();
    alert("Lead saved successfully!");
  });

  dashboardBtn.addEventListener("click", () => {
    chrome.tabs.create({
      url: chrome.runtime.getURL("dashboard.html")
    });
  });
});
