
/* ==========================================
   SCLOM LEADHUNTER
   PERSONALIZED MESSAGE GENERATOR
   ========================================== */

const SCLOM_AI_MESSAGE = (() => {

  "use strict";

  const BRAND = {
    name: "SCLOM",
    tagline: "Office & Web Solutions",
    website: "https://sameer-cj.github.io/SClom",
    signature: "SCLOM Team"
  };

  const SERVICE_DETAILS = {

    "Online Media Management":
      "social media management, content scheduling and online presence management",

    "Digital Marketing":
      "digital marketing and online business promotion",

    "Digital Direct Marketing":
      "direct marketing, email outreach and marketing campaign support",

    "PDF Conversion":
      "accurate PDF conversion and document processing",

    "Document Formatting":
      "professional Microsoft Word document formatting and editing",

    "Copy Paste Tasks":
      "accurate copy-paste and administrative data processing",

    "Web Development":
      "professional website development and web solutions",

    "Excel to PDF":
      "Excel spreadsheet conversion into properly formatted PDF files",

    "Web Design":
      "modern, responsive and professional website design",

    "Data Entry":
      "accurate data entry, data organization and spreadsheet management",

    "Microsoft Office":
      "Microsoft Word, Excel, PowerPoint and office documentation support",

    "Account Management":
      "business account administration and account management assistance",

    "Typing":
      "accurate typing, document preparation and transcription support"
  };

  function clean(value, maxLength = 500) {
    return String(value || "")
      .replace(/[<>]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, maxLength);
  }

  function getService(service) {
    return SERVICE_DETAILS[service] ||
      "professional office and business support services";
  }

  function getGreeting(name) {
    const client = clean(name, 80);

    if (!client || client === "Potential Client") {
      return "Hello,";
    }

    return `Hello ${client},`;
  }

  function generateMessage(data = {}) {

    const platform = clean(data.platform || data.source || "General");
    const name = clean(data.business || data.name || "");
    const service = clean(data.service || "");
    const requirement = clean(data.requirement || "", 600);
    const details = getService(service);

    const greeting = getGreeting(name);

    const message =
`${greeting}

I came across your post and noticed that you may be looking for assistance with ${service || "business support"}.

I'm reaching out from ${BRAND.name} | ${BRAND.tagline}.

We provide ${details} to help businesses save time, improve efficiency and manage their work professionally.

We would be happy to understand your requirements and discuss how we could support your project.

Would you be open to a brief conversation?

Best regards,
${BRAND.signature}
${BRAND.website}`;

    return {
      success: true,
      platform,
      service,
      message,
      status: "Pending Approval"
    };
  }

  function generateEmail(data = {}) {

    const service = clean(data.service || "");
    const name = clean(data.business || data.name || "there");
    const requirement = clean(data.requirement || "", 600);

    const subject = `Professional ${service} Support for Your Business`;

    const body =
`Dear ${name},

I hope you are doing well.

I came across your business requirement${requirement
  ? ` regarding: ${requirement}`
  : ""} and wanted to introduce our services.

SCLOM | Office & Web Solutions provides professional ${getService(service)}.

Our goal is to deliver reliable support, maintain quality and help businesses complete their projects efficiently.

If you are currently considering external support, we would be glad to discuss your requirements and provide further information.

Please let us know if you would be interested in a conversation.

Best regards,
SCLOM Team
${BRAND.website}

If this message is not relevant to you, please let us know and we will not contact you again.`;

    return {
      success: true,
      subject,
      body,
      status: "Pending Approval"
    };
  }

  function generateShortMessage(data = {}) {

    const service = clean(data.service || "");
    const name = clean(data.business || data.name || "");

    return {
      success: true,
      message:
`Hi${name ? " " + name : ""},

I noticed your requirement for ${service}.

I'm from SCLOM | Office & Web Solutions. We provide professional business support services and would be happy to discuss your project.

Would you be open to connecting?

Best regards,
SCLOM Team`,
      status: "Pending Approval"
    };
  }

  function generateVariants(data = {}) {

    const normal = generateMessage(data);
    const short = generateShortMessage(data);
    const email = generateEmail(data);

    return {
      success: true,
      standard: normal.message,
      short: short.message,
      emailSubject: email.subject,
      emailBody: email.body
    };
  }

  function generateCustom(data = {}) {

    const service = clean(data.service || "");
    const name = clean(data.business || "");
    const tone = data.tone || "professional";

    const templates = {
      professional:
        "We would appreciate the opportunity to discuss your requirements.",

      friendly:
        "We would love to learn more about your project and see how we can help.",

      formal:
        "We would welcome the opportunity to explore a professional working relationship."
    };

    const base = generateMessage(data);

    base.message = base.message.replace(
      "Would you be open to a brief conversation?",
      templates[tone] || templates.professional
    );

    return {
      success: true,
      service,
      name,
      tone,
      message: base.message,
      status: "Pending Approval"
    };
  }

  return {
    generateMessage,
    generateEmail,
    generateShortMessage,
    generateVariants,
    generateCustom,
    getService
  };

})();

// Make available to other extension scripts
globalThis.SCLOM_AI_MESSAGE = SCLOM_AI_MESSAGE;
