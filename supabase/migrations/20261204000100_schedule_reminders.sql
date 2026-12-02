-- Run the daily reminders at 6:00 am Pacific (14:00 UTC) using pg_cron (live Supabase only).
create extension if not exists pg_cron;
select cron.schedule('daily-reminders', '0 14 * * *', $$select public.daily_reminders()$$);
