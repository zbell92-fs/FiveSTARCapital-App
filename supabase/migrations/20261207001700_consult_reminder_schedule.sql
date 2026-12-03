-- live Supabase only (pg_cron): salespeople get "Confirm tomorrow's appointment" tasks every morning (7 AM Pacific).
select cron.schedule('consult-reminders', '0 15 * * *', 'select public.consult_reminders()');
