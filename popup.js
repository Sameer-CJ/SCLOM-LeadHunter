(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const value = id => ($(id)?.value || "").trim();
  const TARGET_COUNTRIES = ["United States", "United Kingdom", "Canada", "Australia"];

  function status(message, error = false) {
    const node = $("statusMessage");
    if (!node) return;
    node.textContent = message;
    node.style.color = error ? "#e05b5b" : "#d4a843";
  }

  async function refreshCount() {
    const data = await chrome.storage.local.get("leads");
    const leads = Array.isArray(data.leads)
      ? data.leads.filter(lead => lead && typeof lead === "object" && !Array.isArray(lead))
      : [];
    const count = $("leadCount");
    if (count) count.textContent = String(leads.length);
  }

  function selectedOptions() {
    return {
      keyword: value("industry"),
      country: value("country") || "Worldwide",
      service: value("service")
    };
  }

  async function findBuyers() {
    const options = selectedOptions();
    if (!options.service) {
      status("Select one of the 13 SCLOM services first.", true);
      return;
    }
    try {
      status("Preparing targeted public searches for USA, UK, Canada and Australia...");
      // Persist the user's latest discovery preferences and a bounded search history.
      const stored = await chrome.storage.local.get(["settings", "searchHistory"]);
      const previousSettings = stored.settings && typeof stored.settings === "object" && !Array.isArray(stored.settings)
        ? stored.settings
        : {};
      const previousHistory = Array.isArray(stored.searchHistory) ? stored.searchHistory : [];
      const searchRecord = {
        id: crypto.randomUUID(),
        keyword: options.keyword,
        country: options.country,
        service: options.service,
        platform: "All 6 channels",
        createdAt: new Date().toISOString()
      };
      await chrome.storage.local.set({
        settings: { ...previousSettings, country: options.country, targetCountry: options.country, service: options.service, industry: options.keyword },
        searchHistory: [searchRecord, ...previousHistory].slice(0, 200)
      });
      const opened = await globalThis.SCLOM_SEARCH_ENGINE.openAllSearches(options);
      const failed = Array.isArray(opened.failed) ? opened.failed : [];
      if (!opened.length) {
        status("No search tabs could be opened. Check Chrome permissions and try again.", true);
        return;
      }
      const summary = opened.length + " of 6 search tabs opened successfully.";
      status(failed.length
        ? summary + " " + failed.length + " could not open: " + failed.map(item => item.platform).join(", ") + ". Review the available results manually."
        : summary + " Review the results manually.");
    } catch (error) {
      status(error.message || "Could not open search tabs.", true);
    }
  }

  async function scanCurrentPage() {
    try {
      if (!value("service")) throw new Error("Select a SCLOM service before scanning.");
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id || !tab.url) throw new Error("No active browser tab found.");
      const supported = ["google.com", "linkedin.com", "facebook.com", "instagram.com", "tiktok.com"];
      const host = new URL(tab.url).hostname;
      if (!supported.some(domain => host === domain || host.endsWith("." + domain))) {
        throw new Error("Open a Google, LinkedIn, Facebook, Instagram or TikTok page first.");
      }
      status("Reviewing visible public page content...");
      const result = await chrome.tabs.sendMessage(tab.id, {
        type: "SCLOM_SCAN_VISIBLE_PAGE",
        country: value("country"),
        service: value("service")
      });
      if (!result?.success) throw new Error(result?.error || "No matching buyer posts found.");
      // Keep only a country detected from the prospect itself.
      // The selected country is a search preference, not proof of a prospect's location.
      const candidates = result.leads || [];
      if (!candidates.length) {
        status("No clear buyer-intent posts matching the selected service were found.");
        return;
      }
      const saved = await globalThis.SCLOM_REVIEW_ENGINE.saveCandidates(candidates);
      status("Found " + candidates.length + " possible buyers. " + saved.addedCount + " new prospects added to Review Prospects.");
    } catch (error) {
      status(error.message || "Could not scan this page. Refresh the page and try again.", true);
    }
  }

  async function saveManualLead() {
    try {
      const business = value("business");
      const website = value("website");
      const email = value("email");
      if (!business && !website && !email) {
        status("Enter a business name, website or email.", true);
        return;
      }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        status("Enter a valid email address.", true);
        return;
      }
      if (website) {
        let parsed;
        try { parsed = new URL(website); }
        catch { throw new Error("Enter a valid website URL including https://."); }
        if (!["http:", "https:"].includes(parsed.protocol)) {
          throw new Error("Website must use http:// or https://.");
        }
      }
      const lead = {
        business, website, email: email.toLowerCase(),
        country: value("country"), service: value("service"),
        platform: "Manual", status: "New"
      };
      const result = await chrome.runtime.sendMessage({ type: "SAVE_LEADS", lead });
      if (!result?.success || result.savedCount !== 1) {
        status("Lead already exists or could not be saved.", true);
        return;
      }
      $("business").value = "";
      $("website").value = "";
      $("email").value = "";
      await refreshCount();
      status("Lead saved successfully.");
    } catch (error) {
      status(error?.message || "Could not save this lead. Please try again.", true);
    }
  }

  async function runCampaign() {\n    const node=$("campaignStatus"); if(node) node.textContent="Searching all SCLOM and Pakistan fabric-buyer categories...";\n    try {\n      const result=await chrome.runtime.sendMessage({type:"SCLOM_CAMPAIGN_RUN_NOW"});\n      if(!result?.opened) throw new Error(result?.error||"Campaign could not start.");\n      if(node) node.textContent=result.opened.length+" of "+result.total+" search tabs opened. SCLOM service: "+result.scLomService+". Bajwa Industries: Pakistan fabric and garment buyers. Results are collected where public page scanning is supported.";\n    } catch(error) { if(node) node.textContent=error.message||"Campaign failed."; }\n  }\n  async function enableDaily() {\n    const node=$("campaignStatus");\n    try { const r=await chrome.runtime.sendMessage({type:"SCLOM_CAMPAIGN_ENABLE_DAILY"}); if(!r?.success) throw new Error(r?.error||"Could not enable schedule."); if(node) node.textContent="Daily search enabled. Next run: "+new Date(r.nextRun).toLocaleString()+" (browser must be running)."; }\n    catch(error){if(node)node.textContent=error.message||"Could not enable daily search.";}\n  }\n  async function disableDaily() {\n    const node=$("campaignStatus");\n    try { const r=await chrome.runtime.sendMessage({type:"SCLOM_CAMPAIGN_DISABLE_DAILY"}); if(!r?.success) throw new Error(r?.error||"Could not stop schedule."); if(node)node.textContent="Daily automatic search stopped."; }\n    catch(error){if(node)node.textContent=error.message||"Could not stop daily search.";}\n  }\n  function initialize() {
    $("searchBtn").addEventListener("click", findBuyers);\n    $("runCampaignBtn")?.addEventListener("click", runCampaign);\n    $("enableDailyBtn")?.addEventListener("click", enableDaily);\n    $("disableDailyBtn")?.addEventListener("click", disableDaily);
    $("scanCurrentPageBtn").addEventListener("click", scanCurrentPage);
    $("saveLeadBtn").addEventListener("click", saveManualLead);
    $("dashboardBtn").addEventListener("click", () => {
      chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html") });
    });
    refreshCount().catch(error => {
      status(error?.message || "Could not load saved lead count.", true);
    });
  }
  document.addEventListener("DOMContentLoaded", initialize);
})();