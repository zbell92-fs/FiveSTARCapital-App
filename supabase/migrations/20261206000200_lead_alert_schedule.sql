-- live Supabase only: check for uncontacted leads every hour during business hours (8am-6pm Pacific, Mon-Fri).
select cron.schedule('lead-alerts-day', '0 15-23 * * 1-5', 'select public.lead_alerts()');
select cron.schedule('lead-alerts-evening', '0 0-1 * * 2-6', 'select public.lead_alerts()');
