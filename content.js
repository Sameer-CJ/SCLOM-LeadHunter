
(() => {
  // Prevent duplicate initialization
  if (window.__SCLOM_LEADHUNTER__) return;
  window.__SCLOM_LEADHUNTER__ = true;

  const platform = (() => {
    const host = location.hostname;

    if (host.includes("google.")) return "Google";
    if (host.includes("linkedin.com")) return "LinkedIn";
    if (host.includes("facebook.com")) return "Facebook";

    return "Other";
  })();

  // Extract publicly visible emails
  function findEmails(text) {
    const matches = text.match(
      /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g
    ) || [];

    return [...new Set(matches.map(email => email.toLowerCase()))]
      .filter(email =>
        !/\.(png|jpg|jpeg|gif|webp|svg)$/i.test(email)
      );
  }

  // Extract website links
  function findWebsite() {
    const links = [...document.querySelectorAll("a[href]")];

    const result = links.find(link => {
      try {
        const url = new URL(link.href);

        return (
          url.protocol === "https:" &&
          !url.hostname.includes("google.") &&
          !url.hostname.includes("linkedin.com") &&
          !url.hostname.includes("facebook.com")
        );
      } catch {
        return false;
      }
    });

    return result ? result.href : "";
  }

  // Extract business information
  function collectLeads() {
    const text = document.body.innerText || "";
    const emails = findEmails(text);

    const headings = [
      ...document.querySelectorAll("h1, h2, h3")
    ];

    const businessName = headings
      .map(item => item.innerText.trim())
      .find(value => value.length > 2) || document.title;

    const website = findWebsite();

    const leads = [];

    if (emails.length === 0 && !website) {
      return leads;
    }

    if (emails.length > 0) {
      emails.forEach(email => {
        leads.push({
          business: businessName,
          website: website,
          email: email,
          country: "Unknown",
          status: "New",
          source: platform
        });
      });
    } else if (website) {
      leads.push({
        business: businessName,
        website: website,
        email: "",
        country: "Unknown",
        status: "New",
        source: platform
      });
    }

    return leads;
  }

  // Save leads without deleting existing records
  async function saveLeads() {
    const newLeads = collectLeads();

    if (!newLeads.length) {
      alert("No public business contact details found.");
      return;
    }

    const result = await chrome.storage.local.get("leads");
    const savedLeads = result.leads || [];

    let added = 0;

    newLeads.forEach(lead => {
      const duplicate = savedLeads.some(existing =>
        (
          lead.email &&
          existing.email &&
          lead.email.toLowerCase() === existing.email.toLowerCase()
        ) ||
        (
          lead.website &&
          existing.website &&
          lead.website.toLowerCase() === existing.website.toLowerCase()
        )
      );

      if (!duplicate) {
        savedLeads.push(lead);
        added++;
      }
    });

    await chrome.storage.local.set({
      leads: savedLeads
    });

    alert(
      `${added} new leads saved from ${platform}!\n` +
      `${newLeads.length - added} duplicates skipped.`
    );
  }

  // Add a floating collection button
  const button = document.createElement("button");

  button.textContent = "SCLOM | Collect Leads";

  Object.assign(button.style, {
    position: "fixed",
    bottom: "20px",
    right: "20px",
    zIndex: "999999",
    padding: "13px 20px",
    background: "#171717",
    color: "#ffffff",
    border: "2px solid #c9a227",
    borderRadius: "8px",
    cursor: "pointer",
    fontSize: "14px",
    fontWeight: "bold"
  });

  button.addEventListener("click", saveLeads);

  document.body.appendChild(button);

  console.log("SCLOM LeadHunter ready:", platform);
})();
