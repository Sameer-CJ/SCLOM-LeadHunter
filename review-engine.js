
/*
 * SCLOM LeadHunter
 * Lead Review & Approval Engine
 *
 * Every prospect requires human review before being saved.
 */

(() => {
  "use strict";

  const MINIMUM_SCORE = 25;

  function clean(value, maxLength = 1500) {
    return String(value || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, maxLength);
  }

  function analyzeCandidate(candidate = {}) {
    const text = clean(candidate.text).toLowerCase();

    if (!text) {
      return {
        score: 0,
        classification: "invalid",
        reason: "No readable content."
      };
    }

    let analysis = {
      score: 0,
      services: [],
      buyingSignals: [],
      urgencySignals: [],
      classification: "cold",
      reason: ""
    };

    const engine = globalThis.SCLOM_LEAD_ENGINE;

    if (engine?.analyzeLead) {
      try {
        const result = engine.analyzeLead({
          text,
          platform: candidate.platform || "unknown",
          source: candidate.pageUrl || ""
        });

        analysis = {
          ...analysis,
          ...result
        };
      } catch {
        // Continue with basic keyword analysis.
      }
    }

    const buyingWords = [
      "looking for",
      "need a",
      "need help",
      "hiring",
      "seeking",
      "looking to hire",
      "recommend someone",
      "service required",
      "freelancer needed"
    ];

    const urgencyWords = [
      "urgent",
      "asap",
      "immediately",
      "this week",
      "deadline"
    ];

    const buyingSignals = buyingWords.filter(
      word => text.includes(word)
    );

    const urgencySignals = urgencyWords.filter(
      word => text.includes(word)
    );

    const score = Math.max(
      0,
      Math.min(
        100,
        Number(analysis.score) +
          Math.min(buyingSignals.length * 8, 24) +
          Math.min(urgencySignals.length * 4, 8)
      )
    );

    let classification = "cold";

    if (score >= 70) {
      classification = "hot";
    } else if (score >= 45) {
      classification = "warm";
    }

    return {
      ...analysis,
      score,
      buyingSignals: [
        ...new Set([
          ...(analysis.buyingSignals || []),
          ...buyingSignals
        ])
      ],
      urgencySignals: [
        ...new Set([
          ...(analysis.urgencySignals || []),
          ...urgencySignals
        ])
      ],
      classification,
      reason: score >= MINIMUM_SCORE
        ? "Potential prospect. Human verification required."
        : "Weak buying signals. Review carefully."
    };
  }

  function createLead(candidate, analysis) {
    const links = Array.isArray(candidate.links)
      ? candidate.links
      : [];

    const websiteLink = links.find(link => {
      try {
        const url = new URL(link.url);
        return ![
          "linkedin.com",
          "facebook.com",
          "instagram.com",
          "tiktok.com"
        ].some(domain => url.hostname.includes(domain));
      } catch {
        return false;
      }
    });

    return {
      businessName: clean(candidate.businessName || "", 150),
      name: clean(candidate.name || "", 100),
      email: clean(candidate.email || "", 150),
      website: websiteLink?.url || clean(candidate.website || "", 500),
      country: clean(candidate.country || "Unknown", 100),
      platform: clean(candidate.platform || "Unknown", 50),
      sourceUrl: clean(candidate.pageUrl || "", 1000),
      description: clean(candidate.text || "", 1500),
      services: analysis.services || [],
      score: analysis.score,
      classification: analysis.classification,
      status: "reviewed",
      approvedByUser: true,
      createdAt: new Date().toISOString()
    };
  }

  async function approveCandidate(candidate) {
    if (!candidate || !candidate.text) {
      throw new Error("Candidate content is missing.");
    }

    const analysis = analyzeCandidate(candidate);

    if (analysis.score < MINIMUM_SCORE) {
      throw new Error(
        "Low relevance score. Review the prospect manually before saving."
      );
    }

    const lead = createLead(candidate, analysis);

    const response = await new Promise((resolve, reject) => {
      chrome.runtime.sendMessage(
        {
          type: "SAVE_LEADS",
          leads: [lead]
        },
        result => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
            return;
          }

          if (!result || result.success === false) {
            reject(new Error(
              result?.error || "Could not save lead."
            ));
            return;
          }

          resolve(result);
        }
      );
    });

    return {
      success: true,
      lead,
      response
    };
  }

  function reviewMultiple(candidates = []) {
    if (!Array.isArray(candidates)) {
      throw new Error("Candidates must be an array.");
    }

    return candidates.map(candidate => ({
      candidate,
      analysis: analyzeCandidate(candidate)
    }));
  }

  globalThis.SCLOM_REVIEW_ENGINE = {
    analyzeCandidate,
    reviewMultiple,
    approveCandidate
  };
})();
