---
name: jobber-sync
description: Weekly (Friday) refresh of the FiveStarCapital app's live database from Jobber through the Jobber connector, for FiveSTAR and Capital, while the app runs side by side with Jobber. Use for the Friday scheduled run, or when Tim asks to load, refresh, sync or bring over Jobber data, clients, quotes, jobs, invoices or leads into the app.
---

# Jobber → app sync (weekly, Fridays)

Keeps the live app (https://fivestarcapital.vercel.app, Supabase `vthbsuwaeapizefqipjp`) current with Jobber until cutover.
Jobber is **read-only** here: never create, update or archive anything in Jobber. Everything lands in the app through
`import_jobber()` (migrations `20261207000400`, `000800`, `001800`), which:
- keys every record by its Jobber number (re-running never doubles anything),
- refreshes records it imported before (quote approved/archived, invoice paid, change order signed, lead converted),
  only on projects with `projects.imported = true`, and status only moves forward,
- never touches projects made in the app, never creates tasks, payouts or follow-ups (side-effect triggers are paused).

## Which company

The Jobber connector reaches ONE Jobber account at a time. Check which by searching clients for a known client:
`Lisa York` (Fair Oaks) = **FiveSTAR** (`fivestar`). Capital is a separate Jobber account (`capital`); load it only when the
connector is signed in to Capital (Tim switches it in claude.ai connector settings). Never load one company's Jobber data
under the other company's slug. If only FiveSTAR is reachable, sync FiveSTAR and say Capital was skipped and why.

## Tim's PC: the "Jobber API" folder (Capital, and FiveSTAR too)

Tim's own Jobber API app reaches BOTH companies. Its exports for this app land on his PC in the "Jobber API" folder,
which this session reaches through Remote Control (`list_computer_folders`, then `request_computer_folder` for
"Jobber API"). Treat the folder as read-only and never open `tokens_*.json`.
1. Read `app_export\STATUS.json` first: it says when the data was pulled and which files and counts are there.
   If the pull is older than this week's window, say so in the report (the data is still loaded).
2. Then read the JSON-lines files it lists, e.g. `app_export\capital\quotes.jsonl`, `jobs.jsonl`, `invoices.jsonl`,
   `payments.jsonl`, `requests.jsonl` (same keys as Jobber's export columns, normalised; import_jobber reads them as is),
   copy them into `$SCRATCH/jobber/<slug>/` and load with `scripts/jobber-load.py` as below.
3. The folder refreshes itself on Tim's PC (every 2 hours, 7:20 AM-7:20 PM), so every read picks up fresh data.
   Those files use Jobber's export columns ("-" for empty, "Dec 03, 2026" dates); jobber-load.py tidies them itself.
   Fallback when the folder is not offered: Tim drags `app_export\capital_jsonl_<date>.zip` into the chat (Dec 8 first load came that way).
If the folder is not offered (PC off, Remote Control not running), use the Jobber connector for the company it reaches
and report that the other company was skipped because the PC was not reachable.

## Company keys (do not undo)

Both Jobber accounts number quotes, jobs and invoices from 1. FiveSTAR keeps plain keys (`quote:375`); every other company's
keys carry its slug (`capital:quote:375`, migration 20261207002100). The first Capital load (before that) refreshed FiveSTAR
records with the same numbers; scripts/repair-jobber-collision.sql fixed it and FiveSTAR was reloaded from its own rows.

## Window

Look up the last sync: `select max(ran_at) from jobber_syncs where company_id = (select id from companies where slug = '<slug>')`
(run with `python3 scripts/supabase-sql.py vthbsuwaeapizefqipjp <file.sql>`).
- **No row → first load**: pull ALL history (every page of every kind, clients included).
- **Otherwise → weekly**: `WINDOW` = last sync minus 2 days. Pull:
  - requests: `dateRange.after` = 120 days ago (catches status changes on recent leads)
  - quotes: `dateRange.after` = 120 days ago, plus every quote with status `awaiting_response`, `changes_requested` or `draft` (any age)
  - jobs: `sort: updatedAt`, descending, page until `updatedAt` < WINDOW
  - invoices: created since 120 days ago (`sort: createdAt`), plus status `awaiting_payment`, `sent_not_due`, `past_due` (any age)
  - clients: skip (new clients arrive with their requests and quotes)

## Pull (Jobber connector, read-only)

Big pages may come back as a saved file instead of inline: read that file with a short Python script rather than retyping it. Use the largest page size (`limit` 100 for clients/quotes, 50 for the rest) and follow `pageInfo.endCursor`. Big pulls
fill context fast: run one subagent per kind (or per range of pages) and have each write its own file. Write JSON lines
(one record per line, `ensure_ascii` off is fine) into `$SCRATCH/jobber/<slug>/<kind>.jsonl` with exactly these keys
(drop empty ones; money in dollars as Jobber gives it; timestamps exactly as Jobber gives them, ISO with `Z`):

| file | keys (Jobber field) |
|---|---|
| clients.jsonl | `clientid` (id), `name`, `email`, `phone`, `street1`, `city`, `postalcode` (billingAddress), `createdat` |
| requests.jsonl | `requestid` (id), `clientid`, `clientname`, `phone`, `email` (client), `property` ("street1, city"), `title`, `source`, `status`, `createdat` |
| quotes.jsonl | `quotenumber`, `clientname`, `title`, `status`, `total`, `createdat`, `sentat`, `approvedat` |
| jobs.jsonl | `jobnumber`, `clientname`, `title`, `status`, `startat`, `completedat` |
| invoices.jsonl | `invoicenumber`, `clientname`, `subject`, `status`, `total`, `issueddate` |
| payments.jsonl | one per invoice with `paid` > 0: `paymentid` = `"invoice-<invoiceNumber>"`, `invoicenumber`, `clientname`, `amount` (= paid), `date` (= invoice updatedAt). ALSO one per invoice with status `paid` but `paid` = 0 (deposits taken on the quote, change orders): `amount` = total, `date` = issueddate |
| quote_lines.jsonl | one per quote that still shows a single "Jobber quote #n" line (query below): `quotenumber`, `total` (amounts.total), `lines` = get_quote `lineItems` as returned (`name`, `description`, `quantity`, `unitPrice`, `totalPrice`, `optional`, `textOnly`, `sortOrder`), plus `salesperson` = get_quote `salesperson.name` (fills an EMPTY project salesperson; search_quotes has no salesperson, so new quotes need this). Needs Jobber's encoded quote id: map quoteNumber -> id from search_quotes pages |

Notes: clients whose name contains `CCL#` are subcontractors (the importer files them as subs; their quotes are kept as
history only). Change orders, designs and warranty quotes are recognised from the title by the importer. Payment dates
are approximate (Jobber's API has no payment list here); the note on each says "Imported from Jobber".

Which quotes need line items (each is filled once; app edits afterwards are never overwritten):
`select regexp_replace(q.jobber_id, '^.*quote:', '') from quotes q join projects p on p.id = q.project_id join companies c on c.id = p.company_id
 where c.slug = '<slug>' and p.imported and exists (select 1 from quote_lines l where l.quote_id = q.id and l.description like 'Jobber quote #%')`
(plus the same on change_orders / change_order_lines). On a weekly run that is only the new quotes. Capital's line items come
from Tim's PC export once it writes `app_export\capital\quote_lines.jsonl`.

## Load

```bash
python3 scripts/jobber-load.py vthbsuwaeapizefqipjp <slug> "$SCRATCH/jobber/<slug>" --window-from <WINDOW or omit on first load>
```
Add `--dry-run` first to see row counts. It loads kinds in order (clients, requests, quotes, jobs, invoices, payments),
prints done / skipped / errors per kind with the top error messages, and records each run in `jobber_syncs`.

Expected errors, not failures: "Change order #… has no project for this client yet" (the original quote is older than the
pull window or under another client name), "No project found for job/invoice" (same reason). On a weekly run, if one
client has several of these, pull that client's quotes (`clientId` filter) and load again.

## Check and report

- Spot-check one recently approved quote and one recently paid invoice in the app (or with SQL on `projects` /
  `payment_milestones` where `jobber_id` = `quote:<n>` / `invoice:<n>`).
- Report to Tim in a few lines: company, window, new / refreshed / skipped / errors per kind, anything that needs him
  (Capital not connected, Jobber connector signed out, repeated errors). Keep client names out of anything sent outside
  the app; never put Tim's email in external requests.
- If the Jobber connector is missing or signed out, stop and tell Tim to reconnect it in claude.ai connector settings.

## Scheduled run

A scheduled task "Jobber → app weekly sync" runs this skill every Friday afternoon (Pacific) in a fresh cloud session
with the Jobber connector. To change it, use the scheduled task tools (update the schedule or prompt in place).
