# SCLOM LeadHunter — private access setup

## Access model

- Owner/admin: `naqvishahvlog@gmail.com`, passwordless sign-in using a one-time email link.
- Other people: no public sign-up. The owner sends an invitation from **Admin Access**; invitees set a password from the email link.
- The owner can revoke or restore an invited account in **Admin Access**.
- Admin authorization is checked by Supabase RLS and the Edge Function, not only by hiding browser controls.
- Never put the Supabase service-role key in GitHub or browser JavaScript.

## One-time Supabase setup

1. Open the Supabase project `qinjuljukuofyhilscjs`.
2. In **SQL Editor**, run the complete `supabase-schema.sql` file from this repository.
3. In **Authentication → Providers → Email**, enable email sign-in and confirm email OTP/magic-link sign-in is available.
4. In **Authentication → Settings**, disable public user sign-ups (sometimes labelled “Allow new users to sign up”). Invited users are created by the admin Edge Function.
5. In **Authentication → URL Configuration**, set the Site URL to:
   `https://sameer-cj.github.io/SCLOM-LeadHunter/`
   Add these URLs to the allowed Redirect URLs:\n   - `https://sameer-cj.github.io/SCLOM-LeadHunter/`\n   - `https://sameer-cj.github.io/SCLOM-LeadHunter/?setup=1`
6. Confirm `naqvishahvlog@gmail.com` exists under **Authentication → Users**. If it does not, create/invite that user from the Supabase dashboard after running the SQL. The SQL trigger/backfill assigns the admin role to this exact email.
7. Open **Project Settings → API** and copy the public **publishable** key (or legacy anon key). Put it in `supabase-config.js` in place of `PASTE_YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY_HERE`. This public key is intended for browser use. Do not copy the service-role key.
8. Deploy the Edge Function from the repository root using Supabase CLI:
   ```bash
   supabase login
   supabase link --project-ref qinjuljukuofyhilscjs
   supabase functions deploy invite-user
   ```
   Supabase provides `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. The service-role key must remain only in Supabase's server environment.
9. Wait for GitHub Pages to publish, then open the site. Enter `naqvishahvlog@gmail.com` and choose **Admin passwordless access**. Open the one-time link sent to that inbox.
10. From **Admin Access**, enter an email and select **Grant access & send invite**. The invitee uses the email link to set a password, then signs in with email/password.

## Important notes

- An email address alone is not authentication. The admin receives a one-time sign-in link, which proves control of the mailbox without a password.
- Do not turn public sign-ups back on.
- Leads remain browser-local and isolated by signed-in user in this current release; this authentication change does not migrate existing guest leads or enable cross-device lead sync.
- If email delivery is rate-limited, configure a custom SMTP provider in Supabase Auth before sending many invitations.
- To revoke an account, use **Admin Access → Revoke access**. The account's database access is then blocked by the active-profile check.
