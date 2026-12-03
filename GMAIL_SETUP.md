# Gmail inbox integration setup

This adds read-only Gmail inbox access to the SCLOM and BAJWA Reply Inbox workspaces. The integration prepares drafts but never sends email.

## 1. Apply the database migration

Open the Supabase project SQL Editor and run the complete contents of gmail-integration-schema.sql. The existing reply-inbox-schema.sql must already have been applied.

## 2. Confirm Edge Function secrets

In Supabase Dashboard, open Project Settings → Edge Functions → Secrets. These two secrets must exist:
- GOOGLE_CLIENT_ID
- GOOGLE_CLIENT_SECRET

Use the current enabled Google client secret. Do not put either value in repository files or the browser.

## 3. Add the Gmail scope in Google Cloud

Open Google Auth Platform → Data Access. Add the Gmail API read-only scope: https://www.googleapis.com/auth/gmail.readonly. Save the configuration and keep the app in Testing status with both mailbox addresses listed as test users.

## 4. Deploy the three functions

From the repository root in PowerShell:

    supabase login
    supabase link --project-ref qinjuljukuofyhilscjs
    supabase functions deploy gmail-oauth-start
    supabase functions deploy gmail-oauth-callback --no-verify-jwt
    supabase functions deploy gmail-sync

The Google Cloud Web OAuth client must have this exact Authorized redirect URI:

    https://qinjuljukuofyhilscjs.supabase.co/functions/v1/gmail-oauth-callback

## 5. Connect each mailbox

Sign in to the LeadHunter web app as the owner. Open Reply Inbox and select the SCLOM workspace, then click Connect Gmail and sign in as naqvishahvlog@gmail.com. Repeat in the BAJWA workspace using bajwaindustryfsd@gmail.com.

The callback checks the mailbox address against the selected workspace. If the wrong account is used, it will not save the connection.

## 6. Check replies

Click Check Gmail Now. The worker checks up to 100 inbox messages from the last 30 days, matches the sender email to a saved lead in the selected workspace, de-duplicates messages by Gmail message ID, and saves a prepared reply draft. Messages from unknown senders are counted as unmatched and are not attached to a lead.

The current first release checks on demand when this button is clicked. Automatic scheduled polling can be enabled after both mailbox connections are confirmed working.

## Privacy and limitations

- Gmail permission is read-only. The app cannot send email.
- Refresh tokens are stored only in a server-only Supabase table with browser access revoked.
- The integration only matches a reply when its sender address exactly matches a saved lead's email.
- Google OAuth apps in Testing status may have refresh tokens expire after seven days. Reconnect the inbox if Google revokes the test token.
- Social-media private inboxes are not included.