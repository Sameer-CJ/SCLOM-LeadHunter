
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

  // Update saved lead counter
  async function updateCount() {
    const result = await chrome.storage.local.get("leads");
    const leads = result.leads || [];
    leadCount.textContent = leads.length;
  }

  await updateCount();

  // Save Business Lead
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

    const newLead = {
      business: name,
      website: site,
      email: mail,
      country: leadCountry.value,
      status: "New"
    };

    leads.push(newLead);

    await chrome.storage.local.set({ leads });

    business.value = "";
    website.value = "";
    email.value = "";

    await updateCount();

    alert("Lead saved successfully!");
  });

  // Google Lead Search
  searchBtn.addEventListener("click", () => {
    const industryName = industry.value.trim();

    if (!industryName) {
      alert("Please enter an industry.");
      industry.focus();
      return;
    }

    const query = `${industryName} companies in ${country.value} contact email website`;

    const googleURL =
      "https://www.google.com/search?q=" +
      encodeURIComponent(query);

    chrome.tabs.create({ url: googleURL });
  });

  // Open Dashboard
  dashboardBtn.addEventListener("click", () => {
    chrome.tabs.create({
      url: chrome.runtime.getURL("dashboard.html")
    });
  });
});
