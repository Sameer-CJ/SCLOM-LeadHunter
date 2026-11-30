
/*
 * SCLOM LeadHunter
 * Main Popup Controller
 */

document.addEventListener("DOMContentLoaded", async () => {
  "use strict";

  const $ = id => document.getElementById(id);

  const searchBtn = $("searchBtn");
  const dashboardBtn = $("dashboardBtn");
  const leadCount = $("leadCount");

  const industryInput = $("industry");
  const countryInput = $("country");
  const serviceInput = $("service");

  const businessInput = $("business");
  const websiteInput = $("website");
  const emailInput = $("email");

  const saveLeadBtn = $("saveLeadBtn");

  function showMessage(message, isError = false) {
    let element = $("statusMessage");

    if (!element) {
      element = document.createElement("p");
      element.id = "statusMessage";
      element.className = "status-message";

      const container = document.querySelector(".container");

      if (container) {
        container.appendChild(element);
      }
    }

    element.textContent = message;
    element.classList.toggle("error-message", isError);
  }

  function getStorage(key) {
    return new Promise((resolve, reject) => {
      chrome.storage.local.get(key, result => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }

        resolve(result[key]);
      });
    });
  }

  function normalize(value) {
    return String(value || "").trim();
  }

  function normalizeEmail(value) {
    return normalize(value).toLowerCase();
  }

  function validEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }

  function validWebsite(website) {
    if (!website) return true;

    try {
      const url = new URL(
        website.startsWith("http")
          ? website
          : `https://${website}`
      );

      return url.protocol === "https:" ||
        url.protocol === "http:";
    } catch {
      return false;
    }
  }

  async function updateLeadCount() {
    try {
      const data = await getStorage("leads");
      const leads = Array.isArray(data) ? data : [];

      if (leadCount) {
        leadCount.textContent = leads.length;
      }
    } catch (error) {
      showMessage(error.message, true);
    }
  }

  async function openSearches() {
    const service = normalize(serviceInput?.value);
    const country = normalize(countryInput?.value);
    const keyword = normalize(industryInput?.value);

    if (!service && !keyword) {
      showMessage(
        "Please select a service or enter an industry.",
        true
      );
      return;
    }

    if (!globalThis.SCLOM_SEARCH_ENGINE) {
      showMessage(
        "Search engine integration is not loaded yet.",
        true
      );
      return;
    }

    searchBtn.disabled = true;
    searchBtn.textContent = "Preparing Searches...";

    try {
      const options = {
        service,
        country,
        keyword
      };

      const searches =
        globalThis.SCLOM_SEARCH_ENGINE.buildAllSearches(options);

      for (let i = 0; i < searches.length; i++) {
        await new Promise((resolve, reject) => {
          chrome.tabs.create(
            {
              url: searches[i].url,
              active: i === 0
            },
            tab => {
              if (chrome.runtime.lastError) {
                reject(
                  new Error(chrome.runtime.lastError.message)
                );
                return;
              }

              resolve(tab);
            }
          );
        });
      }

      showMessage(
        `${searches.length} search tabs prepared. Review prospects manually.`
      );
    } catch (error) {
      showMessage(error.message, true);
    } finally {
      searchBtn.disabled = false;
      searchBtn.textContent = "Find Worldwide Clients";
    }
  }

  async function saveManualLead() {
    const businessName = normalize(businessInput?.value);
    const website = normalize(websiteInput?.value);
    const email = normalizeEmail(emailInput?.value);

    if (!businessName && !website && !email) {
      showMessage(
        "Enter at least a business name, website or email.",
        true
      );
      return;
    }

    if (email && !validEmail(email)) {
      showMessage("Enter a valid email address.", true);
      return;
    }

    if (!validWebsite(website)) {
      showMessage("Enter a valid website URL.", true);
      return;
    }

    try {
      const existing = await getStorage("leads");
      const leads = Array.isArray(existing) ? existing : [];

      const normalizedWebsite = website
        ? website.toLowerCase().replace(/\/$/, "")
        : "";

      const duplicate = leads.some(lead => {
        const oldEmail = normalizeEmail(lead.email);

        const oldWebsite = normalize(lead.website)
          .toLowerCase()
          .replace(/\/$/, "");

        return (
          (email && oldEmail === email) ||
          (normalizedWebsite &&
            oldWebsite === normalizedWebsite)
        );
      });

      if (duplicate) {
        showMessage("This lead already exists.", true);
        return;
      }

      const lead = {
        id: `LEAD-${Date.now()}`,
        businessName,
        website,
        email,
        country: normalize(countryInput?.value) || "Worldwide",
        service: normalize(serviceInput?.value),
        platform: "Manual Entry",
        source: "User Added",
        score: 0,
        classification: "unreviewed",
        status: "reviewed",
        approvedByUser: true,
        createdAt: new Date().toISOString()
      };

      const response = await new Promise((resolve, reject) => {
        chrome.runtime.sendMessage(
          {
            type: "SAVE_LEADS",
            leads: [lead]
          },
          result => {
            if (chrome.runtime.lastError) {
              reject(
                new Error(chrome.runtime.lastError.message)
              );
              return;
            }

            if (!result || result.success === false) {
              reject(
                new Error(result?.error || "Could not save lead.")
              );
              return;
            }

            resolve(result);
          }
        );
      });

      businessInput.value = "";
      websiteInput.value = "";
      emailInput.value = "";

      await updateLeadCount();

      showMessage("Lead saved successfully.");
    } catch (error) {
      showMessage(error.message, true);
    }
  }

  if (searchBtn) {
    searchBtn.addEventListener("click", openSearches);
  }

  if (saveLeadBtn) {
    saveLeadBtn.addEventListener("click", saveManualLead);
  }

  if (dashboardBtn) {
    dashboardBtn.addEventListener("click", () => {
      chrome.tabs.create({
        url: chrome.runtime.getURL("dashboard.html")
      });
    });
  }

  await updateLeadCount();
});
