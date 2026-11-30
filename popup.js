(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const getValue = id => ($(id)?.value || "").trim();

  function showStatus(message, isError = false) {
    const element = $("statusMessage");
    if (!element) return;
    element.textContent = message;
    element.style.color = isError ? "#d9534f" : "#c9a44c";
  }

  async function getLeads() {
    const data = await chrome.storage.local.get("leads");
    return data.leads || [];
  }

  async function updateLeadCount() {
    const leads = await getLeads();
    if ($("leadCount")) $("leadCount").textContent = leads.length;
  }

  async function openSearches() {
    const options = {
      keyword: getValue("industry"),
      country: getValue("country") || "Worldwide",
      service: getValue("service")
    };

    if (!options.keyword && !options.service) {
      showStatus("Enter an industry or select a service first.", true);
      return;
    }

    if (!globalThis.SCLOM_SEARCH_ENGINE?.openAllSearches) {
      showStatus("Search engine did not load. Reload the extension.", true);
      return;
    }

    try {
      showStatus("Preparing six targeted public searches...");
      const opened = await globalThis.SCLOM_SEARCH_ENGINE.openAllSearches(options);
      showStatus(`${opened.length} public search pages opened. Review prospects manually.`);
    } catch (error) {
      showStatus(error.message || "Could not open search pages.", true);
    }
  }

  async function saveManualLead() {
    const business = getValue("business");
    const website = getValue("website");
    const email = getValue("email");

    if (!business && !website && !email) {
      showStatus("Enter a business name, website or email.", true);
      return;
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showStatus("Please enter a valid email address.", true);
      return;
    }

    const lead = {
      business,
      website,
      email: email.toLowerCase(),
      country: getValue("country"),
      service: getValue("service"),
      platform: "Manual",
      status: "New"
    };

    try {
      const response = await chrome.runtime.sendMessage({ type: "SAVE_LEADS", lead });
      if (!response?.success || response.savedCount !== 1) {
        showStatus("Lead already exists or could not be saved.", true);
        return;
      }

      $("business").value = "";
      $("website").value = "";
      $("email").value = "";
      await updateLeadCount();
      showStatus("Business lead saved successfully.");
    } catch {
      showStatus("Could not communicate with background service.", true);
    }
  }

  function addScanButton() {
    if ($("scanCurrentPageBtn")) return;
    const button = document.createElement("button");
    button.id = "scanCurrentPageBtn";
    button.type = "button";
    button.textContent = "Scan Current Page";

    const searchButton = $("searchBtn");
    if (searchButton?.parentElement) {
      searchButton.insertAdjacentElement("afterend", button);
    } else {
      document.querySelector(".container")?.appendChild(button);
    }
    button.addEventListener("click", scanCurrentPage);
  }

  async function scanCurrentPage() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id || !tab.url) {
        showStatus("No active page found.", true);
        return;
      }

      const supported = ["google.", "linkedin.com", "facebook.com", "instagram.com", "tiktok.com"];
      if (!supported.some(domain => tab.url.includes(domain))) {
        showStatus("Open a supported public search or social page first.", true);
        return;
      }

      showStatus("Scanning visible public page content...");
      const result = await chrome.tabs.sendMessage(tab.id, {
        type: "SCLOM_SCAN_VISIBLE_PAGE"
      });

      if (!result?.success) {
        showStatus(result?.error || "Page scan was unsuccessful.", true);
        return;
      }

      showStatus(`Found ${result.found} items. Added ${result.savedCount} new prospects for review.`);
    } catch {
      showStatus("This page could not be scanned. Reload the page after installing or updating the extension.", true);
    }
  }

  function openDashboard() {
    chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html") });
  }

  function initialize() {
    $("searchBtn")?.addEventListener("click", openSearches);
    $("saveLeadBtn")?.addEventListener("click", saveManualLead);
    $("dashboardBtn")?.addEventListener("click", openDashboard);
    addScanButton();
    updateLeadCount();
  }

  document.addEventListener("DOMContentLoaded", initialize);
})();
