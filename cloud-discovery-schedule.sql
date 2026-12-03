-- Run once after enabling pg_cron, pg_net and Vault and creating
-- the Vault secret named leadhunter_scheduler_secret.
-- The Vault secret value must exactly match the Edge Function SCHEDULER_SECRET.
-- Four searches run every four hours: three for Bajwa Industries and one rotating SCLOM search.
-- This is 24 basic searches per 30-day month? No: 4 searches x 6 runs/day x 30 days = 720 searches/month.

select cron.unschedule(jobid)
from cron.job
where jobname = 'leadhunter-daily-discovery';

select cron.schedule(
  'leadhunter-daily-discovery',
  '0 */4 * * *',
  $$
    select net.http_post(
      url := 'https://qinjuljukuofyhilscjs.supabase.co/functions/v1/daily-discovery',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-scheduler-secret', (
          select decrypted_secret
          from vault.decrypted_secrets
          where name = 'leadhunter_scheduler_secret'
          limit 1
        )
      ),
      body := '{}'::jsonb
    );
  $$
);
