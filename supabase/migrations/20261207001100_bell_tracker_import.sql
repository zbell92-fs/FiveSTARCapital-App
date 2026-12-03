-- Bell Landscape ledger: commission payments imported from Zach's old commission tracker (HQ dashboard), until the switch
-- from Jobber. Each is a bell_ledger_entries row of kind 'commission' keyed by source_key (tracker job id + payment), so a
-- re-import updates instead of duplicating. "Doesn't count" uses bell_ledgers.excluded (entry id), same as app payouts.
alter table bell_ledger_entries drop constraint if exists bell_ledger_entries_kind_check;
alter table bell_ledger_entries add constraint bell_ledger_entries_kind_check check (kind in ('bonus','adjust','commission'));
alter table bell_ledger_entries add column if not exists company text;
alter table bell_ledger_entries add column if not exists check_number text;
alter table bell_ledger_entries add column if not exists source_key text;
create unique index if not exists bell_ledger_entries_source on bell_ledger_entries (profile_id, source_key) where source_key is not null;
-- What the old tracker shows as earned-but-unpaid, and when it was last imported (shown on the page).
alter table bell_ledgers add column if not exists tracker_owed_cents bigint not null default 0;
alter table bell_ledgers add column if not exists tracker_synced_at timestamptz;
