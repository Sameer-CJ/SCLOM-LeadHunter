# SCLOM LeadHunter

A private, responsive SaaS-style web application for discovering public buyer opportunities, reviewing prospects and managing outreach across SCLOM and Bajwa Industries. The repository also retains the legacy Manifest V3 Chrome extension for reference and local workflows.

## Discovery

- Search buyer-intent phrases for SCLOM's 13 listed services, with priority given to business-promotion and LeadHunter lead-generation clients. Employment/job opportunities are excluded.
- Target the United States, United Kingdom, Canada, Australia or Pakistan, or search across all supported countries.
- Open six Google search views: general web, LinkedIn, Facebook, Instagram, TikTok and public business-email discovery. These are Google searches filtered toward public results; they do not log in to or crawl private platform data.
- Scan the currently open supported public page for visible prospect information.
- Search phrases prioritize individual business owners, founders, creators and people posting that they need promotion, marketing, leads, customers or one of SCLOM's listed services. Government jobs, private jobs, vacancies, recruitment, CV/resume requests and other employment posts are excluded from SCLOM discovery. The extension/cloud worker cross-check buyer intent and seller signals; results remain unverified prospects and must be reviewed.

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

## Cloud lead storage and scheduled discovery

For click-by-click activation steps, follow [`CLOUD_SETUP.md`](CLOUD_SETUP.md).

- Signed-in users save leads, message drafts and status changes to the Supabase `leads` table; each account can access only its own records. Existing browser-local leads are migrated on first cloud load when the cloud account has no leads yet.
- The scheduled discovery worker searches public web results through Tavily. It does not log in to or scrape private LinkedIn, Facebook, TikTok or Instagram content. All collected prospects are saved as **Needs Review** and must be checked by a person.
- Cloud discovery runs every four hours, around the clock. Each cycle makes five basic searches: three for Bajwa Industries (Facebook, TikTok and Instagram) and two for SCLOM. One SCLOM search is always dedicated to either business-promotion clients or LeadHunter lead-generation/customer-acquisition clients (alternating each cycle); the second rotates through SCLOM's remaining services. This allocates 60% of scheduled searches to Bajwa and 40% to SCLOM: 18 Bajwa and 12 SCLOM searches per day, approximately 900 basic-search credits in a 30-day month. Each search requests up to 20 public results; actual saved leads will be lower and are not guaranteed.
- Bajwa searches target fleece, rib, single jersey, interlock, knitted fabrics, 100–500 GSM, hoodie and garment fabric buyers, sourcing teams, apparel brands and garment manufacturers. The worldwide query is not restricted to a fixed country list; additional searches focus on Pakistan/South Asia and international markets.
- Duplicate protection checks saved leads in the same workspace using normalized email, source URL, website and business name before inserting. Database fingerprint uniqueness provides an additional safeguard.
- Tavily's existing free tier information lists 1,000 API credits per month; actual pricing and availability are controlled by Tavily. See [Tavily pricing](https://www.tavily.com/pricing) and [Tavily API credits](https://docs.tavily.com/documentation/api-credits).
- To activate cloud discovery, first run `supabase-schema.sql`, then `cloud-discovery-schema.sql` in the Supabase SQL Editor.
- Create a Tavily account and copy its API key from the dashboard. Deploy the worker with `supabase functions deploy daily-discovery --no-verify-jwt`, then set Edge Function secrets `TAVILY_API_KEY` and a long random `SCHEDULER_SECRET`. Never put a service-role key in browser files.
- Store the same scheduler secret in Supabase Vault under the name `leadhunter_scheduler_secret`, enable `pg_cron`, `pg_net` and Vault, then run `cloud-discovery-schedule.sql` in the Supabase SQL Editor. It replaces the old daily job with an every-four-hours schedule and continues while your laptop is off.
- Cloud lead storage is connected in the app code; scheduled discovery remains inactive until the database migration, Edge Function deployment, Tavily API key and Cron schedule are configured.

