# Admin user management deployment

The Admin Access page now supports inviting users, revoking/restoring access, editing a user's login email, sending a password-reset email, and permanently deleting an invited account.

## 1. Apply the database migration

1. Open the SCLOM-LeadHunter Supabase project.
2. Open **SQL Editor** and create a new query.
3. Copy the complete contents of `supabase/migrations/20261204_admin_user_management.sql`.
4. Run it once and confirm it completes successfully.

The migration makes inactive accounts fail the lead/reply/outreach Row Level Security checks immediately. Before a user account is deleted, its SCLOM and BAJWA leads, incoming replies, and outreach logs are archived by email; the workspace labels and history remain in the database.

## 2. Deploy the user-management Edge Function

From the repository root, run:

```bash
npx supabase functions deploy manage-user --no-verify-jwt --project-ref qinjuljukuofyhilscjs
```

The function validates the caller's Supabase session and permits management actions only for the active owner account `naqvishahvlog@gmail.com`. It uses the project's existing `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` secrets.

## 3. Use Admin Access

Sign in as the workspace owner and open **Admin Access**. For an invited user, the available controls are:

- **Revoke / Restore** — disable or re-enable access.
- **Edit email** — update the user's login email.
- **Reset password** — send a recovery email to the user's registered email.
- **Delete** — permanently remove the Auth account after archiving its records.

The owner/admin account cannot be edited, disabled, or deleted from this screen. Deleting an invited account does not delete its historical leads, replies, or outreach records.
