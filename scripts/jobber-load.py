#!/usr/bin/env python3
"""Load Jobber records pulled through the Jobber connector into the live app (weekly sync, skill .claude/skills/jobber-sync).

Usage: scripts/jobber-load.py PROJECT_REF COMPANY_SLUG DIR [--window-from ISO] [--dry-run]

DIR holds one JSON-lines file per kind: clients.jsonl, requests.jsonl, quotes.jsonl, jobs.jsonl, invoices.jsonl,
payments.jsonl, quote_lines.jsonl (any may be missing; quote_lines = {"quotenumber", "total", "lines": [Jobber lineItems]}). Each line is one record with the keys import_jobber() reads (see the skill), e.g.
  {"quotenumber": "793", "clientname": "Lisa York", "title": "Lisa York - Backyard", "status": "approved", "total": 26500,
   "createdat": "2026-05-01T16:31:19Z", "sentat": "...", "approvedat": "..."}
Rows go into import_rows as the owner (receives_owner_tasks, Tim) and import_jobber(batch) runs per kind, in order.
Re-running is safe: every record is keyed by its Jobber number, and records imported before are refreshed, not doubled.
The Management API token is injected by the session's network proxy (or SUPABASE_ACCESS_TOKEN locally)."""
import json, os, sys, urllib.request, uuid
from datetime import datetime

KINDS = ["clients", "requests", "quotes", "jobs", "invoices", "payments", "quote_lines"]
CHUNK = 400


def run(ref, sql):
    token = os.environ.get("SUPABASE_ACCESS_TOKEN", "proxy-injected")
    req = urllib.request.Request(
        f"https://api.supabase.com/v1/projects/{ref}/database/query",
        data=json.dumps({"query": sql}).encode(),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            return json.loads(r.read().decode() or "[]")
    except urllib.error.HTTPError as e:
        sys.exit(f"FAIL {e.code} {e.read().decode()[:1500]}")


DATE_KEYS = ("drafteddate", "createddate", "sentdate", "approveddate", "converteddate", "issueddate", "closeddate",
             "markedpaiddate", "date")


def tidy(kind, r):
    """Files from Tim's PC export (app_export\\<company>\\*.jsonl) use Jobber's export columns: "-" for empty, dates
    like "Dec 03, 2026", requests keyed by "jobberid". Normalise them so sorting and re-runs work; connector rows pass through."""
    r = {k: v for k, v in r.items() if v not in ("-", "", None)}
    for k in DATE_KEYS:
        if isinstance(r.get(k), str):
            try:
                r[k] = datetime.strptime(r[k], "%b %d, %Y").strftime("%Y-%m-%dT12:00:00")
            except ValueError:
                pass
    if kind == "requests" and "jobberid" in r and "requestid" not in r:
        r["requestid"] = r["jobberid"]
    if "createdat" not in r:
        c = r.get("createddate") or r.get("drafteddate") or (r.get("issueddate") if kind == "invoices" else None) or r.get("date")
        if c:
            r["createdat"] = c
    return r


def lit(s):
    return "'" + s.replace("'", "''") + "'"


def main():
    argv = sys.argv[1:]
    window = None
    if "--window-from" in argv:
        i = argv.index("--window-from")
        window = argv[i + 1]
        del argv[i:i + 2]
    dry = "--dry-run" in argv
    args = [a for a in argv if not a.startswith("--")]
    if len(args) != 3:
        sys.exit(__doc__)
    ref, slug, folder = args

    rows = {}
    for k in KINDS:
        p = os.path.join(folder, f"{k}.jsonl")
        if os.path.exists(p):
            with open(p, encoding="utf-8") as f:
                rows[k] = [tidy(k, json.loads(line)) for line in f if line.strip()]
            # Oldest first, so an original quote is imported before its change orders and an invoice before its payment.
            when = lambda r: r.get("createdat") or r.get("issueddate") or r.get("date") or r.get("startat") or ""
            rows[k].sort(key=lambda r: (when(r) == "", when(r)))
    print("rows:", {k: len(v) for k, v in rows.items()})
    if dry or not rows:
        return

    who = ("select set_config('request.jwt.claim.sub', (select id::text from profiles where receives_owner_tasks and active "
           "order by created_at limit 1), true);")
    co = f"(select id from companies where slug = {lit(slug)})"
    totals = {}
    for k in KINDS:
        if not rows.get(k):
            continue
        batch = str(uuid.uuid4())
        for i in range(0, len(rows[k]), CHUNK):
            values = ",\n".join(
                f"({lit(batch)}, {co}, {lit(k)}, 'jobber-api', {lit(json.dumps(r, ensure_ascii=False))}::jsonb, "
                f"(select id from profiles where receives_owner_tasks and active order by created_at limit 1))"
                for r in rows[k][i:i + CHUNK])
            run(ref, f"insert into import_rows (batch, company_id, kind, file_name, row, created_by) values\n{values};")
        fn = "import_jobber_lines" if k == "quote_lines" else "import_jobber"
        res = run(ref, f"begin; {who} select {fn}({lit(batch)}) as r; commit;")
        out = next((x["r"] for x in res if isinstance(x, dict) and "r" in x), res)
        errs = run(ref, f"select message, count(*) n from import_rows where batch = {lit(batch)} and status = 'error' "
                        f"group by message order by n desc limit 8;")
        run(ref, f"insert into jobber_syncs (company_id, batch, window_from, result) values ({co}, {lit(batch)}, "
                 f"{lit(window) + '::timestamptz' if window else 'null'}, {lit(json.dumps({'kind': k, **(out if isinstance(out, dict) else {})}))}::jsonb);")
        totals[k] = out
        print(f"{k:9} {out}")
        for e in errs:
            print(f"          error x{e['n']}: {e['message']}")
    print("DONE", json.dumps(totals))


if __name__ == "__main__":
    main()
