
document.addEventListener("DOMContentLoaded", async () => {
  const data = await chrome.storage.local.get("leads");
  const leads = data.leads || [];

  document.getElementById("leadCount").textContent =
    leads.length;

  document.getElementById("searchBtn").addEventListener("click", () => {
    const industry = document.getElementById("industry").value.trim();
    const country = document.getElementById("country").value;

    if (!industry) {
      alert("Please enter an industry.");
      return;
    }

    const query = encodeURIComponent(
      `${industry} businesses in ${country}`
    );

    chrome.tabs.create({
      url: `https://www.google.com/search?q=${query}`
    });
  });

  document.getElementById("dashboardBtn").addEventListener("click", () => {
    chrome.tabs.create({
      url: chrome.runtime.getURL("dashboard.html")
    });
  });
});