## Daily buyer discovery campaigns

- SCLOM and Bajwa Industries have separate dashboard workspaces. The cloud worker prioritizes worldwide Bajwa fabric buyers and keeps SCLOM searches separate. SCLOM discovery is for potential clients/customers, not job seekers or employers advertising vacancies.
- The popup can run either workspace independently or enable a combined daily 9:00 AM local-time schedule (Chrome must be running).
- The cloud schedule runs six cycles per day. Each cycle makes three Bajwa buyer searches, one dedicated SCLOM business-promotion/LeadHunter client search, and one rotating SCLOM service search. The Chrome extension's local campaign controls remain a separate feature.
- Bajwa cloud discovery targets public Facebook, TikTok and Instagram results for Pakistan and worldwide buyers of commercial knitting, fabric dyeing and finishing, ready-to-use fabrics, fleece, rib, single jersey, interlock, 100–500 GSM, hoodie fabric and garment manufacturing. Each saved social lead carries its original public post/profile URL.
- For Bajwa cloud discovery, public Facebook, TikTok and Instagram URLs are searched directly through the public search index; results are accepted only when the source URL belongs to the requested platform and the title/snippet shows buyer intent. Private accounts and private inboxes are not accessed.
- New prospects are saved with a source link and marked **Needs Review**. A draft is created only when a valid public email or a supported public social-post URL is found; drafts remain pending approval and are never sent automatically.
- Existing records matching known job-board or generic-result patterns are quarantined as rejected rather than deleted. Review all prospects manually: public search results can still contain false positives.

## Incoming reply inbox

- Open **Reply Inbox**, select the saved lead and paste the buyer's incoming message to store it against the correct SCLOM or Bajwa Industries workspace.
- Generate a workspace-specific response draft. Bajwa replies include the Bajwa WhatsApp, email and website; SCLOM replies include the SCLOM WhatsApp, email and website.
- Copy the prepared response and send it manually on the original platform. Mark the conversation as replied after sending.
- Run `reply-inbox-schema.sql` once in the Supabase SQL Editor before using this feature.
- Private social inboxes are not automatically monitored. Replies must currently be pasted into the inbox; the system does not send messages automatically.

## Lead management

- Save leads manually or approve prospects from the review queue, including source-linked prospects when a public page is available.
- Search, filter by status and priority, and sort saved leads.
- Export the currently filtered leads as CSV or Excel-compatible XLS.
- Use the platform-specific **Open Facebook**, **Open TikTok** or **Open Instagram** link on a lead card to open its original public post/profile in a new tab. Sign in to your own account there and contact the prospect manually. Leads without a valid source URL show that no source link is available.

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

## Web application

The public website and private workspace are served from `index.html`. The responsive interface uses a cream `#F3EEE3`, ink `#111111` and burnt-orange `#D9541E` visual system, with CSS 3D-inspired depth and motion. Publish the repository root with GitHub Pages and configure the Supabase Site URL / redirect URLs for that exact address. See [`WEB-APP-SETUP.md`](WEB-APP-SETUP.md) and [`AUTH-SETUP.md`](AUTH-SETUP.md).

## Legacy extension installation (developer mode)

1. Download or clone this repository.
2. Open `chrome://extensions` in Chrome.
3. Enable **Developer mode**.
4. Select **Load unpacked** and choose the project folder.
5. Pin SCLOM LeadHunter from the Extensions menu.

## Privacy and limitations

- Signed-in web-app lead records, review candidates and message drafts are stored in Supabase and protected by row-level security. The older Chrome extension continues to use local extension storage.
- The Chrome extension and cloud worker use public web search results. Availability, visibility and indexing are controlled by the respective websites.
- The extension applies buyer-intent and seller-exclusion checks but cannot guarantee that every saved prospect is a genuine buyer or that contact details are accurate. Review each requirement and company manually before outreach.
- Always verify a prospect and follow applicable privacy, anti-spam and platform rules before contacting them.
