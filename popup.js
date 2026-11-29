
document.addEventListener("DOMContentLoaded", async () => {

  // Load saved leads
  const data = await chrome.storage.local.get("leads");
  const leads = data.leads || [];

  document.getElementById("leadCount").textContent = leads.length;

  // Find Leads - Google Search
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

  // Open Dashboard
  document.getElementById("dashboardBtn").addEventListener("click", () => {

    chrome.tabs.create({
      url: chrome.runtime.getURL("dashboard.html")
    });

  });

  // Add Test Lead Button
  const testBtn = document.createElement("button");

  testBtn.textContent = "Add Test Lead";
  testBtn.style.background = "#e5b83b";
  testBtn.style.padding = "10px";
  testBtn.style.marginTop = "10px";
  testBtn.style.width = "100%";

  document.body.appendChild(testBtn);

  // Save Test Lead
  testBtn.addEventListener("click", async () => {

    const result = await chrome.storage.local.get("leads");
    const savedLeads = result.leads || [];

    savedLeads.push({
      business: "SCLOM Test Business",
      website: "https://example.com",
      email: "test@example.com",
      country: "USA",
      status: "New"
    });

    await chrome.storage.local.set({
      leads: savedLeads
    });

    document.getElementById("leadCount").textContent =
      savedLeads.length;

    alert("Test lead saved successfully!");

  });

});
