# SCLOM LeadHunter website and web app

The repository includes a public marketing landing page and private web-app entry point at `index.html`. The site uses a responsive cream / black / burnt-orange theme with 3D-inspired CSS depth and motion. The Chrome extension files are retained for reference; the website does not execute Chrome extension APIs.

## Supabase setup
1. Open the Supabase project connected to this app.
2. Open SQL Editor and run the complete contents of `supabase-schema.sql`.
3. In Authentication settings, configure the site URL and allowed redirect URLs for the GitHub Pages address.
4. Publish the repository with GitHub Pages from the `main` branch root.

The browser uses the Supabase project URL and publishable key in `app.js`. Never put a Supabase service-role key, database password, or other secret in browser code.

## Website and web-app features
- Public landing page with feature, workflow and workspace sections.
- Invitation-only Supabase authentication: passwordless owner email link and password sign-in for invited users.
- Separate SCLOM and Bajwa Industries workspaces.
- Browser-local lead storage scoped to each signed-in account; cloud lead sync is not enabled in this release.
- LinkedIn, Facebook, TikTok, Instagram, Google and Other platform labels.
- Search/filter saved leads and update lead status.
- Generate Message, Copy Message and Open Lead actions.
- Human review and manual outreach only.

## Important migration boundary
The extension's old discovery flow opens Google result tabs and reads visible page content through Chrome extension APIs. A static website cannot run that code, cannot keep a browser process alive when the laptop is off, and must not scrape private social-platform data. The 24/7 discovery feature requires a separately deployed server-side worker/scheduler and an approved search API. Do not mark cloud discovery as active until that worker, provider credentials, rate limits, and retention controls are configured and tested.

Existing extension files and manifest are intentionally retained. Chrome-specific scripts are not loaded by the website. Existing local extension data is not automatically moved; export a JSON backup from the extension before planning an authenticated import workflow.

## Private account access
See [AUTH-SETUP.md](AUTH-SETUP.md) for invitation-only access, passwordless owner login, Supabase SQL, Edge Function deployment and required public-key configuration.