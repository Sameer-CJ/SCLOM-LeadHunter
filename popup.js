(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const value = id => ($(id)?.value || "").trim();
  const TARGET_COUNTRIES = ["United States", "United Kingdom", "Canada", "Australia", "Pakistan"];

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
      status("Preparing SCLOM searches for " + options.country + "...");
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
        businessType: "SCLOM",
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
        country: value("country"), service: value("service"), businessType: "SCLOM",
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

  async function recordCampaignSearch(businessType, country, service) {
    const stored = await chrome.storage.local.get("searchHistory");
    const history = Array.isArray(stored.searchHistory) ? stored.searchHistory : [];
    history.unshift({id:crypto.randomUUID(),businessType,country,service,keyword:"",platform:"All 6 channels",createdAt:new Date().toISOString()});
    await chrome.storage.local.set({searchHistory:history.slice(0,200)});
  }

  async function runCampaign() {
    const node=$("campaignStatus"); if(node) node.textContent="Searching SCLOM service buyers in "+(value("country")||"Worldwide")+"...";
    try {
      const result=await chrome.runtime.sendMessage({type:"SCLOM_CAMPAIGN_RUN_SCLOM",country:value("country")||"Worldwide"});
      if(!result?.opened) throw new Error(result?.error||"SCLOM search could not start.");
      await recordCampaignSearch("SCLOM",value("country")||"Worldwide","All 13 SCLOM services");
      if(node) node.textContent=result.opened.length+" of "+result.total+" SCLOM search tabs opened. Bajwa data is kept separate.";
    } catch(error) { if(node) node.textContent=error.message||"SCLOM search failed."; }
  }
  async function runBajwa() {
    const node=$("campaignStatus"); if(node) node.textContent="Searching Pakistan-only Bajwa fabric and garment buyers...";
    try {
      const result=await chrome.runtime.sendMessage({type:"BAJWA_CAMPAIGN_RUN_NOW"});
      if(!result?.opened) throw new Error(result?.error||"Bajwa search could not start.");
      await recordCampaignSearch("BAJWA","Pakistan","Fabric & Garments");
      if(node) node.textContent=result.opened.length+" of "+result.total+" Bajwa search tabs opened. These prospects go only to the Bajwa Industries workspace.";
    } catch(error) { if(node) node.textContent=error.message||"Bajwa search failed."; }
  }
  async function runFullCycle() {
    const node=$("campaignStatus");
    const button=$("fullCycleBtn");
    if (button) button.disabled = true;
    if(node) node.textContent="Step 1/3: Searching SCLOM and Bajwa buyer results...";
    try {
      const selectedCountry = value("country") || "Worldwide";
      const savedSettings = await chrome.storage.local.get("settings");
      const oldSettings = savedSettings.settings && typeof savedSettings.settings === "object" ? savedSettings.settings : {};
      await chrome.storage.local.set({settings:{...oldSettings,country:selectedCountry,targetCountry:selectedCountry,service:value("service"),industry:value("industry")}});
      const result=await chrome.runtime.sendMessage({type:"SCLOM_CAMPAIGN_RUN_NOW",country:selectedCountry});
      if(!result?.opened || result.opened.length === 0) throw new Error(result?.error || "No buyer search tabs could be opened.");
      if(node) node.textContent="Step 2/3: " + result.opened.length + " search pages opened. Collecting and filtering results automatically...";
      const collection=await chrome.runtime.sendMessage({type:"SCLOM_CAMPAIGN_COLLECT_PENDING"});
      if(!collection?.success) throw new Error(collection?.error||"Could not start collection.");
      if(node) node.textContent="Step 3/3: " + collection.queued + " completed pages queued. Other pages will be collected as they finish loading. Qualified, non-duplicate buyers are saved automatically; review Search History for the final counts.";
    } catch(error) {
      if(node) node.textContent=error?.message||"Full buyer cycle failed.";
    } finally {
      if(button) button.disabled = false;
    }
  }

  async function enableDaily() {
    const node=$("campaignStatus");
    try { const r=await chrome.runtime.sendMessage({type:"SCLOM_CAMPAIGN_ENABLE_DAILY"}); if(!r?.success) throw new Error(r?.error||"Could not enable schedule."); if(node) node.textContent="Daily search enabled. Next run: "+new Date(r.nextRun).toLocaleString()+" (browser must be running)."; }
    catch(error){if(node)node.textContent=error.message||"Could not enable daily search.";}
  }
  async function disableDaily() {
    const node=$("campaignStatus");
    try { const r=await chrome.runtime.sendMessage({type:"SCLOM_CAMPAIGN_DISABLE_DAILY"}); if(!r?.success) throw new Error(r?.error||"Could not stop schedule."); if(node)node.textContent="Daily automatic search stopped."; }
    catch(error){if(node)node.textContent=error.message||"Could not stop daily search.";}
  }
  function initialize() {
    $("fullCycleBtn")?.addEventListener("click", runFullCycle);
    $("enableDailyBtn")?.addEventListener("click", enableDaily);
    $("disableDailyBtn")?.addEventListener("click", disableDaily);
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