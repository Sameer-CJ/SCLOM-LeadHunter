
/*
 * SCLOM LeadHunter
 * Dashboard Controller
 */

document.addEventListener("DOMContentLoaded", () => {
  "use strict";

  const app = document.createElement("div");
  app.id = "sclomDashboard";
  app.className = "dashboard";

  document.body.replaceChildren(app);

  let allLeads = [];

  const escapeHTML = value =>
    String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);

  function formatDate(value) {
    if (!value) return "Unknown";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
      ? "Unknown"
      : date.toLocaleDateString();
  }

  function renderLayout() {
    app.innerHTML = `
      <aside class="sidebar">
        <div class="logo">
          <h1>SCLOM</h1>
          <p>LeadHunter | Office & Web Solutions</p>
        </div>

        <nav class="nav-menu">
          <a href="#overview" class="active">Dashboard</a>
          <a href="#leads">Saved Leads</a>
          <a href="#settings">Settings</a>
        </nav>
      </aside>

      <main class="main-content">
        <header class="topbar">
          <div>
            <h2>Lead Dashboard</h2>
            <p>Manage and review your worldwide prospects.</p>
          </div>

          <div class="topbar-actions">
            <button class="button secondary" id="refreshBtn">
              Refresh
            </button>
          </div>
        </header>

        <section id="overview">
          <div class="stats-grid">
            <div class="stat-card">
              <span>Total Leads</span>
              <strong id="totalLeads">0</strong>
              <small>Saved prospects</small>
            </div>

            <div class="stat-card">
              <span>Hot Leads</span>
              <strong id="hotLeads">0</strong>
              <small>High relevance score</small>
            </div>

            <div class="stat-card">
              <span>Warm Leads</span>
              <strong id="warmLeads">0</strong>
              <small>Potential prospects</small>
            </div>

            <div class="stat-card">
              <span>Unreviewed</span>
              <strong id="unreviewedLeads">0</strong>
              <small>Require attention</small>
            </div>
          </div>
        </section>

        <section class="panel" id="leads">
          <div class="panel-header">
            <div>
              <h3>Saved Leads</h3>
              <p>Search and manage your prospect list.</p>
            </div>

            <button class="button secondary" id="exportBtn">
              Export CSV
            </button>
          </div>

          <div class="filters">
            <div>
              <label for="searchInput">Search leads</label>
              <input
                id="searchInput"
                type="search"
                placeholder="Business, email or website..."
              >
            </div>

            <div>
              <label for="countryFilter">Country</label>
              <select id="countryFilter">
                <option value="">All Countries</option>
              </select>
            </div>

            <div>
              <label for="statusFilter">Classification</label>
              <select id="statusFilter">
                <option value="">All Leads</option>
                <option value="hot">Hot</option>
                <option value="warm">Warm</option>
                <option value="cold">Cold</option>
                <option value="unreviewed">Unreviewed</option>
              </select>
            </div>
          </div>

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Business</th>
                  <th>Email</th>
                  <th>Country</th>
                  <th>Service</th>
                  <th>Score</th>
                  <th>Classification</th>
                  <th>Date</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody id="leadsTable">
                <tr>
                  <td colspan="8">Loading leads...</td>
                </tr>
              </tbody>
            </table>
          </div>

          <p id="dashboardMessage" class="status-message"></p>
        </section>

        <section class="panel" id="settings">
          <div class="panel-header">
            <div>
              <h3>LeadHunter Information</h3>
              <p>Current system information.</p>
            </div>
          </div>

          <div class="notice">
            Leads are stored locally in your browser.
            Review prospect details before contacting anyone.
            Outreach must be approved by you before sending.
          </div>

          <p style="color:#aaa;font-size:12px;">
            SCLOM LeadHunter — Worldwide Prospect Management
          </p>
        </section>
      </main>
    `;
  }

  function showMessage(message, isError = false) {
    const element = document.getElementById("dashboardMessage");

    if (!element) return;

    element.textContent = message;
    element.className = isError
      ? "status-message error-message"
      : "status-message";
  }

  function sendMessage(message) {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage(message, response => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }

        if (!response || response.success === false) {
          reject(new Error(
            response?.error || "Extension request failed."
          ));
          return;
        }

        resolve(response);
      });
    });
  }

  async function loadLeads() {
    try {
      const response = await sendMessage({
        type: "GET_LEADS"
      });

      allLeads = Array.isArray(response.leads)
        ? response.leads
        : [];

      updateStatistics();
      populateCountries();
      renderLeads();

      showMessage("Dashboard data updated.");
    } catch (error) {
      allLeads = [];
      updateStatistics();
      renderLeads();

      showMessage(error.message, true);
    }
  }

  function updateStatistics() {
    const total = allLeads.length;

    const hot = allLeads.filter(
      lead => lead.classification === "hot"
    ).length;

    const warm = allLeads.filter(
      lead => lead.classification === "warm"
    ).length;

    const unreviewed = allLeads.filter(
      lead =>
        lead.classification === "unreviewed" ||
        lead.status === "unreviewed"
    ).length;

    document.getElementById("totalLeads").textContent = total;
    document.getElementById("hotLeads").textContent = hot;
    document.getElementById("warmLeads").textContent = warm;
    document.getElementById("unreviewedLeads").textContent =
      unreviewed;
  }

  function populateCountries() {
    const select = document.getElementById("countryFilter");
    const previous = select.value;

    const countries = [
      ...new Set(
        allLeads
          .map(lead => lead.country)
          .filter(Boolean)
      )
    ].sort();

    select.innerHTML =
      '<option value="">All Countries</option>';

    countries.forEach(country => {
      const option = document.createElement("option");
      option.value = country;
      option.textContent = country;
      select.appendChild(option);
    });

    select.value = previous;
  }

  function getFilteredLeads() {
    const search = document
      .getElementById("searchInput")
      .value.toLowerCase()
      .trim();

    const country = document.getElementById("countryFilter").value;
    const status = document.getElementById("statusFilter").value;

    return allLeads.filter(lead => {
      const searchable = [
        lead.businessName,
        lead.name,
        lead.email,
        lead.website,
        lead.country,
        lead.service
      ].join(" ").toLowerCase();

      const matchesSearch = !search ||
        searchable.includes(search);

      const matchesCountry = !country ||
        lead.country === country;

      const classification =
        lead.classification || "unreviewed";

      const matchesStatus = !status ||
        classification === status;

      return (
        matchesSearch &&
        matchesCountry &&
        matchesStatus
      );
    });
  }

  function renderLeads() {
    const tbody = document.getElementById("leadsTable");
    const leads = getFilteredLeads();

    if (!leads.length) {
      tbody.innerHTML = `
        <tr>
          <td colspan="8" class="empty-state">
            No leads found.
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = leads.map(lead => {
      const classification =
        lead.classification || "unreviewed";

      const allowedStatuses = [
        "hot",
        "warm",
        "cold",
        "unreviewed"
      ];

      const badge = allowedStatuses.includes(classification)
        ? classification
        : "unreviewed";

      return `
        <tr>
          <td>${escapeHTML(lead.businessName || lead.name || "Unknown")}</td>
          <td>${escapeHTML(lead.email || "—")}</td>
          <td>${escapeHTML(lead.country || "Unknown")}</td>
          <td>${escapeHTML(lead.service || "—")}</td>
          <td>${Number(lead.score) || 0}</td>
          <td>
            <span class="status ${badge}">
              ${escapeHTML(badge.toUpperCase())}
            </span>
          </td>
          <td>${formatDate(lead.createdAt)}</td>
          <td>
            <div class="action-buttons">
              <button data-action="view" data-id="${escapeHTML(lead.id)}">
                View
              </button>

              <button data-action="delete" data-id="${escapeHTML(lead.id)}">
                Delete
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join("");
  }

  async function deleteLead(id) {
    if (!confirm("Are you sure you want to delete this lead?")) {
      return;
    }

    try {
      await sendMessage({
        type: "DELETE_LEAD",
        id
      });

      await loadLeads();
      showMessage("Lead deleted.");
    } catch (error) {
      showMessage(error.message, true);
    }
  }

  function viewLead(id) {
    const lead = allLeads.find(item => item.id === id);

    if (!lead) return;

    const details = [
      `Business: ${lead.businessName || "Unknown"}`,
      `Name: ${lead.name || "Unknown"}`,
      `Email: ${lead.email || "Not available"}`,
      `Website: ${lead.website || "Not available"}`,
      `Country: ${lead.country || "Unknown"}`,
      `Service: ${lead.service || "Unknown"}`,
      `Platform: ${lead.platform || "Unknown"}`,
      `Score: ${lead.score ?? 0}`,
      `Description: ${lead.description || "Not available"}`,
      `Source: ${lead.sourceUrl || "Not available"}`
    ].join("\n\n");

    alert(details);
  }

  function exportCSV() {
    if (!allLeads.length) {
      showMessage("There are no leads to export.", true);
      return;
    }

    const columns = [
      "businessName",
      "name",
      "email",
      "website",
      "country",
      "service",
      "platform",
      "score",
      "classification",
      "createdAt"
    ];

    const escapeCSV = value => {
      let text = String(value ?? "");

      if (/^[=+\-@\t\r]/.test(text)) {
        text = "'" + text;
      }

      return `"${text.replace(/"/g, '""')}"`;
    };

    const rows = [
      columns.join(","),
      ...allLeads.map(lead =>
        columns.map(column => escapeCSV(lead[column])).join(",")
      )
    ];

    const blob = new Blob(
      ["\uFEFF" + rows.join("\r\n")],
      { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "SCLOM-Leads.csv";
    link.click();

    URL.revokeObjectURL(url);

    showMessage("CSV export prepared.");
  }

  function attachEvents() {
    document.getElementById("refreshBtn")
      .addEventListener("click", loadLeads);

    document.getElementById("searchInput")
      .addEventListener("input", renderLeads);

    document.getElementById("countryFilter")
      .addEventListener("change", renderLeads);

    document.getElementById("statusFilter")
      .addEventListener("change", renderLeads);

    document.getElementById("exportBtn")
      .addEventListener("click", exportCSV);

    document.getElementById("leadsTable")
      .addEventListener("click", event => {
        const button = event.target.closest("button[data-action]");

        if (!button) return;

        const id = button.dataset.id;
        const action = button.dataset.action;

        if (action === "view") {
          viewLead(id);
        }

        if (action === "delete") {
          deleteLead(id);
        }
      });
  }

  renderLayout();
  attachEvents();
  loadLeads();
});
