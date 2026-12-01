# SCLOM LeadHunter

A Manifest V3 Chrome extension for discovering, reviewing and organizing potential clients for SCLOM services.

## Discovery

- Search buyer-intent phrases for all 13 SCLOM services.
- Target the United States, United Kingdom, Canada, Australia or Pakistan, or search across all supported countries.
- Open six Google search views: general web, LinkedIn, Facebook, Instagram, TikTok and public business-email discovery. These are Google searches filtered toward public results; they do not log in to or crawl private platform data.
- Scan the currently open supported public page for visible prospect information.
- Search phrases prioritize active buyer requests and exclude common seller/agency/fabric-supplier advertising language. The extension cross-checks buyer-intent wording and seller signals before saving; results remain unverified prospects and must be reviewed.

## SCLOM services

1. Online Media Management
2. Digital Marketing
3. Digital Direct Marketing
4. PDF Conversion
5. Document Formatting
6. Copy Paste Tasks
7. Web Development
8. Excel to PDF
9. Web Design
10. Data Entry
11. Microsoft Office
12. Account Management
13. Typing

## Daily buyer discovery campaigns

- SCLOM and Bajwa Industries have separate search buttons and separate dashboard workspaces. SCLOM supports the selected target country; Bajwa searches Pakistan only.
- The popup can run either workspace independently or enable a combined daily 9:00 AM local-time schedule (Chrome must be running).
- Each daily cycle searches all 13 SCLOM services across LinkedIn-indexed, Facebook-indexed, Instagram-indexed, TikTok-indexed, general Google and public business-email discovery (six SCLOM search views), plus six Pakistan-only Bajwa Industries searches.
- The Bajwa Industries workspace searches Pakistan-only buyers for: commercial knitting, fabric dyeing and finishing, ready-to-use fabrics, fleece, rib, single jersey, interlock, 100–500 GSM and garments manufacturing.
- Public Google result pages are scanned for visible buyer-intent snippets where the page permits it. Generic headings, job boards, employment listings, weak-intent matches and seller/service-provider advertising are rejected. A prospect can be retained when a public business website, email address or supported social post is available.
- New prospects are saved with a source link and marked **Needs Review**. A draft is created only when a valid public email or a supported public social-post URL is found; drafts remain pending approval and are never sent automatically.
- Existing records matching known job-board or generic-result patterns are quarantined as rejected rather than deleted. Review all prospects manually: public search results can still contain false positives.

## Lead management

- Save leads manually or approve prospects from the review queue, including source-linked prospects when a public page is available.
- Search, filter by status and priority, and sort saved leads.
- Export the currently filtered leads as CSV or Excel-compatible XLS.
- Open a saved lead's website or source page and schedule follow-up reminders.

## Responsible outreach

- Generate message and email drafts for human review.
- Drafts remain pending approval until explicitly approved.
- Approval does not send a message. Sending is manual; the dashboard can record a manually completed send.
- Email drafts require a valid address and respect the opt-out list.
- Follow-up reminders are stored locally and can be marked complete.
- Account-safety checklist progress is saved locally between dashboard sessions.
- Export a JSON backup of local LeadHunter records (including buyer search history) and restore a supported backup from the dashboard.
- Export buyer search history separately as UTF-8 CSV. Restore replaces the saved values for recognized keys included in the backup.
- No automated likes, follows, comments, bulk messaging or fake engagement.

## Installation (developer mode)

1. Download or clone this repository.
2. Open `chrome://extensions` in Chrome.
3. Enable **Developer mode**.
4. Select **Load unpacked** and choose the project folder.
5. Pin SCLOM LeadHunter from the Extensions menu.

## Privacy and limitations

- Lead records, review candidates, drafts and settings are stored in Chrome local extension storage.
- Search tabs use Google public search results. Availability, visibility and indexing are controlled by the respective websites.
- The extension applies buyer-intent and seller-exclusion checks but cannot guarantee that every saved prospect is a genuine buyer or that contact details are accurate. Review each requirement and company manually before outreach.
- Always verify a prospect and follow applicable privacy, anti-spam and platform rules before contacting them.
