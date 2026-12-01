(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const value = id => ($(id)?.value || "").trim();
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
      const historyData = await chrome.storage.local.get("searchHistory");
      const history = Array.isArray(historyData.searchHistory) ? historyData.searchHistory : [];
      history.unshift({id:crypto.randomUUID(),businessType:"SCLOM + BAJWA",country:selectedCountry,service:value("service") || "All SCLOM services + Bajwa fabrics",keyword:value("industry"),platform:"All 6 public search channels",createdAt:new Date().toISOString()});
      await chrome.storage.local.set({searchHistory:history.slice(0,200)});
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
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes.leads) refreshCount().catch(() => {});
    });
    refreshCount().catch(error => {
      status(error?.message || "Could not load saved lead count.", true);
    });
  }
  document.addEventListener("DOMContentLoaded", initialize);
})();