-- Sends the "1½ hours before your time" reminders: asks the app every 10 minutes. Run once in the Supabase SQL editor.
-- Before running, replace LIVE_ADDRESS (the app's https address, no slash at the end) and CRON_SECRET
-- (the same value as the CRON_SECRET variable in Vercel). Do not commit the file with the real secret.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'qfree-reminders',
  '*/10 * * * *',
  $$ select net.http_get(url := 'LIVE_ADDRESS/api/cron/reminders', headers := jsonb_build_object('Authorization', 'Bearer CRON_SECRET')) $$
);
