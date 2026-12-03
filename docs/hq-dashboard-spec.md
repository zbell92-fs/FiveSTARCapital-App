# HQ dashboard, commission trackers, Sales Log and ops meeting: replacement spec

Source: the two Claude skills that run the current Jobber-based system, `trackers-refresh` (HQ dashboard refresh,
commission trackers, Sales tab, printed Sales Log) and `ops-meeting` (end-of-meeting follow-through, recap email,
"Send to Jobber now"). Read Dec 3, 2026. Tim asked that these skills guide the app (process answers round 1).

**Important limit of this source.** The skills describe the *process* and the *rules the build scripts encode*, but
most panel-level formulas, colors and layouts live in files published on the dashboard artifact itself and were not
read for this spec: `tools/reference.md.txt` (every page feature the build must keep, Planned site visits, Ready to close,
contract adjustments, charge backs, the Commissions tab), `tools/hub_shell.html.txt`, `tools/build_hub.py.txt`,
`tools/build_tracker.py.txt`, `tools/build_comm.py.txt`, `tools/missing_commissions.py.txt`, `tools/comm_tracker.html.txt`,
`tools/build_sales.py.txt`, `tools/mc_roster.json`, and on Tim's computer `API/tools/daily_brief.py`, `daily_tasks.py`,
`recap_html.py`, `ops_glue.py`. Where this spec says **(open)** the exact formula is in one of those files. Reading
`tools/reference.md.txt`, `tools/hub_shell.html.txt` and `tools/comm_tracker.html.txt` is the recommended next step
before building the screens.

Notation: "job key" = `Company-JobNumber` (e.g. `FiveSTAR-154`). In the app the key becomes `projects.id`, but
the company + number must still be shown. FiveSTAR is always listed first; FiveSTAR = green, Capital = gold.

---

## 0. The current system at a glance

