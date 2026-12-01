
(() => {
  "use strict";

  const $ = (selector) => document.querySelector(selector);

  const STORAGE = {
    leads: "leads",
    candidates: "sclom_review_candidates",
    drafts: "drafts",
    scans: "scanResults",
    outreach: "sclom_outreach_data",
    searchHistory: "searchHistory",
    campaignLog: "sclom_campaign_collection_log"
  };

  let leads = [];
  let candidates = [];
  let activeView = "leads";
  let activeWorkspace = "SCLOM";
  let allDrafts = [];
  let allFollowUps = [];
  let searchTerm = "";
  let statusFilter = "All";
  let priorityFilter = "All";
  let sortOrder = "score-desc";
  let draftsCount = 0;
  let searchHistory = [];
  let campaignLog = [];

  const escapeHTML = (value) =>
    String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);

  function getSafeHttpUrl(value) {
    if (typeof value !== "string" || !value.trim()) return null;
    try {
      const parsed = new URL(value.trim());
      return ["http:", "https:"].includes(parsed.protocol) ? parsed.href : null;
    } catch {
      return null;
    }
  }

  async function readStorage() {
    const data = await chrome.storage.local.get(Object.values(STORAGE));

    leads = Array.isArray(data[STORAGE.leads])
      ? data[STORAGE.leads].filter(lead => lead && typeof lead === "object" && !Array.isArray(lead))
      : [];
    candidates = Array.isArray(data[STORAGE.candidates])
      ? data[STORAGE.candidates].filter(candidate => candidate && typeof candidate === "object" && !Array.isArray(candidate))
      : [];
    searchHistory = Array.isArray(data[STORAGE.searchHistory])
      ? data[STORAGE.searchHistory].filter(item => item && typeof item === "object" && !Array.isArray(item)).slice(0, 200)
      : [];
    campaignLog = Array.isArray(data[STORAGE.campaignLog])
      ? data[STORAGE.campaignLog].filter(item => item && typeof item === "object" && !Array.isArray(item)).slice(0, 300)
      : [];
    const rawOutreach = data[STORAGE.outreach];
    const outreach = rawOutreach && typeof rawOutreach === "object" && !Array.isArray(rawOutreach)
      ? rawOutreach
      : {};
    const outreachDrafts = outreach.drafts;
    const savedDrafts = Array.isArray(outreachDrafts)
      ? outreachDrafts
      : (Array.isArray(data[STORAGE.drafts]) ? data[STORAGE.drafts] : []);
    allDrafts = savedDrafts.filter(draft => draft && typeof draft === "object" && !Array.isArray(draft));
    allFollowUps = Array.isArray(outreach.followUps) ? outreach.followUps.filter(item => item && typeof item === "object") : [];
    draftsCount = workspaceDrafts().length;

    return data;
  }

  function belongsToWorkspace(record) {
    if (!record || typeof record !== "object") return false;
    const type = record.businessType || (record.leadId ? leads.find(lead => lead.id === record.leadId)?.businessType : "") || "SCLOM";
    return type === activeWorkspace;
  }

  function workspaceLeads() { return leads.filter(belongsToWorkspace); }
  function workspaceCandidates() { return candidates.filter(belongsToWorkspace); }
  function workspaceDrafts() { return allDrafts.filter(belongsToWorkspace); }
  function workspaceFollowUps() { return allFollowUps.filter(item => leads.some(lead => lead.id === item.leadId && belongsToWorkspace(lead))); }
  function workspaceHistory() { return searchHistory.filter(item => (item.businessType || "SCLOM") === activeWorkspace); }

  async function saveStorage(key, value) {
    await chrome.storage.local.set({ [key]: value });
  }

  function showMessage(message) {
    const element = $("#dashboardMessage");
    if (element) element.textContent = message;
  }

  function createLayout() {
    document.body.innerHTML = `
      <div class="dashboard">
        <aside class="sidebar">
          <div class="logo">
            <h1>SCLOM</h1>
            <p>LeadHunter · Client Workspace</p>
          </div>

          <nav class="nav-menu" aria-label="Dashboard navigation">
            <button type="button" data-workspace="SCLOM" class="workspace-switch active">SCLOM Workspace</button>
            <button type="button" data-workspace="BAJWA" class="workspace-switch">Bajwa Industries</button>
            <hr>
            <button type="button" data-view="leads" class="active">Saved Leads</button>
            <button type="button" data-view="review">Review Prospects</button>
            <button type="button" data-view="drafts">Outreach Drafts</button>
            <button type="button" data-view="followups">Follow-ups</button>
            <button type="button" data-view="history">Search History</button>
            <button type="button" data-view="warmup">Account Safety</button>
            <button type="button" data-view="backup">Backup & Restore</button>
          </nav>
        </aside>

        <main class="main-content">
          <header class="topbar">
            <div>
              <h2 id="pageTitle">Lead Dashboard</h2>
              <p>Worldwide Client Discovery Management</p>
            </div>
            <div class="topbar-actions">
              <span class="workspace-label" id="workspaceLabel">SCLOM Workspace</span>
            </div>
          </header>


          <section class="panel campaign-control-panel">
            <div class="panel-header">
              <div><h3>Buyer Discovery Control Center</h3><p>Search → Collect → Automatically Save qualified buyers in both workspaces</p></div>
            </div>
            <div class="form-grid">
              <div class="form-group"><label for="campaignKeyword">Optional keyword</label><input id="campaignKeyword" type="text" placeholder="e.g. website redesign requirement"></div>
              <div class="form-group"><label for="campaignCountry">SCLOM target country</label><select id="campaignCountry"><option>Worldwide</option><option>United States</option><option>United Kingdom</option><option>Canada</option><option>Australia</option><option>Pakistan</option></select></div>
              <div class="form-group"><label for="campaignService">SCLOM service</label><select id="campaignService"><option value="">All SCLOM services</option><option>Online Media Management</option><option>Digital Marketing</option><option>Digital Direct Marketing</option><option>PDF Conversion</option><option>Document Formatting</option><option>Copy Paste Tasks</option><option>Web Development</option><option>Excel to PDF</option><option>Web Design</option><option>Data Entry</option><option>Microsoft Office</option><option>Account Management</option><option>Typing</option></select></div>
              <div class="form-group"><label for="manualBusinessType">Manual lead workspace</label><select id="manualBusinessType"><option value="SCLOM">SCLOM</option><option value="BAJWA">Bajwa Industries</option></select></div>
              <div class="form-group"><label for="manualBusiness">Business name</label><input id="manualBusiness" placeholder="Business name"></div>
              <div class="form-group"><label for="manualWebsite">Website</label><input id="manualWebsite" placeholder="https://example.com"></div>
              <div class="form-group"><label for="manualEmail">Business email</label><input id="manualEmail" type="email" placeholder="contact@example.com"></div>
            </div>
            <div class="form-actions">
              <button class="button" id="dashboardFullCycleBtn" type="button">Search → Collect → Save Buyers</button>
              <button class="button secondary" id="dashboardSaveLeadBtn" type="button">Save Manual Lead</button>
              <button class="button secondary" id="dashboardEnableDailyBtn" type="button">Enable Daily Search</button>
              <button class="button danger" id="dashboardDisableDailyBtn" type="button">Stop Daily Search</button>
            </div>
            <p id="campaignStatus" class="campaign-status" role="status">Ready. Choose your SCLOM target country and start buyer discovery.</p>
          </section>

          <section class="stats-grid" id="statsGrid"></section>

          <div id="dashboardMessage" role="status"></div>

          <section class="panel">
            <div class="filters">
              <input
                id="searchInput"
                type="search"
                placeholder="Search business, email or website"
              >

              <select id="statusFilter">
                <option value="All">All Statuses</option>
                <option value="Needs Review">Needs Review</option>
                <option value="Rejected - Low Quality">Rejected - Low Quality</option>
                <option value="New">New</option>
                <option value="Contacted">Contacted</option>
                <option value="Interested">Interested</option>
                <option value="Not Interested">Not Interested</option>
              </select>

              <select id="priorityFilter">
                <option value="All">All Priorities</option>
                <option value="High Priority">High Priority</option>
                <option value="Qualified">Qualified</option>
                <option value="Potential">Potential</option>
                <option value="Low Priority">Low Priority</option>
              </select>

              <select id="sortOrder">
                <option value="score-desc">Highest Score First</option>
                <option value="score-asc">Lowest Score First</option>
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
                <option value="name">Business Name A–Z</option>
              </select>

              <button id="exportBtn">Export CSV</button>
              <button id="exportExcelBtn">Export Excel</button>
            </div>

            <div id="contentArea"></div>
          </section>
        </main>
      </div>
    `;
  }

  function renderStats() {
    const scopedLeads = workspaceLeads();
    const scopedCandidates = workspaceCandidates();
    const pendingLeadCount = scopedLeads.filter(lead => lead && /needs review|needs recheck/i.test(String(lead.status || ""))).length;
    const approvedLeadCount = scopedLeads.filter(lead => lead && !/needs review|needs recheck|rejected/i.test(String(lead.status || ""))).length;
    const stats = [
      ["Saved Leads", scopedLeads.length],
      ["Pending Review", pendingLeadCount + scopedCandidates.filter(c => c && c.reviewStatus === "Pending").length],
      ["Approved Prospects", approvedLeadCount + scopedCandidates.filter(c => c && c.reviewStatus === "Approved").length],
      ["Outreach Drafts", draftsCount]
    ];

    $("#statsGrid").innerHTML = stats.map(([label, value]) => `
      <article class="stat-card">
        <h3>${escapeHTML(label)}</h3>
        <strong>${value}</strong>
      </article>
    `).join("");
  }

  function getFilteredLeads() {
    const filtered = workspaceLeads().filter(lead => {
      if (!lead || typeof lead !== "object") return false;
      const searchable = [
        lead.business, lead.email, lead.website, lead.country,
        lead.platform, lead.service, lead.notes, lead.sourceUrl
      ].join(" ").toLowerCase();

      const matchesSearch = searchable.includes(searchTerm.toLowerCase());
      const matchesStatus = statusFilter === "All" || lead.status === statusFilter;
      const priority = lead.priority || lead.classification || "Low Priority";
      const matchesPriority = priorityFilter === "All" || priority === priorityFilter;

      return matchesSearch && matchesStatus && matchesPriority;
    });

    return filtered.sort((a, b) => {
      if (sortOrder === "score-asc") return Number(a.score || 0) - Number(b.score || 0);
      if (sortOrder === "newest") return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
      if (sortOrder === "oldest") return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
      if (sortOrder === "name") return String(a.business || "").localeCompare(String(b.business || ""));
      return Number(b.score || 0) - Number(a.score || 0);
    });
  }

  function renderLeads() {
    const filtered = getFilteredLeads();

    if (!filtered.length) {
      $("#contentArea").innerHTML = `
        <div class="empty-state">
          <h3>No saved leads found</h3>
          <p>Try changing your search, status or priority filters.</p>
        </div>
      `;
      return;
    }

    $("#contentArea").innerHTML = `
      <div class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Business</th>
              <th>Email</th>
              <th>Country</th>
              <th>Service</th>
              <th>Score</th>
              <th>Priority</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.map(lead => `
              <tr>
                <td>
                  <strong>${escapeHTML(lead.business || "Unnamed")}</strong>
                  <br>
                  <small>${escapeHTML(lead.website || "")}</small>
                </td>
                <td>${escapeHTML(lead.email || "—")}</td>
                <td>${escapeHTML(lead.country || "—")}</td>
                <td>${escapeHTML(lead.service || "—")}</td>
                <td>${Number(lead.score || 0)}/100</td>
                <td>${escapeHTML(lead.priority || lead.classification || "—")}</td>
                <td>
                  <select data-status-id="${escapeHTML(lead.id)}">
                    ${["New", "Contacted", "Interested", "Not Interested"]
                      .map(status => `
                        <option value="${status}" ${lead.status === status ? "selected" : ""}>
                          ${status}
                        </option>
                      `).join("")}
                  </select>
                </td>
                <td>
                  <div class="action-buttons">
                    <button data-open-id="${escapeHTML(lead.id)}">Open</button>
                    <button data-followup-id="${escapeHTML(lead.id)}">Follow-up</button>
                    <button data-delete-id="${escapeHTML(lead.id)}">Delete</button>
                  </div>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderReview() {
    const pending = workspaceCandidates().filter(candidate => candidate && typeof candidate === "object" && candidate.reviewStatus === "Pending");
    const campaignPending = workspaceLeads().filter(lead => lead && /needs review|needs recheck/i.test(String(lead.status || "")));
    if (!pending.length && !campaignPending.length) {
      $("#contentArea").innerHTML = `<div class="empty-state"><h3>No pending prospects</h3><p>New campaign prospects will appear here after public buyer-intent checks.</p></div>`;
      return;
    }
    const candidateCards = pending.map(candidate => `
      <article class="panel">
        <h3>${escapeHTML(candidate.business || candidate.name || "Unknown prospect")}</h3>
        <p>${escapeHTML(candidate.text || candidate.description || "")}</p>
        <p>Platform: ${escapeHTML(candidate.platform || "Unknown")} | Score: ${Number(candidate.score || 0)}/100 | ${escapeHTML(candidate.priority || candidate.classification || "Unclassified")}</p>
        <p>${escapeHTML(candidate.sourceUrl || "")}</p>
        <div class="action-buttons">
          <button data-approve-id="${escapeHTML(candidate.id)}">Approve & Save</button>
          <button data-draft-id="${escapeHTML(candidate.id)}">Generate Message Draft</button>
          ${candidate.email ? `<button data-email-draft-id="${escapeHTML(candidate.id)}">Generate Email Draft</button>` : ""}
          <button data-reject-id="${escapeHTML(candidate.id)}">Reject</button>
        </div>
      </article>
    `).join("");
    const campaignCards = campaignPending.map(lead => `
      <article class="panel">
        <h3>${escapeHTML(lead.business || "Unnamed prospect")}</h3>
        <p><strong>Service:</strong> ${escapeHTML(lead.service || "Unknown")} | <strong>Country:</strong> ${escapeHTML(lead.country || "Unknown")} | <strong>Channel:</strong> ${escapeHTML(lead.platform || "Unknown")}</p>
        <p>${escapeHTML(lead.notes || "No requirement details captured.")}</p>
        <p><strong>Email:</strong> ${escapeHTML(lead.email || "Not found")}</p>
        <p><strong>Source:</strong> ${escapeHTML(lead.sourceUrl || "Not available")}</p>
        <div class="action-buttons">
          <button data-review-approve-id="${escapeHTML(lead.id)}">Approve Prospect</button>
          <button data-review-reject-id="${escapeHTML(lead.id)}">Reject Prospect</button>
          ${lead.sourceUrl ? `<button data-open-id="${escapeHTML(lead.id)}">Open Source</button>` : ""}
        </div>
      </article>
    `).join("");
    $("#contentArea").innerHTML = candidateCards + campaignCards;
  }

  async function renderDrafts() {
    const drafts = workspaceDrafts();

    if (!drafts.length) {
      $("#contentArea").innerHTML = `
        <div class="empty-state">
          <h3>No outreach drafts</h3>
          <p>Generated messages will appear here for manual review.</p>
        </div>
      `;
      return;
    }

    $("#contentArea").innerHTML = drafts.map(draft => `
      <article class="panel">
        <h3>${escapeHTML(draft.subject || draft.businessName || "Message Draft")}</h3>
        <p><strong>Channel:</strong> ${escapeHTML(draft.channel || "message")}
          | <strong>Status:</strong> ${escapeHTML(draft.status || "pending_approval")}</p>
        <p><strong>Contact:</strong> ${escapeHTML(draft.recipient || draft.contact || "—")}</p>
        <div class="message-preview">${escapeHTML(draft.message || draft.body || "")}</div>
        <div class="action-buttons" style="margin-top:12px">
          ${draft.status === "pending_approval" ? `
            <button data-approve-draft-id="${escapeHTML(draft.id)}">Approve Draft</button>
            <button data-reject-draft-id="${escapeHTML(draft.id)}">Reject Draft</button>
          ` : ""}
          ${draft.status === "approved" ? `
            <button data-mark-sent-id="${escapeHTML(draft.id)}">Mark as Manually Sent</button>
          ` : ""}
          <button data-delete-draft-id="${escapeHTML(draft.id)}">Delete</button>
          ${draft.channel === "email" && draft.recipient ? `<button data-unsubscribe-draft-id="${escapeHTML(draft.id)}">Opt out email</button>` : ""}
        </div>
      </article>
    `).join("");
  }

  async function renderFollowUps() {
    const followUps = workspaceFollowUps();

    if (!followUps.length) {
      $("#contentArea").innerHTML = `
        <div class="empty-state">
          <h3>No follow-ups scheduled</h3>
          <p>Schedule a reminder from any saved lead.</p>
        </div>
      `;
      return;
    }

    $("#contentArea").innerHTML = followUps.map(item => {
      const lead = leads.find(entry => entry.id === item.leadId);
      return `
        <article class="panel">
          <h3>${escapeHTML(lead?.business || "Saved lead")}</h3>
          <p><strong>Due:</strong> ${escapeHTML(new Date(item.date).toLocaleString())}</p>
          <p>${escapeHTML(item.note || "Follow up with this prospect.")}</p>
          <p><strong>Status:</strong> ${escapeHTML(item.status)}</p>
          ${["scheduled", "due"].includes(item.status) ? `
            <button data-complete-followup-id="${escapeHTML(item.id)}">Mark Complete</button>
          ` : ""}
        </article>
      `;
    }).join("");
  }

  function renderSearchHistory() {
    const area = $("#contentArea");
    const scopedHistory = workspaceHistory();
    const scopedLog = campaignLog.filter(item => item && (item.businessType || "SCLOM") === activeWorkspace);
    const rows = scopedHistory.map(item => '<tr><td>' + escapeHTML(item.createdAt ? new Date(item.createdAt).toLocaleString() : "—") + '</td><td>' + escapeHTML(item.keyword || "—") + '</td><td>' + escapeHTML(item.country || "—") + '</td><td>' + escapeHTML(item.service || "All services") + '</td><td>' + escapeHTML(item.platform || "—") + '</td></tr>').join("");
    const activityRows = scopedLog.map(item => '<tr><td>' + escapeHTML(item.at ? new Date(item.at).toLocaleString() : "—") + '</td><td>' + escapeHTML(item.platform || "—") + '</td><td>' + escapeHTML(item.service || "—") + '</td><td>' + Number(item.found || 0) + '</td><td>' + Number(item.qualified || 0) + '</td><td>' + Number(item.saved || 0) + '</td><td>' + escapeHTML(item.status || "—") + '</td></tr>').join("");
    area.innerHTML = '<section class="panel"><h3>Automatic Collection Activity</h3><p>Shows how many buyer-intent prospects were found, qualified and saved by each search tab.</p><div class="table-wrapper"><table><thead><tr><th>Date</th><th>Channel</th><th>Service</th><th>Found</th><th>Qualified</th><th>Saved</th><th>Result</th></tr></thead><tbody>' + (activityRows || '<tr><td colspan="7">No collection activity yet. Run a buyer search first.</td></tr>') + '</tbody></table></div></section><section class="panel"><div class="action-buttons"><button type="button" id="exportSearchHistoryBtn">Export History CSV</button><button type="button" id="clearSearchHistoryBtn">Clear Search History</button></div><h3>Buyer Search History</h3><div class="table-wrapper"><table><thead><tr><th>Date</th><th>Keyword</th><th>Country</th><th>Service</th><th>Channels</th></tr></thead><tbody>' + (rows || '<tr><td colspan="5">No search history yet.</td></tr>') + '</tbody></table></div></section>';
  }

  async function renderWarmup() {
    const stored = await chrome.storage.local.get("sclom_account_safety");
    const rawChecklist = stored.sclom_account_safety;
    const checklist = rawChecklist && typeof rawChecklist === "object" && !Array.isArray(rawChecklist)
      ? rawChecklist
      : {};
    const items = [
      ["security", "Review account security and login alerts"],
      ["profile", "Check profile information is accurate"],
      ["messages", "Review messages and respond personally"],
      ["optouts", "Respect opt-outs and platform limits"],
      ["manual", "Keep outreach manual and personalized"]
    ];

    $("#contentArea").innerHTML = `
      <div class="panel">
        <h2>Manual Account Safety Checklist</h2>
        <p>Progress is saved on this device. Tick an item when you have completed it.</p>
        <div class="safety-checklist">
          ${items.map(([key, label]) => `
            <label class="safety-item">
              <input type="checkbox" data-safety-key="${key}" ${checklist[key] ? "checked" : ""}>
              <span>${label}</span>
            </label>
          `).join("")}
        </div>
        <p><strong>${items.filter(([key]) => checklist[key]).length} of ${items.length}</strong> items completed.</p>
        <button type="button" id="resetSafetyChecklist">Reset checklist</button>
        <p>No automated likes, follows, comments, bulk messages or fake engagement.</p>
      </div>
    `;
  }

  async function render() {
    await readStorage();
    renderStats();

    const titles = {
      leads: "Saved Leads",
      review: "Review Prospects",
      drafts: "Outreach Drafts",
      followups: "Follow-ups",
      history: "Buyer Search History",
      warmup: "Account Safety",
      backup: "Backup & Restore"
    };

    $("#pageTitle").textContent = (activeWorkspace === "BAJWA" ? "Bajwa Industries · " : "SCLOM · ") + (titles[activeView] || "Lead Dashboard");
    $("#workspaceLabel").textContent = activeWorkspace === "BAJWA" ? "Bajwa Industries Workspace · Pakistan Only" : "SCLOM Workspace";
    document.querySelectorAll(".nav-menu [data-workspace]").forEach(button => button.classList.toggle("active", button.dataset.workspace === activeWorkspace));

    document.querySelectorAll(".nav-menu [data-view]").forEach(button => {
      const isActive = button.dataset.view === activeView;
      button.classList.toggle("active", isActive);
      if (isActive) {
        button.setAttribute("aria-current", "page");
      } else {
        button.removeAttribute("aria-current");
      }
    });

    if (activeView === "leads") renderLeads();
    if (activeView === "review") renderReview();
    if (activeView === "drafts") await renderDrafts();
    if (activeView === "followups") await renderFollowUps();
    if (activeView === "history") renderSearchHistory();
    if (activeView === "warmup") await renderWarmup();
    if (activeView === "backup") renderBackup();

    $("#searchInput").style.display =
      activeView === "leads" ? "" : "none";

    $("#statusFilter").style.display =
      activeView === "leads" ? "" : "none";
    $("#priorityFilter").style.display =
      activeView === "leads" ? "" : "none";
    $("#sortOrder").style.display =
      activeView === "leads" ? "" : "none";

    $("#exportBtn").style.display =
      activeView === "leads" ? "" : "none";
    $("#exportExcelBtn").style.display =
      activeView === "leads" ? "" : "none";
  }

  async function updateLeadStatus(id, status) {
    const lead = leads.find(item => item.id === id);
    if (!lead) return;

    lead.status = status;
    lead.updatedAt = new Date().toISOString();

    await saveStorage(STORAGE.leads, leads);
    showMessage("Lead status updated.");
    await render();
  }

  async function deleteLead(id) {
    if (!confirm("Delete this saved lead?")) return;

    leads = leads.filter(lead => lead.id !== id);

    await saveStorage(STORAGE.leads, leads);
    showMessage("Lead deleted.");
    await render();
  }

  async function approveCandidate(id) {
    const candidate = candidates.find(item => item.id === id);
    if (!candidate) return;

    const lead = {
      id: crypto.randomUUID(),
      business: candidate.business || candidate.name || "",
      businessType: candidate.businessType || activeWorkspace,
      website: candidate.website || "",
      email: candidate.email || "",
      country: candidate.country || "",
      platform: candidate.platform || "",
      service: candidate.service || candidate.services?.[0] || "",
      businessType: candidate.businessType || activeWorkspace,
      services: candidate.services || [],
      score: Math.max(0, Math.min(100, Number(candidate.score) || 0)),
      priority: candidate.classification || candidate.priority || "Low Priority",
      sourceUrl: candidate.sourceUrl || "",
      notes: candidate.text || candidate.description || "",
      status: "New",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    if (!lead.business && !lead.email && !lead.website) {
      showMessage("Add a business name, email or business website before approving this prospect. A social post URL alone is not enough.");
      return;
    }

    const duplicate = leads.some(existing => {
      const sameEmail = lead.email &&
        existing.email?.toLowerCase() === lead.email.toLowerCase();
      const sameWebsite = lead.website &&
        existing.website?.replace(/\/$/, "") === lead.website.replace(/\/$/, "");
      const sameSourcePost = lead.sourceUrl &&
        existing.sourceUrl === lead.sourceUrl &&
        String(existing.notes || "").slice(0, 180).toLowerCase() ===
          String(lead.notes || "").slice(0, 180).toLowerCase();
      return sameEmail || sameWebsite || sameSourcePost;
    });

    if (duplicate) {
      showMessage("This lead already exists.");
      return;
    }

    if (!confirm("Approve this prospect and save it as a lead?")) return;

    leads.push(lead);
    candidate.reviewStatus = "Approved";
    candidate.approvedAt = new Date().toISOString();

    await chrome.storage.local.set({
      leads,
      [STORAGE.candidates]: candidates
    });

    showMessage("Prospect approved and saved.");
    await render();
  }

  async function generateCandidateDraft(id) {
    const candidate = candidates.find(item => item.id === id);
    if (!candidate) return;

    if (!globalThis.SCLOM_AI_MESSAGE?.generateMessage ||
        !globalThis.SCLOM_OUTREACH?.createDraft) {
      showMessage("Message and outreach engines are not available.");
      return;
    }

    const generated = globalThis.SCLOM_AI_MESSAGE.generateMessage({
      business: candidate.business || candidate.name || "",
      service: candidate.service || candidate.services?.[0] || "",
      requirement: candidate.text || candidate.description || "",
      platform: candidate.platform || ""
    });

    const draft = await globalThis.SCLOM_OUTREACH.createDraft({
      channel: "message",
      businessType: candidate.businessType || activeWorkspace,
      contact: candidate.sourceUrl || candidate.business || candidate.name || candidate.id,
      businessName: candidate.business || candidate.name || "Prospect",
      leadId: candidate.id,
      subject: "",
      message: generated.message
    });

    showMessage("Message draft created. Review and approve it before contacting the prospect.");
    activeView = "drafts";
    await render();
  }

  async function scheduleFollowUp(leadId) {
    const dateInput = prompt("Follow-up date and time (YYYY-MM-DDTHH:MM):");
    if (!dateInput) return;

    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(dateInput)) {
      showMessage("Use the date format YYYY-MM-DDTHH:MM.");
      return;
    }

    const scheduledDate = new Date(dateInput);
    if (!Number.isFinite(scheduledDate.getTime()) || scheduledDate.getTime() <= Date.now()) {
      showMessage("Choose a valid future date and time.");
      return;
    }

    const note = (prompt("Reminder note (optional):") || "").trim().slice(0, 500);
    await globalThis.SCLOM_OUTREACH.addFollowUp({
      leadId,
      date: scheduledDate.toISOString(),
      note
    });
    showMessage("Follow-up reminder scheduled.");
    activeView = "followups";
    await render();
  }

  async function handleDraftAction(action, id) {
    if (action === "approve") {
      await globalThis.SCLOM_OUTREACH.approveDraft(id);
      showMessage("Draft approved. It has not been sent.");
    } else if (action === "reject") {
      await globalThis.SCLOM_OUTREACH.rejectDraft(id, "Rejected from dashboard");
      showMessage("Draft rejected.");
    } else if (action === "sent") {
      await globalThis.SCLOM_OUTREACH.markSent(id, { provider: "manual" });
      showMessage("Marked as manually sent. No email was sent by the extension.");
    } else if (action === "delete") {
      await globalThis.SCLOM_OUTREACH.deleteDraft(id);
      showMessage("Draft deleted.");
    } else if (action === "unsubscribe") {
      const draft = (await globalThis.SCLOM_OUTREACH.getDrafts()).find(item => item.id === id);
      if (!draft?.recipient) throw new Error("Email recipient was not found.");
      await globalThis.SCLOM_OUTREACH.unsubscribeEmail(draft.recipient);
      showMessage("Email added to the opt-out list; its pending drafts were removed.");
    }
    await render();
  }


  async function generateCandidateEmailDraft(id) {
    const candidate = candidates.find(item => item.id === id);
    if (!candidate) return;
    if (!candidate.email) {
      showMessage("No email address is available for this prospect.");
      return;
    }
    if (!globalThis.SCLOM_AI_MESSAGE?.generateEmail ||
        !globalThis.SCLOM_OUTREACH?.createDraft) {
      showMessage("Email and outreach engines are not available.");
      return;
    }

    const generated = globalThis.SCLOM_AI_MESSAGE.generateEmail({
      business: candidate.business || candidate.name || "there",
      service: candidate.service || candidate.services?.[0] || "",
      requirement: candidate.text || candidate.description || ""
    });

    await globalThis.SCLOM_OUTREACH.createDraft({
      channel: "email",
      businessType: candidate.businessType || activeWorkspace,
      recipient: candidate.email,
      contact: candidate.sourceUrl || candidate.business || candidate.name || "",
      businessName: candidate.business || candidate.name || "Prospect",
      leadId: candidate.id,
      subject: generated.subject,
      message: generated.body
    });

    showMessage("Email draft created with opt-out protection. Review and approve it before sending manually.");
    activeView = "drafts";
    await render();
  }

  async function rejectCandidate(id) {
    const candidate = candidates.find(item => item.id === id);
    if (!candidate) return;

    candidate.reviewStatus = "Rejected";
    candidate.rejectedAt = new Date().toISOString();

    await saveStorage(STORAGE.candidates, candidates);

    showMessage("Prospect rejected.");
    await render();
  }

  function renderBackup() {
    $("#contentArea").innerHTML = `
      <section class="panel backup-panel">
        <h2>Backup your LeadHunter data</h2>
        <p>Download a JSON backup of your saved leads, review queue, buyer search history, outreach drafts, follow-ups and account-safety settings.</p>
        <div class="action-buttons">
          <button type="button" id="exportBackupBtn">Download Backup</button>
        </div>
      </section>
      <section class="panel backup-panel">
        <h2>Restore from backup</h2>
        <p>Choose a SCLOM LeadHunter backup JSON file. Existing matching records may be overwritten by restored values.</p>
        <input type="file" id="restoreBackupFile" accept=".json,application/json">
        <div class="action-buttons">
          <button type="button" id="restoreBackupBtn">Restore Backup</button>
        </div>
        <p class="backup-warning">Only restore a backup file that you created or trust. Restoring replaces the saved values for keys included in that backup.</p>
      </section>
    `;
  }

  const BACKUP_FORMAT = "SCLOM_LEADHUNTER_BACKUP";
  const BACKUP_KEYS = [
    "leads",
    "settings",
    "sclom_review_candidates",
    "drafts",
    "scanResults",
    "sclom_outreach_data",
    "sclom_account_safety",
    "unsubscribedEmails",
    "outreachQueue",
    "emailLogs",
    "searchHistory",
    "sclom_campaign_collection_log"
  ];

  async function exportBackup() {
    const data = await chrome.storage.local.get(BACKUP_KEYS);
    const backup = {
      format: BACKUP_FORMAT,
      version: 1,
      exportedAt: new Date().toISOString(),
      data
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "sclom-leadhunter-backup-" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showMessage("Backup downloaded successfully.");
  }

  async function restoreBackup() {
    const input = $("#restoreBackupFile");
    const file = input?.files?.[0];
    if (!file) {
      showMessage("Choose a backup JSON file first.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showMessage("Backup file is too large. Maximum size is 5 MB.");
      return;
    }

    let backup;
    try {
      backup = JSON.parse(await file.text());
    } catch {
      showMessage("This file is not valid JSON.");
      return;
    }

    if (!backup || backup.format !== BACKUP_FORMAT || backup.version !== 1 ||
        !backup.data || typeof backup.data !== "object" || Array.isArray(backup.data)) {
      showMessage("This is not a supported SCLOM LeadHunter backup.");
      return;
    }

    const restored = {};
    for (const key of BACKUP_KEYS) {
      if (Object.prototype.hasOwnProperty.call(backup.data, key)) {
        restored[key] = backup.data[key];
      }
    }
    if (!Object.keys(restored).length) {
      showMessage("The backup contains no recognized LeadHunter data.");
      return;
    }
    const expectedTypes = {
      leads: "array",
      settings: "object",
      sclom_review_candidates: "array",
      drafts: "array",
      scanResults: "array",
      sclom_outreach_data: "object",
      sclom_account_safety: "object",
      unsubscribedEmails: "array",
      outreachQueue: "array",
      emailLogs: "array",
      searchHistory: "array",
      sclom_campaign_collection_log: "array"
    };
    for (const [key, value] of Object.entries(restored)) {
      const expected = expectedTypes[key];
      const valid = expected === "array"
        ? Array.isArray(value)
        : value !== null && typeof value === "object" && !Array.isArray(value);
      if (!valid) {
        showMessage("Backup validation failed: invalid data format for " + key + ".");
        return;
      }
    }

    const recordArrayKeys = [
      "leads", "sclom_review_candidates", "drafts",
      "scanResults", "outreachQueue", "emailLogs", "searchHistory", "sclom_campaign_collection_log", "sclom_campaign_collection_log"
    ];
    for (const key of Object.keys(restored)) {
      if (Array.isArray(restored[key])) {
        if (restored[key].length > 10000) {
          showMessage("Backup validation failed: too many records in " + key + ".");
          return;
        }
        if (recordArrayKeys.includes(key)) {
          restored[key] = restored[key].filter(item =>
            item && typeof item === "object" && !Array.isArray(item)
          );
        } else if (key === "unsubscribedEmails") {
          restored[key] = restored[key]
            .filter(item => typeof item === "string")
            .map(item => item.trim().toLowerCase())
            .filter(Boolean);
        }
      }
    }

    if (!confirm("Restore " + Object.keys(restored).length + " data sections? Existing values for these sections will be replaced.")) {
      return;
    }

    await chrome.storage.local.set(restored);
    showMessage("Backup restored. Reloading dashboard data…");
    await render();
  }

  function exportExcel() {
    const exportLeads = getFilteredLeads();
    const columns = [
      ["Business", "business"], ["Website", "website"], ["Email", "email"],
      ["Country", "country"], ["Platform", "platform"], ["Service", "service"],
      ["Score", "score"], ["Priority", "priority"], ["Status", "status"],
      ["Source URL", "sourceUrl"], ["Notes", "notes"]
    ];
    const escapeCell = value => {
      let safe = String(value ?? "");
      if (/^[\s]*[=+\-@\t\r]/.test(safe)) safe = "'" + safe;
      return safe.replace(/[&<>"']/g, char => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
      })[char]);
    };
    const header = columns.map(([label]) => "<th>" + escapeCell(label) + "</th>").join("");
    const body = exportLeads.map(lead => "<tr>" + columns.map(([, key]) => {
      const value = key === "priority" ? (lead.priority || lead.classification || "") : lead[key];
      return "<td>" + escapeCell(value) + "</td>";
    }).join("") + "</tr>").join("");
    const html = '<html><head><meta charset="UTF-8"></head><body><table><thead><tr>' +
      header + '</tr></thead><tbody>' + body + '</tbody></table></body></html>';
    const blob = new Blob(["\uFEFF", html], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "sclom-leads-filtered.xls";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showMessage("Exported " + exportLeads.length + " filtered leads to Excel-compatible .xls.");
  }

  function exportCSV() {
    const exportLeads = getFilteredLeads();
    const rows = [
      ["Business", "Website", "Email", "Country", "Platform", "Service", "Score", "Priority", "Status", "Source URL", "Notes"],
      ...exportLeads.map(lead => [
        lead.business, lead.website, lead.email, lead.country, lead.platform,
        lead.service, Number(lead.score || 0), lead.priority || lead.classification,
        lead.status, lead.sourceUrl, lead.notes
      ])
    ];

    const safeCell = value => {
      let text = String(value ?? "");
      if (/^[\s]*[=+\-@\t\r]/.test(text)) text = "'" + text;
      return "\"" + text.replace(/"/g, '""') + "\"";
    };

    const csv = rows.map(row => row.map(safeCell).join(",")).join("\r\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "sclom-leads-filtered.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showMessage("Exported " + exportLeads.length + " filtered leads to CSV.");
  }
  document.addEventListener("click", async event => {
    const target = event.target instanceof Element
      ? (event.target.closest("button") || event.target)
      : null;
    if (!target) return;

    if (target.id === "exportBackupBtn") {
      try { await exportBackup(); }
      catch (error) { showMessage(error.message || "Could not create backup."); }
    }
    if (target.id === "restoreBackupBtn") {
      try { await restoreBackup(); }
      catch (error) { showMessage(error.message || "Could not restore backup."); }
    }

    if (target.id === "exportSearchHistoryBtn") {
      const columns = ["Date", "Keyword", "Country", "Service", "Channels"];
      const quote = value => '"' + String(value ?? "").replace(/"/g, '""') + '"';
      const lines = [columns, ...workspaceHistory().map(item => [item.createdAt || "", item.keyword || "", item.country || "", item.service || "", item.platform || ""])].map(row => row.map(quote).join(","));
      const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "sclom-buyer-search-history.csv";
      link.click();
      URL.revokeObjectURL(url);
      showMessage("Buyer search history exported.");
    }

    if (target.id === "clearSearchHistoryBtn") {
      if (!confirm("Clear all saved buyer search history?")) return;
      searchHistory = [];
      await saveStorage(STORAGE.searchHistory, searchHistory);
      showMessage("Search history cleared.");
      renderSearchHistory();
    }

    if (target.id === "resetSafetyChecklist") {
      await chrome.storage.local.set({ sclom_account_safety: {} });
      showMessage("Safety checklist reset.");
      await renderWarmup();
    }

    if (target.dataset.workspace) {
      activeWorkspace = target.dataset.workspace === "BAJWA" ? "BAJWA" : "SCLOM";
      activeView = "leads";
      searchTerm = "";
      $("#searchInput").value = "";
      await render();
    }

    if (target.dataset.view) {
      activeView = target.dataset.view;
      await render();
    }

    if (target.dataset.deleteId) {
      await deleteLead(target.dataset.deleteId);
    }

    if (target.dataset.approveId) {
      await approveCandidate(target.dataset.approveId);
    }

    if (target.dataset.rejectId) {
      await rejectCandidate(target.dataset.rejectId);
    }
    if (target.dataset.reviewApproveId) {
      await updateLeadStatus(target.dataset.reviewApproveId, "New");
    }
    if (target.dataset.reviewRejectId) {
      await updateLeadStatus(target.dataset.reviewRejectId, "Rejected - Low Quality");
    }

    if (target.dataset.draftId) {
      try {
        await generateCandidateDraft(target.dataset.draftId);
      } catch (error) {
        showMessage(error.message || "Could not create message draft.");
      }
    }

    if (target.dataset.emailDraftId) {
      try {
        await generateCandidateEmailDraft(target.dataset.emailDraftId);
      } catch (error) {
        showMessage(error.message || "Could not create email draft.");
      }
    }

    if (target.dataset.followupId) {
      try { await scheduleFollowUp(target.dataset.followupId); }
      catch (error) { showMessage(error.message || "Could not schedule follow-up."); }
    }

    if (target.dataset.approveDraftId) {
      try { await handleDraftAction("approve", target.dataset.approveDraftId); }
      catch (error) { showMessage(error.message || "Could not approve draft."); }
    }
    if (target.dataset.rejectDraftId) {
      try { await handleDraftAction("reject", target.dataset.rejectDraftId); }
      catch (error) { showMessage(error.message || "Could not reject draft."); }
    }
    if (target.dataset.markSentId) {
      try { await handleDraftAction("sent", target.dataset.markSentId); }
      catch (error) { showMessage(error.message || "Could not update draft."); }
    }
    if (target.dataset.deleteDraftId) {
      try { await handleDraftAction("delete", target.dataset.deleteDraftId); }
      catch (error) { showMessage(error.message || "Could not delete draft."); }
    }
    if (target.dataset.unsubscribeDraftId) {
      try { await handleDraftAction("unsubscribe", target.dataset.unsubscribeDraftId); }
      catch (error) { showMessage(error.message || "Could not process opt-out."); }
    }
    if (target.dataset.completeFollowupId) {
      try {
        await globalThis.SCLOM_OUTREACH.completeFollowUp(target.dataset.completeFollowupId);
        showMessage("Follow-up marked complete.");
        await render();
      } catch (error) {
        showMessage(error.message || "Could not complete follow-up.");
      }
    }

    if (target.dataset.openId) {
      const lead = leads.find(item => item.id === target.dataset.openId);
      const safeUrl = getSafeHttpUrl(lead?.website) || getSafeHttpUrl(lead?.sourceUrl);

      if (safeUrl) {
        chrome.tabs.create({ url: safeUrl });
      } else {
        showMessage("No safe HTTP or HTTPS website/source link is available.");
      }
    }
  });

  document.addEventListener("change", async event => {
    if (event.target.dataset.safetyKey) {
      const stored = await chrome.storage.local.get("sclom_account_safety");
      const rawChecklist = stored.sclom_account_safety;
      const checklist = rawChecklist && typeof rawChecklist === "object" && !Array.isArray(rawChecklist)
        ? rawChecklist
        : {};
      checklist[event.target.dataset.safetyKey] = event.target.checked;
      checklist.updatedAt = new Date().toISOString();
      await chrome.storage.local.set({ sclom_account_safety: checklist });
      const completed = Object.keys(checklist).filter(key => checklist[key] === true).length;
      showMessage("Safety checklist saved (" + completed + "/5 completed).");
      await renderWarmup();
    }

    if (event.target.id === "statusFilter") {
      statusFilter = event.target.value;
      renderLeads();
    }
    if (event.target.id === "priorityFilter") {
      priorityFilter = event.target.value;
      renderLeads();
    }
    if (event.target.id === "sortOrder") {
      sortOrder = event.target.value;
      renderLeads();
    }

    if (event.target.dataset.statusId) {
      await updateLeadStatus(
        event.target.dataset.statusId,
        event.target.value
      );
    }
  });

  document.addEventListener("input", event => {
    if (event.target.id === "searchInput") {
      searchTerm = event.target.value;
      renderLeads();
    }
  });

  document.addEventListener("click", event => {
    const target = event.target instanceof Element
      ? (event.target.closest("button") || event.target)
      : null;
    if (!target) return;
    if (target.id === "exportBtn") exportCSV();
    if (target.id === "exportExcelBtn") exportExcel();
  });


  async function runDashboardFullCycle() {
    const button = $("#dashboardFullCycleBtn");
    const node = $("#campaignStatus");
    if (button) button.disabled = true;
    if (node) node.textContent = "Step 1/3: Starting SCLOM and Bajwa buyer searches...";
    try {
      const country = $("#campaignCountry")?.value || "Worldwide";
      const keyword = $("#campaignKeyword")?.value.trim() || "";
      const service = $("#campaignService")?.value || "";
      const stored = await chrome.storage.local.get(["settings","searchHistory"]);
      const settings = stored.settings && typeof stored.settings === "object" ? stored.settings : {};
      await chrome.storage.local.set({settings:{...settings,country,targetCountry:country,industry:keyword,service}});
      const result = await chrome.runtime.sendMessage({type:"SCLOM_CAMPAIGN_RUN_NOW",country});
      if (!result?.opened?.length) throw new Error(result?.error || "No search tabs could be opened.");
      const history = Array.isArray(stored.searchHistory) ? stored.searchHistory : [];
      history.unshift({id:crypto.randomUUID(),businessType:"SCLOM + BAJWA",country,service:service || "All SCLOM services + Bajwa fabrics",keyword,platform:"All 6 public search channels",createdAt:new Date().toISOString()});
      await chrome.storage.local.set({searchHistory:history.slice(0,200)});
      if (node) node.textContent = "Step 2/3: " + result.opened.length + " search tabs opened. Collecting public results...";
      const collection = await chrome.runtime.sendMessage({type:"SCLOM_CAMPAIGN_COLLECT_PENDING"});
      if (!collection?.success) throw new Error(collection?.error || "Collection could not start.");
      if (node) node.textContent = "Step 3/3: " + collection.queued + " completed pages queued. Remaining pages are collected when they finish loading. Qualified, non-duplicate leads save automatically. Check Search History for final counts.";
      await readStorage();
      renderStats();
    } catch (error) {
      if (node) node.textContent = error?.message || "Buyer discovery failed.";
    } finally {
      if (button) button.disabled = false;
    }
  }

  async function dashboardDailyAction(type) {
    const node = $("#campaignStatus");
    try {
      const result = await chrome.runtime.sendMessage({type});
      if (!result?.success) throw new Error(result?.error || "Could not update daily search.");
      if (node) node.textContent = type === "SCLOM_CAMPAIGN_ENABLE_DAILY"
        ? "Daily buyer search enabled. Next run: " + new Date(result.nextRun).toLocaleString() + ". Chrome must be running."
        : "Daily buyer search stopped.";
    } catch (error) {
      if (node) node.textContent = error?.message || "Could not update daily search.";
    }
  }

  async function saveDashboardManualLead() {
    const node = $("#campaignStatus");
    try {
      const business = $("#manualBusiness")?.value.trim() || "";
      const website = $("#manualWebsite")?.value.trim() || "";
      const email = ($("#manualEmail")?.value.trim() || "").toLowerCase();
      const businessType = $("#manualBusinessType")?.value === "BAJWA" ? "BAJWA" : "SCLOM";
      if (!business && !website && !email) throw new Error("Enter a business name, website or email.");
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid business email.");
      if (website) {
        const url = new URL(website);
        if (!["http:","https:"].includes(url.protocol)) throw new Error("Website must start with http:// or https://.");
      }
      const result = await chrome.runtime.sendMessage({type:"SAVE_LEADS",lead:{business,website,email,country:businessType === "BAJWA" ? "Pakistan" : ($("#campaignCountry")?.value || "Worldwide"),service:businessType === "BAJWA" ? "Fabric & Garments" : ($("#campaignService")?.value || ""),businessType,platform:"Manual",status:"New"}});
      if (!result?.success || result.savedCount !== 1) throw new Error("Lead already exists or could not be saved.");
      $("#manualBusiness").value = ""; $("#manualWebsite").value = ""; $("#manualEmail").value = "";
      await readStorage(); renderStats();
      if (node) node.textContent = "Manual lead saved to " + (businessType === "BAJWA" ? "Bajwa Industries" : "SCLOM") + " workspace.";
    } catch (error) {
      if (node) node.textContent = error?.message || "Could not save manual lead.";
    }
  }

  async function initialize() {
    createLayout();
    try {
      await render();
    } catch (error) {
      const area = $("#contentArea");
      if (area) {
        area.innerHTML = `
          <section class="panel" role="alert">
            <h2>Dashboard could not load</h2>
            <p>${escapeHTML(error?.message || "An unexpected error occurred.")}</p>
            <button type="button" id="retryDashboardBtn">Try Again</button>
          </section>
        `;
      }
      showMessage("Check extension storage and reload the dashboard.");
    }
  }

  document.addEventListener("click", async event => {
    const target = event.target instanceof Element
      ? (event.target.closest("button") || event.target)
      : null;

    if (target?.id === "dashboardFullCycleBtn") await runDashboardFullCycle();
    if (target?.id === "dashboardEnableDailyBtn") await dashboardDailyAction("SCLOM_CAMPAIGN_ENABLE_DAILY");
    if (target?.id === "dashboardDisableDailyBtn") await dashboardDailyAction("SCLOM_CAMPAIGN_DISABLE_DAILY");
    if (target?.id === "dashboardSaveLeadBtn") await saveDashboardManualLead();
    if (target?.id === "retryDashboardBtn") {
      await initialize();
    }
  });

  document.addEventListener("DOMContentLoaded", initialize);
})();
