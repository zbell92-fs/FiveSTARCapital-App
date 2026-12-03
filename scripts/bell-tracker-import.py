#!/usr/bin/env python3
"""Build SQL that imports Zach's paid commissions from the old commission tracker (HQ dashboard) into the Bell Landscape ledger.
Input: a summary.json made from the tracker's ctrk/<zach>/jobs documents ({"paid": [...], "owed": n}). Re-runnable: rows are
keyed by source_key (tracker job id + payment) and updated in place; payments Zach unticked go into bell_ledgers.excluded.
Usage: scripts/bell-tracker-import.py summary.json > import.sql ; then apply with scripts/supabase-sql.py."""
import json, sys
ZACH = "22222222-0000-0000-0000-000000000006"
CO = {"Capital": "Capital Landscape", "FiveSTAR": "FiveSTAR Landscape", "Bell": "Bell Landscape"}
q = lambda s: "'" + str(s).replace("'", "''") + "'" if s not in (None, "") else "null"
data = json.load(open(sys.argv[1]))
rows = []
for p in data["paid"]:
    label = f"{p['client']} · {p['label']}" + (" (change order)" if "C/O" in p["label"] else "")
    rows.append(f"({q(ZACH)}, 'commission', {q(p['date'])}, {round(p['amt'] * 100)}, {q(label)}, {q(CO.get(p['company'], p['company']))}, {q(p.get('ck'))}, {q(p['id'])}, {q(ZACH)})")
print("begin;")
print("insert into bell_ledger_entries (profile_id, kind, entry_date, amount, note, company, check_number, source_key, created_by) values")
print(",\n".join(rows))
print("on conflict (profile_id, source_key) where source_key is not null do update set entry_date = excluded.entry_date, amount = excluded.amount,")
print("  note = excluded.note, company = excluded.company, check_number = excluded.check_number;")
keys = ", ".join(q(p["id"]) for p in data["paid"])
print(f"delete from bell_ledger_entries where profile_id = {q(ZACH)} and kind = 'commission' and source_key not in ({keys});")
unticked = ", ".join(q(p["id"]) for p in data["paid"] if not p["counts"]) or "null"
print(f"update bell_ledgers set excluded = coalesce((select array_agg(id) from bell_ledger_entries where profile_id = {q(ZACH)} and source_key in ({unticked})), '{{}}'),")
print(f"  tracker_owed_cents = {round(data['owed'] * 100)}, tracker_synced_at = now(), updated_at = now() where profile_id = {q(ZACH)};")
print("commit;")
print(f"select count(*) entries, sum(e.amount) filter (where e.kind = 'commission' and e.id <> all(b.excluded)) counted, b.tracker_owed_cents from bell_ledger_entries e join bell_ledgers b using (profile_id) where e.profile_id = {q(ZACH)} group by b.tracker_owed_cents;")
