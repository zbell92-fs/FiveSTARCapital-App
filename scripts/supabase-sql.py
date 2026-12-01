#!/usr/bin/env python3
"""Run SQL files against the Supabase project through the Management API.
Usage: scripts/supabase-sql.py PROJECT_REF file1.sql [file2.sql ...]
The access token is added by the session's network proxy (or set SUPABASE_ACCESS_TOKEN locally)."""
import json, os, sys, urllib.request

ref, files = sys.argv[1], sys.argv[2:]
token = os.environ.get("SUPABASE_ACCESS_TOKEN", "proxy-injected")
for f in files:
    sql = open(f, encoding="utf-8").read()
    req = urllib.request.Request(
        f"https://api.supabase.com/v1/projects/{ref}/database/query",
        data=json.dumps({"query": sql}).encode(),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            body = r.read().decode()
            print(f"OK   {f}" + (f"  -> {body[:300]}" if body.strip() not in ("[]", "") else ""))
    except urllib.error.HTTPError as e:
        print(f"FAIL {f}: {e.code} {e.read().decode()[:1000]}")
        sys.exit(1)
