
document.addEventListener("DOMContentLoaded", async () => {
  const industryInput = document.getElementById("industry");
  const countrySelect = document.getElementById("country");
  const serviceSelect = document.getElementById("service");
  const searchBtn = document.getElementById("searchBtn");
  const dashboardBtn = document.getElementById("dashboardBtn");
  const leadCount = document.getElementById("leadCount");

  // Load saved leads
  const data = await chrome.storage.local.get("leads");
  leadCount.textContent = (data.leads || []).length;

  // Find leads on Google
  searchBtn.addEventListener("click", () => {
    const industry = industryInput.value.trim();
    const country = countrySelect.value;
    const service = serviceSelect.value;

    if (!industry) {
      alert("Please enter an industry.");
      industryInput.focus();
      return;
    }

    const query = `${industry} companies in ${country} offering opportunities for ${service} services contact email website`;

    chrome.tabs.create({
      url: "https://www.google.com/search?q=" +
        encodeURIComponent(query)
    });
  });

  // Open dashboard
  dashboardBtn.addEventListener("click", () => {
    chrome.tabs.create({
      url: chrome.runtime.getURL("dashboard.html")
    });
  });
});
