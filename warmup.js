
/*
 * SCLOM LeadHunter
 * Account Safety & Manual Warm-up Guide
 *
 * This module provides manual account-health guidance.
 * It does not automate likes, follows, comments or messages.
 */

(() => {
  "use strict";

  const STORAGE_KEY = "sclom_warmup_data";

  const PLATFORMS = [
    "LinkedIn",
    "Facebook",
    "Instagram",
    "TikTok",
    "Email"
  ];

  const DEFAULT_ROUTINE = [
    {
      id: "profile",
      title: "Review profile information",
      description: "Check profile name, photo, business details and contact information."
    },
    {
      id: "security",
      title: "Review account security",
      description: "Check login alerts, two-factor authentication and connected devices."
    },
    {
      id: "notifications",
      title: "Review notifications",
      description: "Check important messages and account notifications."
    },
    {
      id: "research",
      title: "Research relevant businesses",
      description: "Manually review public business information relevant to SCLOM services."
    },
    {
      id: "relevance",
      title: "Review lead relevance",
      description: "Check whether a prospect genuinely needs your service."
    },
    {
      id: "drafts",
      title: "Review outreach drafts",
      description: "Check personalization, accuracy and recipient relevance before approval."
    },
    {
      id: "limits",
      title: "Check platform rules",
      description: "Review current platform policies and any account restrictions."
    }
  ];

  function getStorage() {
    return new Promise((resolve, reject) => {
      chrome.storage.local.get(STORAGE_KEY, result => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }

        const raw = result?.[STORAGE_KEY];
        const stored = raw && typeof raw === "object" && !Array.isArray(raw)
          ? raw
          : {};
        const rawRoutines = stored.routines && typeof stored.routines === "object" && !Array.isArray(stored.routines)
          ? stored.routines
          : {};
        const routines = {};

        for (const platform of PLATFORMS) {
          const rawDays = rawRoutines[platform];
          if (!rawDays || typeof rawDays !== "object" || Array.isArray(rawDays)) continue;

          routines[platform] = {};
          for (const [date, rawChecklist] of Object.entries(rawDays)) {
            if (!/^\d{4}-\d{2}-\d{2}$/.test(date) ||
                !rawChecklist || typeof rawChecklist !== "object" ||
                Array.isArray(rawChecklist)) continue;

            const checklist = {};
            for (const item of DEFAULT_ROUTINE) {
              if (typeof rawChecklist[item.id] === "boolean") {
                checklist[item.id] = rawChecklist[item.id];
              }
            }
            routines[platform][date] = checklist;
          }
        }

        resolve({
          routines,
          history: Array.isArray(stored.history)
            ? stored.history
                .filter(item => item && typeof item === "object" && !Array.isArray(item))
                .filter(item => PLATFORMS.includes(item.platform))
                .slice(0, 100)
            : []
        });
      });
    });
  }

  function saveStorage(data) {
    return new Promise((resolve, reject) => {
      chrome.storage.local.set(
        { [STORAGE_KEY]: data },
        () => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
            return;
          }

          resolve(true);
        }
      );
    });
  }

  function normalizePlatform(platform) {
    const match = PLATFORMS.find(
      item => item.toLowerCase() ===
        String(platform || "").trim().toLowerCase()
    );

    if (!match) {
      throw new Error("Unsupported platform.");
    }

    return match;
  }

  function getToday() {
    const date = new Date();

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  function getRoutine() {
    return DEFAULT_ROUTINE.map(item => ({ ...item }));
  }

  async function getDailyChecklist(platform) {
    const selectedPlatform = normalizePlatform(platform);
    const data = await getStorage();
    const today = getToday();

    const saved =
      data.routines[selectedPlatform]?.[today] || {};

    return {
      platform: selectedPlatform,
      date: today,
      items: getRoutine().map(item => ({
        ...item,
        completed: saved[item.id] === true
      }))
    };
  }

  async function updateChecklist(platform, itemId, completed) {
    const selectedPlatform = normalizePlatform(platform);

    const validItem = DEFAULT_ROUTINE.some(
      item => item.id === itemId
    );

    if (!validItem) {
      throw new Error("Invalid checklist item.");
    }

    const data = await getStorage();
    const today = getToday();

    if (!data.routines[selectedPlatform]) {
      data.routines[selectedPlatform] = {};
    }

    if (!data.routines[selectedPlatform][today]) {
      data.routines[selectedPlatform][today] = {};
    }

    data.routines[selectedPlatform][today][itemId] =
      Boolean(completed);

    await saveStorage(data);

    return getDailyChecklist(selectedPlatform);
  }

  async function getProgress(platform) {
    const checklist = await getDailyChecklist(platform);

    const total = checklist.items.length;

    const completed = checklist.items.filter(
      item => item.completed
    ).length;

    return {
      platform: checklist.platform,
      date: checklist.date,
      completed,
      total,
      percentage: total
        ? Math.round((completed / total) * 100)
        : 0
    };
  }

  async function getAllProgress() {
    const results = [];

    for (const platform of PLATFORMS) {
      results.push(await getProgress(platform));
    }

    return results;
  }

  async function saveAccountNote(platform, note) {
    const selectedPlatform = normalizePlatform(platform);
    const data = await getStorage();

    data.history.unshift({
      platform: selectedPlatform,
      note: String(note || "").trim().slice(0, 500),
      date: new Date().toISOString()
    });

    data.history = data.history.slice(0, 100);

    await saveStorage(data);

    return true;
  }

  async function getAccountNotes(platform) {
    const data = await getStorage();

    if (!platform) {
      return data.history;
    }

    const selectedPlatform = normalizePlatform(platform);

    return data.history.filter(
      item => item.platform === selectedPlatform
    );
  }

  async function resetDailyChecklist(platform) {
    const selectedPlatform = normalizePlatform(platform);
    const data = await getStorage();
    const today = getToday();

    if (data.routines[selectedPlatform]) {
      delete data.routines[selectedPlatform][today];
    }

    await saveStorage(data);

    return getDailyChecklist(selectedPlatform);
  }

  globalThis.SCLOM_WARMUP = {
    platforms: [...PLATFORMS],
    getRoutine,
    getDailyChecklist,
    updateChecklist,
    getProgress,
    getAllProgress,
    saveAccountNote,
    getAccountNotes,
    resetDailyChecklist
  };
})();
