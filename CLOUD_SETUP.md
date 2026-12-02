# SCLOM LeadHunter — Cloud setup

This guide activates cloud lead storage and the daily discovery worker. Do not paste API keys or passwords into GitHub files, chat messages, or the browser app.

## 1. Apply the database SQL

Open the Supabase project used by LeadHunter:

`https://supabase.com/dashboard/project/qinjuljukuofyhilscjs`

1. Open **SQL Editor**.
2. Open `supabase-schema.sql` from this repository, copy the complete contents, and run it.
3. Open `cloud-discovery-schema.sql`, copy the complete contents, and run it.
4. Confirm that the `leads` and `discovery_runs` tables exist under **Table Editor**.

If the base schema was already applied, running it again is designed to be safe for the tables and policies in that file.

## 2. Create a Tavily API key

1. Open [Tavily](https://app.tavily.com/) and create an account.
2. Verify the email address and open the API key section.
3. Copy the API key. Keep it private.

The worker uses seven basic searches per daily run. Tavily currently lists 1,000 free API credits per month, with one credit per basic search.

## 3. Add Edge Function secrets

Install the Supabase CLI if it is not installed, then open PowerShell in the repository folder.

Run:

```powershell
supabase login
supabase link --project-ref qinjuljukuofyhilscjs
```

Create a long random scheduler secret locally. Do not reuse your Supabase password.

Then set both secrets (replace the placeholders with your real values):

```powershell
supabase secrets set TAVILY_API_KEY="YOUR_TAVILY_API_KEY" SCHEDULER_SECRET="YOUR_LONG_RANDOM_SECRET"
```

## 4. Deploy the daily worker

From the same repository folder, run:

```powershell
supabase functions deploy daily-discovery
```

The function is server-side. The Tavily key and Supabase service-role key are not placed in the website or committed to GitHub.

## 5. Save the scheduler secret in Supabase Vault

1. In Supabase Dashboard, open **Database → Vault**.
2. Create a secret with the exact name `leadhunter_scheduler_secret`.
3. Set its value to the exact same value used for `SCHEDULER_SECRET` in step 3.
4. Save it.

## 6. Enable the scheduler extensions

In Supabase, open **Database → Extensions** and enable:

- `pg_cron`
- `pg_net`
- `supabase_vault` / Vault, if it is not already enabled

Then open **SQL Editor**, copy the full contents of `cloud-discovery-schedule.sql`, and run it once.

The schedule is 04:00 UTC, which is 09:00 Pakistan Standard Time. Supabase runs it in the cloud, so your laptop does not need to stay on.

## 7. Confirm after setup

Open the LeadHunter website and sign in. The dashboard's **Scan activity** panel will show the last run, number of searches, relevant results and newly saved leads. New prospects enter **Needs Review**; review them manually before contacting anyone.

The Chrome extension's old local storage remains separate from the cloud web app. Existing browser-local web-app leads are migrated to Supabase the first time the signed-in account loads cloud leads, provided that account has no cloud leads yet.
