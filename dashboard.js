
document.addEventListener("DOMContentLoaded", async () => {
  const table = document.getElementById("leadTable");
  const exportBtn = document.getElementById("exportBtn");

  async function loadLeads() {
    const result = await chrome.storage.local.get("leads");
    const leads = result.leads || [];

    table.replaceChildren();

    if (leads.length === 0) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");

      cell.colSpan = 5;
      cell.textContent = "No leads found yet. Start finding leads!";
      row.appendChild(cell);
      table.appendChild(row);
      return;
    }

    leads.forEach((lead) => {
      const row = document.createElement("tr");

      const values = [
        lead.business || "Unknown",
        lead.website || "Not available",
        lead.email || "Not available",
        lead.country || "Unknown",
        lead.status || "New"
      ];

      values.forEach((value) => {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.appendChild(cell);
      });

      table.appendChild(row);
    });
  }

  function escapeCSV(value) {
    return '"' + String(value ?? "").replace(/"/g, '""') + '"';
  }

  exportBtn.addEventListener("click", async () => {
    const result = await chrome.storage.local.get("leads");
    const leads = result.leads || [];

    if (!leads.length) {
      alert("No leads available to export.");
      return;
    }

    const headers = [
      "Business",
      "Website",
      "Email",
      "Country",
      "Status"
    ];

    const rows = leads.map(lead => [
      lead.business,
      lead.website,
      lead.email,
      lead.country,
      lead.status
    ]);

    const csv = [
      headers,
      ...rows
    ].map(row => row.map(escapeCSV).join(",")).join("\n");

    const blob = new Blob(
      ["\uFEFF" + csv],
      { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "SCLOM-Leads.csv";
    link.click();

    URL.revokeObjectURL(url);
  });

  await loadLeads();
});
