(() => {
  "use strict";
  document.addEventListener("DOMContentLoaded", () => {
    const button = document.getElementById("openDashboardBtn");
    button?.addEventListener("click", () => {
      chrome.tabs.create({url:chrome.runtime.getURL("dashboard.html")});
      window.close();
    });
  });
})();