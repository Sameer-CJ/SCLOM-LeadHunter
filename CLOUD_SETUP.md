# SCLOM LeadHunter — Cloud setup

This guide activates cloud lead storage and continuous scheduled buyer discovery. Do not paste API keys or passwords into GitHub files, chat messages, or the browser app.

## 1. Apply the database SQL

Open the Supabase project:

`https://supabase.com/dashboard/project/qinjuljukuofyhilscjs`

1. Open **SQL Editor**.
2. Run `supabase-schema.sql` if the base tables are not already installed.
3. Run `cloud-discovery-schema.sql` if discovery tables/indexes are not already installed.
4. Confirm that `leads` and `discovery_runs` exist.
5. Run `supabase/migrations/20261204_workspace_sharing.sql` to enable secure shared workspace access. This assigns `bajwaindustryfsd@gmail.com` to Bajwa Industries only; the administrator can access both workspaces.

## 2. Configure Tavily

Create or use a Tavily API key from [Tavily](https://app.tavily.com/). Keep it private.

The cloud worker makes five basic searches every four hours: three for Bajwa Industries on Facebook, TikTok and Instagram, plus two rotating SCLOM service categories. SCLOM includes people actively seeking business promotion, digital marketing, social media management, advertising and brand/product promotion. Bajwa results must link to the matching public social platform; general Google/web results are not saved in the Bajwa workspace. That is 30 searches per day or approximately 900 basic-search credits in a 30-day month. Each search requests up to 20 public results, for up to 600 raw search hits/day before intent checks and duplicate filtering; this is not a promise of 100–200 unique qualified leads. Actual availability and pricing are controlled by Tavily.

## 3. Set Edge Function secrets

From PowerShell in the repository folder:

```powershell
supabase login
supabase link --project-ref qinjuljukuofyhilscjs
supabase secrets set TAVILY_API_KEY="YOUR_TAVILY_API_KEY" SCHEDULER_SECRET="YOUR_LONG_RANDOM_SECRET"
```

Use your existing working secrets if they are already configured. Never put keys in GitHub files, website code, or chat.

## 4. Deploy the updated workspace-aware functions

From the repository root, deploy both updated functions:

```powershell
npx supabase functions deploy daily-discovery --no-verify-jwt --project-ref qinjuljukuofyhilscjs
npx supabase functions deploy gmail-sync --project-ref qinjuljukuofyhilscjs
```

## 5. Check the Supabase Vault secret

In Supabase **Database → Vault**, confirm a secret named `leadhunter_scheduler_secret` exists and its value exactly matches the existing `SCHEDULER_SECRET` Edge Function secret. Do not create a new value unless you also update the Edge Function secret.

## 6. Enable and update the schedule

In Supabase **Database → Extensions**, enable `pg_cron`, `pg_net`, and Vault if they are not enabled.

Then run the complete `cloud-discovery-schedule.sql` file in SQL Editor. It replaces the old once-daily job with an every-four-hours schedule. Supabase runs it in the cloud, so your laptop does not need to stay on.

## 7. Verify

Open the LeadHunter website and check **Dashboard → Scan activity**. A new run should appear every four hours. Each run allocates one search each to Facebook, TikTok and Instagram for Bajwa, plus two rotating service searches to SCLOM. Each saved Bajwa lead includes its original social URL; use **Open Facebook**, **Open TikTok** or **Open Instagram** on the lead card, then contact the prospect manually from your own account. New leads enter **Needs Review**; verify them before outreach.

The worker searches public web results only. It does not log in to private social accounts, and it never sends outreach messages.