| Piece | What it is today | App replacement |
|---|---|---|
| FiveSTAR Capital HQ (dashboard artifact) | The page everyone uses since Oct 29, 2026. Tabs: **Today, Jobs, Designs, Sales, Money, Commissions, Present meeting**, plus a **display board** (TV mode). Sidebar button **Send to Jobber now**. | Home / Reports / Meeting screens in the app, reading live Supabase data. |
| Company page (old Company Tracker) | Data template: `JOBS`, `OFFICE`, `CHANGES`, `COMM`, `AS_OF`. Rebuilt each morning; it is also "last run" for change detection. | Live queries + a nightly snapshot table for "since last run / since last week" deltas. |
| Sales page (old Sales Tracker) | The Sales tab; computes everything in the browser from `const DATA={...}`. | Sales screens from quotes / leads / payments tables. |
| My commissions (`ctrk/<user>`) | Each PM / salesperson / designer's private commission tracker inside the dashboard. Old separate trackers: Zachary Bell's (retired) and Ryan Driffill's (still in use until he is set up). | "My commissions" screen over `payouts` + per-person adjustments. |
| Printed Sales Log | Print view of the Sales tab's Sales log. | Print/PDF route. |
| Ops meeting | Present meeting tab, note boxes, action items, planned visits, Ready to close, End meeting & send recap; Wednesday 4:15 pm backup. | Meeting screen writing notes/tasks/visits directly; recap via Resend. |
| FiveSTAR Daily (Shamarie's daily email) | Built by `daily_brief.py`: subs, commissions and extra design payouts to pay. | `daily_reminders()` tasks + an office payouts screen (already partly built). |
| Schedule | Weekdays 7:45 am full run, then hourly at :45 until 4:45 pm Pacific. | Not needed: data is live. Keep a 7:45 snapshot for deltas. |

---

## 1. HQ dashboard panels

### 1.1 Headline numbers (Today tab, display board, recap tiles)

Known metrics (from the full-run report, the hourly line and the recap tiles):

| Metric | Definition (as described) | Grouping |
|---|---|---|
| Open jobs | Open main jobs, **change orders not counted** | Per company |
| Open change orders | Open CO jobs (`isco` true) | Per company |
| Designs | Open design jobs | Per company |
| Paid of total | Jobs/milestones paid vs. total contract **(open: exact ratio)** | Per company |
| Dollars in since last run | Client payments received since the previous 7:45 snapshot | Per company |
| Owed now | Sum owed now (sub payables + commissions due) **(open: whether it includes client AR)**; shown in every hourly line | Per company |
| New jobs / closed jobs | Jobs that appeared / closed since last run (`CHANGES`) | Per company |
| Closed since last week | `CHANGES.closed` (recap tile) | Both |
| Past due | Past-due count (recap tile) **(open: invoices or action items; likely invoices > due date)** | Both |
| Open invoices / over 30 days late | Count of open invoices, and those more than 30 days past due | Per company |

### 1.2 Jobs tab: per-job table and flag lists

Each open job row carries (from the `JOBS` data and job-note feed): company, job #, client, title shown **without the
PM initials** (`noIni`), PM, salesperson, subcontractor(s), contract total, cost, cost %, invoiced, paid, on-hold flag
and reason, latest Jobber notes. **Sort order (open)**; FiveSTAR before Capital.

Flag lists (each is a panel or filter; jobs **on hold are left out of every flag list** and shown once under "On hold"
with the reason and `holdOn` date):

| Flag | Rule |
|---|---|
| Cost over 60% | job cost / contract price > 60% (the sales dock threshold). App's `project_cost_summary` also uses 52 / 61 for CO tiers. |
| Cost differs from contract | Job cost ≠ the sum of the signed sub contract(s); closed today by one "Contract Adjustment" expense (see 5.6). |
| No cost entered | Open job with $0 cost |
| No subcontractor | Open job with no sub assigned |
| Sub contract not signed | Sub contract exists but unsigned |
| First visit not titled "Job Walk" | The first scheduled visit on a job must be the Job Walk |
| Needs update | Count of jobs needing an update **(open: rule, likely no note/visit activity in N days)** |
| Unsigned change order quotes | CO quotes still awaiting signature |
| Charge backs / client credits with no sub charge back | A client credit or charge back on the job without a matching back-charge to the sub (CLAUDE.md: sub damage is back-charged) |
| Planned visits waiting | Visits planned in the meeting not yet created |
| Ready to close | Jobs marked ready, and any the last run could not close |
| Commission not logged | Open job with no sales/PM commission recorded |

System fix-list items: the dashboard generates action items with ids starting `mon-` and `sub-` (a monitoring fix list
and a sub fix list). They are never pushed as tasks and never in the recap. **(open: exact list.)** In the app these
should be computed checks, not stored tasks.

**Job notes feed (`jnotes`)**: for every open main job and design (not COs), the Jobber notes of the last 30 days:
job notes plus notes on the linked quote and request, newest first, up to 8, skipping notes that start "Ops meeting"
(those are the meeting notes copied in). Stored as `{notes: [...], readOn: "<Mon D>"}`. In the app this is just the
project activity feed.

### 1.3 Designs tab

Open design jobs per company with designer (from the job's Salesperson field, else visits, else Subcontractor field),
salesperson (from the quote's Salesperson), concept / final payment status. **(open: columns.)** Also "design sold with no
build quote" appears on the Sales call list (1.6).

### 1.4 Money tab

- **Sub payables**: per sub contract, its payment schedule steps (label + amount) with paid ticks **kept by position**;
  "new on Sub payables this run" count. If the schedule does not add up to the contract (nearly always a later Contract
  Increase), a stand-in step "Contract increase, not in the schedule on the tracker yet" is added so owed matches the contract.
- **Office lists** (for the office employee):
  - *Invoices to draft*: company, job #, client, title, amount not invoiced yet. Flag likely duplicates (same client,
    title and total, or two jobs from one quote), credits, and jobs with no title.
  - *Payment schedules to write*: open-job main sub contracts with no payment steps, and those whose schedule does not
    add up to the contract: company, sub quote #, sub, client, contract amount.
- Collections behind it: `paid` (paid ticks), `recv` (received ticks) **(open: exact meaning)**, `xpay` (extra design
  payouts already listed to Shamarie, key `<Company>-<Invoice #>`), `history`, `todoDays`.

In the app: milestone invoicing removes "invoices to draft"; sub contracts must carry their own payment schedule
(steps, with change-order increases added as steps) so the second list disappears.

### 1.5 Commissions tab (PIN-locked)

- Locked behind a PIN (page holds only a hash). App equivalent: role-based access (admins only) instead of a PIN.
- One line per commission (job x person x type: sales S, PM P, designer D, change order C), with the amount **logged as
  a Jobber expense**, and payment ticks per milestone (`comm` collection; ticks are a date or "Y").
- Report items: new lines, lines with no name, open jobs with no commission logged, adjustments waiting to go into
  Jobber, line ids gone since last run (when a name changes, the tick document is copied to the new id).
- Two-way sync with personal trackers (section 2.5).

### 1.6 Sales tab (also the source of the printed Sales Log)

Filters: company buttons **FiveSTAR, Capital, Both companies** (in that order; opens on Both); period = all time, this month,
last month, 30 days, 90 days, custom. "Both companies" combines Overview, This week, Salespeople, Lead sources and Leads;
Call list, Open quotes and Drafts show a FiveSTAR section then a Capital section; the Call list task list shows once.

Views:

| View | Contents |
|---|---|
| Overview | Totals; sold by month; company comparison; largest open quotes the client has viewed |
| This week | Last 7 days vs. the 7 before; by salesperson; signed this week; plain-text summary with Copy button |
| Call list | Per salesperson, four groups: (1) viewed and not signed, sent in last 30 days; (2) never opened; (3) going cold: viewed, sent > 30 days ago; (4) design sold with no build quote. Row: client, phone, quote, age, **Called** tick (clears after a week), **Make task** button. Quotes sent ≥ 45 days ago (sold designs: days since sold) get a **red age and pink row**; "Only 45+ days old" filter. Every column sortable. Task list below. |
| Salespeople | Monthly targets; then leads, quoted, sold, Estimates $ and Designs $ split, close rate, average new sale, days to close, open, collected. Click a name to list their quotes. |
| Open quotes | Age, and whether the client viewed it |
| Drafts | Quotes not sent yet and how long they sat; **> 7 days flagged**; tab shows a count |
| Lead sources | Per combined source, with a Requests column |
| Leads | Lead-to-sale funnel; requests needing action; upcoming assessments |
| Sales log | See section 3 |

Rules (from `build_sales.py`):
- Company from the account. "Timothy Bell" = "Tim Bell".
- Groups: Salespeople = Mark Chester, Erik Peri, Ed Benner, TJ Gagnier, Tim Johnson, Ron Singh, Tim Bell. Project
  Managers = Zachary Bell, Scott Armstrong, Ryan Driffill, Cory Littleton. Office = Shamarie Tong. Others = "Other".
- A quote to a client carrying a CCL license tag is a **sub contract** (company cost): never a sale, never in the pipeline.
  (App: sub contracts are their own table, so this rule falls away.)
- Quote type: **Other** if title has reimbursement / charge back / warranty / Pottery World; **Design** if title has
  "design"; **Change order** if sold by a PM or title has C/O or "change order"; else **New sale** ("Estimates").
  "Test Quote..." dropped.
- **Sold** = Approved or Converted, dated by approval date. **Open** = Awaiting response or Changes requested.
  **Archived** = lost. Drafts are not counted as quoted.
- **Close rate** = signed / (estimates + designs drafted in the period); change orders excluded.
- Lead source merges: Chat + Online Chat; Google Search + Google; Referral (Client) + Referral; Existing + Previous Client
  = Past Client; both company websites = Company Website; Cal Expo entries = Home Show; direct mail entries = Direct Mail;
  blank = "Not recorded".
- Collected $ = invoices on the job joined by company + quote # -> job -> invoices.
- A request's rep = salesperson on its assessment (sub contacts ignored), else the linked quote's salesperson. A lead is
  sold when a linked quote was signed.
- Phone numbers only for call-list quotes (open quotes, sold designs); no client emails.
- **Show commission** toggle (off by default, PIN-locked): adds the sales commission logged on the job (`lc`); a sale with no
  job yet is estimated at 8% (Erik 9%, **Tim Johnson 5%**, Mark Chester 0, designs 20%) and marked "est"; "Not logged" when no
  sales commission expense; "rate $X" when the logged amount differs from the rate. Earned, not paid. CO payouts not shown.
- Stored state: `tasks` (owner, text, due, done, doneOn, created; qid / co / client when made from a quote), `calls`
  (id `Company-QuoteNumber`, field `on`), `targets` (per salesperson `name`, `monthly`).

### 1.7 Present meeting tab and display board

See section 4. The display board is a read-only TV view of the headline numbers **(open: layout)**.

### 1.8 Visibility conflict to decide

The dashboard is one shared page: everyone sees every salesperson and both companies (commission amounts behind a PIN).
CLAUDE.md says salespeople see only their own clients/leads/jobs and the app shell is either/or by company. The app
should keep "Both companies" and all-salespeople views **for admins only** (Mark wants all the information; a combined view
"maybe, decided later").

---

## 2. Commission trackers (My commissions)

### 2.1 Who

- **Zachary Bell** - project manager (both companies), initials ZB. He "owns the rules" for the trackers and set up the ops
  meeting. His tracker also holds a **`bell` ledger: his Bell Landscape ledger** (a separate business of his) - surprising; the
  app should not carry it (confirm with Tim).
- **Ryan Driffill** - project manager, initials RD. Still on his old separate tracker until set up in the dashboard.
- Others with trackers come from `tools/mc_roster.json` (roles P = PM, S = salesperson, D = designer). **Never** Tim Johnson,
  Mark Chester or Cory Littleton. Scott Armstrong (PM, SA) has a slug (`scott`) but is synced by hand.

### 2.2 Per-job document fields (keep these concepts)

`company, type (S/P/D/C), client, title, created, closed, total (contract), cost, num (job #), inv1, inv2, pay1, pay2,
rate, m1, m2, mb, ck*, am*, note, src, hidden, ofc, hq`

Interpretation: `inv1/inv2` and `pay1/pay2` = the invoices/payments that trigger milestone 1 and 2; `m1, m2, mb` =
milestone amounts (PM: 1.75% / 1.75% / 1% bonus; CO: 10% then 5% bonus); `ck*` = paid marks per milestone (a date or "Y");
`am*` = amount overrides; `rate` = rate override; `note` = free note; `hidden` = hidden job; `src` = where the line came from;
`ofc` = record of paid marks filled from office ticks (once each); `hq` = record of marks pushed to the dashboard (once each).

### 2.3 Rules computed

| Commission | Rule |
|---|---|
| PM on main job | 4.5% of contract = 1.75% (start) / 1.75% (completion) / 1% bonus (closing). Job with no PM: skipped. |
| Change order (Zachary, Ryan) | % of CO price by CO cost %: < 52% -> 15% (10% then 5% bonus); 52-61% -> 10%; > 61% -> none |
| Change order (Scott Armstrong) | 25% (20 then 5) / 20% (same tiers) |
| Sales on main job | 8% (Erik Peri 9%, Mark Chester none), half at start, half at completion |
| Design | Salesperson 20% (quote's Salesperson), designer 60% (job's Salesperson field, else visits); half at concept, half at final |
| Additional design invoice | Not a job commission: designer 60% of the invoice **before tax**, after the client pays; paid by Shamarie (listed in her daily) |
| Skipped | Credits and $0 jobs; Pottery World; the Lafave job and its CO; **COs with no cost or cost under 20%**; jobs with no PM; quoters with no rate |

### 2.4 Paid vs. owed

- **Earned/due**: a milestone becomes due when its trigger payment arrives (start payment, completion payment, closing).
  "Payments now due" is reported each run.
- **Paid**: a milestone is paid when its `ck` mark is set. Marks come from (a) the person themselves, or (b) the office's
  payment ticks on the dashboard Commissions tab, copied into a **blank** mark once (recorded in `ofc`).
- Reverse sync: a person's paid mark on a PM line fills a blank tick on the dashboard once (recorded in `hq`), so a tick the
  office cleared stays cleared.
- Automation never sets, changes or clears paid marks, amount/rate overrides, notes or hidden flags; a person's edit always wins.
- **Owed** = due milestones without a paid mark. Totals: per job, and tracker totals of earned / paid / owed **(open: exact
  total rows in `comm_tracker.html`)**.
- Clawbacks: not automatic in the skills; reductions are made by people after the system enters the default amount.

### 2.5 Manual inputs

Paid marks, amount overrides (`am*`), rate overrides, notes, hidden jobs, and for Zachary the Bell ledger. Expenses: commission
amounts were entered as Jobber job expenses (accounting code, reimbursed to the person). In the app these become `payouts` rows
plus a per-payout **adjustment with note** (the clawback/override mechanism) and a personal "mark received" flag.

### 2.6 Privacy

Commission and payout amounts go only to the person (their own) and Tim, plus Shamarie for paying (her daily lists subs,
commissions and extra design payouts to pay). Never in the recap or any other shared message.

---

## 3. Printed Sales Log

- Opened from Sales tab -> Sales log -> **Printable version**; follows the company, period, type and search filters.
- Title: `{Company} Landscape Sales Log mm/dd/yyyy - mm/dd/yyyy`.
- Grouping: company, then role (Salespeople, Project Managers), then person. Each company's Salespeople and Project Managers
  sections start on their **own page** with the company total repeated.
- For salespeople, each person's **Estimates** and **Designs** are listed separately with their own subtotals; the group ends with
  all-salespeople Estimates and Designs totals. Person totals and group totals.
- Rows: the sold quotes (date sold, client, quote/job title, type, amount) **(open: exact column set)**.
- FiveSTAR first, FiveSTAR green, Capital gold. **No commission is ever printed.** Light, white background.

---

## 4. Ops meeting workflow

### 4.1 Cadence

Weekly operations meeting (Wednesday). Started from **End meeting & send recap** on the last screen of Present meeting (any
weekday). Backup run **Wednesdays 4:15 pm Pacific**: if the recap already went out (or started) today, stop. At most **one
recap per day**. A **Send to Jobber now** button pushes tasks/visits mid-week without notes or email.

### 4.2 Agenda / what is reviewed (Present meeting)

Per job, grouped by project manager: the job's numbers and flags (section 1.2), the latest notes, and the meeting inputs below.
**(open: exact screen order in `hub_shell.html`.)**

Meeting inputs (stored state):

| Collection | Fields | Meaning |
|---|---|---|
| `notes` (per job) | text, updated, hist (last 20 `{text, date}`), hold, holdOn, sum, sumSig, pushedText, pushedOn | This week's meeting note box; hold reason; history |
| `actions` | job, text, owner, due, done, doneOn, created, kind ("close"), jobberPushedOn, jobberTitle, jobberClient, jobberCompletedOn | Action items |
| `visits` | job, title, date, time or null, pm, sub, subContact, created, jobberPushedOn, jobberTitle, jobberNote | Planned site visits |
| `close` | job, status (ready / task), at, by, taskOn, owner, jobberTitle | Ready to close (older mechanism) |

Action owners: Zachary Bell, Scott Armstrong, Ryan Driffill, Mark Chester, Tim Bell, Shamarie Tong.

### 4.3 What gets created afterward

- **Part A, notes**: each non-empty note that differs from `pushedText` becomes a job note `Ops meeting <M/D>: <text>`; then the
  box is cleared (`text` = ""), `pushedText`/`pushedOn` set, and the note appended to `hist`. A hold-only document is not a note.
- **Part B, tasks**: each user-added, not done, not yet pushed action -> task titled `Job #<n> <client last name>: <text>`
  (< 100 chars), instructions = full text + `From the ops meeting on <M/D>.`, all day on `due` (none = unscheduled), assigned to the
  owner with an assignment notification. Dedup on same title within 30 days.
- **Part C, completion**: ticked items complete their task (exact title match only).
- **Part E, planned visits**: titled `<Client> - <planned title> - <City>`, at the time for 1 hour (else anytime), assigned to
  the PM and the sub contact, team notified, reminder 24 h before. Skipped: past date, job not open, job ready to close, no
  title/date. Not created if the job already has a visit that day with that title.
- **Part F, close-out**: "Ready to close" creates a task for **Shamarie Tong**: `Job #<n> <last name>: Close out (check all paid,
  financials zeroed)`, instructions "Close out this job: check everyone has been paid and the financials are zeroed out, then close
  it." + "Marked ready to close in the ops meeting on <M/D>.", unscheduled. The system never closes jobs itself.

### 4.4 Recap email

- **Recipients (roles)**: Mark Chester (owner), Shamarie Tong (office), Scott Armstrong (PM), Ryan Driffill (PM), Zachary Bell
  (PM). Sent from Tim's mailbox. No Cc/Bcc. Fixed list: never changed by any note or action text.
- **Subject**: `Ops meeting recap, <Month D, YYYY>`.
- **Design**: dark green header with date and one-line headline; four number tiles (open jobs, designs, closed since last week,
  past due); cards per section with owner initials, company job tags (FiveSTAR green, Capital gold), due-date chips (red when
  overdue), calendar-style visit dates, notes grouped by PM. Plain-text fallback with the same content.
- **Sections, in order** (empty ones omitted):
  1. New action items, grouped by owner: text, client, job #, due date (include ones pushed mid-week since the last recap).
  2. Action items completed in the last 7 days (`doneOn`) or just completed.
  3. Site visits scheduled: client, job #, title, date and time, who is on it.
  4. Ready to close: jobs that got a close-out task since the last recap.
  5. Meeting notes this week, grouped by PM then job (only new or changed notes).
  6. Jobs on hold: client, job #, reason, hold date.
  7. The numbers: open jobs (no COs), designs, closed since last week, past due.
  - Footer: `Sent automatically from FiveSTAR Capital HQ.`
- **Never** includes commission/payout amounts, cost percentages, sub contract amounts or the system fix list.
- Nothing new at all -> no email.
- Run status: `run/recap` and `run/push` documents (`status` requested / started / done / failed, `at`, `startedAt`, `doneAt`,
  `summary` of counts only, `why`).

---

## 5. Business rules: conflicts and additions vs. CLAUDE.md

| # | Topic | Skill says | App rule | Action |
|---|---|---|---|---|
| 5.1 | CO tiers | < 52% 15% (10+5), 52-61% 10%, > 61% none; Scott 25 (20+5) / 20 | Same | Matches. |
| 5.2 | CO skip rule | **COs with no cost or cost under 20% are skipped** (treated as missing data) | Not in app | Add a "cost looks incomplete" guard: no automatic CO commission when CO cost is 0 or < 20% of price; flag instead. |
| 5.3 | Sales split | 8% half at **start** and half at completion; no thirds rule, no 60% dock in the script | Half at first non-deposit payment / completion; > $50k thirds; docked when cost > 60% | App rules are newer and confirmed; trackers simply never encoded thirds or docking. |
| 5.4 | Sales rates | Erik 9%, Mark 0, **Tim Johnson 5%** (former) | Erik 9%, Mark 0 | Import Tim Johnson's historical rate as 5% for Jobber history. |
| 5.5 | PM | 4.5% = 1.75 / 1.75 / 1 "bonus" | 1.75 start / 1.75 final / 1% closing signatures | Same; "bonus" = closing 1%. No PM -> no PM commission. |
| 5.6 | Job cost | Job cost is forced to equal the **signed sub contract total** with a "Contract Adjustment" (can be negative); several subs summed; Tim approves sub contracts | Sub contracts built from price-book cost at sale | Job cost = sum of signed sub contracts (+ COs) automatically; show "cost differs from contract" only for imported history. |
| 5.7 | Commission timing | Default commissions entered on every open job at once, "without asking; later changes are reductions made by people" | Payouts queued when payments settle | Show expected commission per job from the start (projected), queue payable at triggers. Reductions = adjustments with note. |
| 5.8 | Designs | Sales 20% from quote's salesperson; designer 60% from job's Salesperson field, else visits; halves at concept/final | Same | Matches. Designer is paid even if the client doesn't build. |
| 5.9 | Extra design | 60% before tax after client pays; designer writes the invoice titled `<Client> - Additional Design - <date> - <initials>` | Same | Matches. Planting plan ($350) is pulled (`PLANT.json`) but its rule is not described in the skills. |
| 5.10 | Skipped jobs | Pottery World, the Lafave job and CO, credits, $0 | - | Add a per-project "no commission" flag with reason for these. |
| 5.11 | Close-out | Ready to close -> task for Shamarie (all paid, financials zeroed) | Owner hand-offs to Tim only | Consistent: close-out is office work, goes to `office_task_recipients()`. |
| 5.12 | Job Walk | First visit on every job must be titled "Job Walk" | Not in app | Add as a schedule check / default first visit type. |
| 5.13 | Charge backs | Client credits/charge backs need a matching sub charge back | Sub damage back-charged | Add a check. |
| 5.14 | Close rate | COs excluded; drafts not counted as quoted | - | Adopt. |
| 5.15 | Quote aging | Call list: 30 days cold, 45+ red; drafts > 7 days flagged | Priced 30 days, dead after 90 | Use 30 / 45 / 90 thresholds together. |
| 5.16 | Visibility | All sales data shared; commissions PIN | Salespeople see own only; either/or company shell | Admin-only combined views (1.8). |
| 5.17 | Naming | Tim's title nomenclature (below) | - | Generate display titles automatically. |

Title nomenclature (Tim, Oct 22, 2026): Requests `IC - <City> - <Initials>`; Quotes `<First Last> - <Location> - Quote` /
`- Design` / `<First Last> - Change Order <#>`; Jobs `<First Last> - <Location> - Job - <PM initials>`, COs
`<First Last> - Change Order <#> - Job - <PM initials>`, Designs `<First Last> - <Location> - Design - <Designer initials>`;
Visits `<First Last> - <Visit reason> - <City>`; Sub quotes `<Sub> - <First Last> - <Location> - Quote`. Initials: PMs ZB, SA,
RD; designers PL Paul Little, AM Alex Medeiros, MG Maddy Garner, MM Michael Messina, LC Lyle Campbell, LB Lynn Bristol,
CW Clayton Winter, SP Shawn Pegg, KM Kent Malonson, MR Marshall Rullman.

---

## 6. Manual inputs and stored state the app must hold

| Today (dashboard DB / files) | App table / column (proposed) |
|---|---|
| `notes` per job: meeting note, history, hold + holdOn | `meeting_notes` (project, meeting date, text, author) + `projects.hold_reason`, `hold_since` |
| `actions` (owner, due, done, kind close) | `tasks` (source = 'ops_meeting', kind 'close_out') |
| `visits` planned | `schedule_items` / visits (title, date, time, PM, sub contact, reminder) |
| `close` ready marks | task kind close_out + `projects.ready_to_close_at` |
| `comm` office payment ticks per commission milestone | `payouts.status` / `paid_at` |
| `paid`, `recv` ticks | `payouts` paid; client payments received **(confirm `recv`)** |
| `ctrk/<user>/jobs` personal marks, overrides, notes, hidden | `payout_adjustments` (amount, note, by), `payouts.received_ack_at`, per-user `hidden_projects` |
| `xpay` extra design payouts listed | `payouts` for additional design (source_key) |
| `history`, `todoDays`, `CHANGES` (last run) | `dashboard_snapshots` (daily metrics per company) for "since last run / last week" |
| `jnotes` | project activity feed (native) |
| `tasks`, `calls` (Called tick, clears after 7 days), `targets` (monthly per salesperson) | `tasks`, `quote_calls` (quote, called_at, by), `sales_targets` (person, company, month, amount) |
| `run/recap`, `run/push` | `meeting_runs` (status, started/done, summary, why) |
| `exp_rows.json`, `commissions.json` (logged commissions per job: S/P/D/C) | `payouts` (native) |
| `mc_roster.json` (who has a tracker, role) | `profiles` roles |
| Payment schedule steps per sub contract (label, amount, paid by position) | `sub_contract_steps` |
| `steps.json` (manual sub payment steps) | same |
| Per-person rates (Erik 9, Mark 0, Tim Johnson 5, Scott CO 25/20) | already per-person settings |
| No-commission jobs (Pottery World, Lafave) | `projects.no_commission_reason` |
| Recap recipient list (5 people, fixed) | `recap_recipients` setting (admin-edited) |
| Commission PIN | replaced by role access |
