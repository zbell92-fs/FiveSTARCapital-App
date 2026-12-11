# FiveStarCapital App

Internal app replacing Jobber + DocuSign for **FiveSTAR Landscape** and **Capital Landscape**
(two design-build-finance landscape GCs; 100% of field work is subcontracted).
Owner of this project: Tim Bell (General Manager). Being built as a personal project, whole app first,
then run side by side with Jobber before cutover.

Planning docs (source of truth for business rules):
- Process notes: https://claude.ai/artifact/7c1M99joZs97JwakiJnhXv
- Build plan: https://claude.ai/artifact/LxizxtZsXaYJqRUbCdakPz

## Layout
- `packages/core` — pure TypeScript business rules (money in cents, margins, change order commission
  tiers, sales/PM/design payouts, sub contract generation, project ledger). Vitest tests.
- `supabase/migrations` — Postgres schema + row-level security (Supabase-compatible).
- `supabase/seed.sql` — the two real companies, the team, and SAMPLE project data.
- `supabase/test` — auth shim for plain Postgres + `checks.sql` assertions.
- `app` — Expo (React Native + web) app. Signs in with Supabase (email + password) and loads live data
  (`app/src/data.ts`); "Look around with sample data" uses `app/src/sampleData.ts`.

## Commands
- `npm test` (root) — core business-rule tests
- `npm run typecheck` (root) — core typecheck; `npx tsc --noEmit` in `app/`
- `scripts/test-db.sh` — schema + seed + DB checks on a throwaway local Postgres 16
- In `app/`: `EXPO_OFFLINE=1 npx expo export --platform web` builds the web app;
  `EXPO_OFFLINE=1 npx expo install <pkg>` adds SDK-compatible packages (api.expo.dev is blocked in cloud sessions)

## Rules that must not drift (confirmed by Tim)
- Money is integer cents everywhere.
- Change order commission is a % of CO PRICE: cost < 52% → 15% (10% when paid + 5% month-end bonus);
  52–62% inclusive → 10%; > 62% → none. Scott Armstrong: 25% (20 + 5) / 20%. Rates are per-person settings.
- PMs approve change orders; Tim is flagged on > 62% cost and on internal (absorbed) COs.
- Owner hand-offs (assign PM & sub, flagged CO reviews, warranty after 90 days) go ONLY to profiles with
  receives_owner_tasks = true (Tim), not all admins. Shamarie handles payout final approval, not these.
- Sales: 8% (Erik Peri 9%, Mark Chester 0) — half at first non-deposit payment, half at completion;
  jobs > $50k in thirds (first non-deposit / midpoint milestone / completion). Docked by an admin-set %
  when job cost > 60%.
- PM: 4.5% = 1.75% start payment / 1.75% final payment / 1% closing signatures.
- Designs: designer 60%, salesperson 20%, half at concept / half at final. Additional design invoice:
  designer 60% pre-tax after paid. Planting plan: $350 flat to designer.
- Sub contracts are built from sold quote lines at price-book COST. Subs never see client price;
  clients never see cost. Unsigned sub = no payment (enforced by DB trigger).
- Payout flow: PM okays → Shamarie final approval → check (Tim signs) or ACH.
- Clawbacks are manual (Tim/Shamarie) and require a note.
- Invoices are due as soon as the work is completed (no net-30): past due = unpaid after the completion day, invoiced or not
  (hq_summary invoices_past_due / not_invoiced; Invoices page).
- CSLB deposit: 10% of contract, max $1,000. Client signs, then company countersigns.
- Warranty: 90 days softscape, 1 year hardscape/underground; PM owns first 90 days, then Tim.
- Salespeople, PMs, designers and subs are independent contractors: no hour tracking.
- Salespeople by company: Capital = Erik Peri; FiveSTAR = Ed Benner, Ron Singh, TJ Gagnier;
  Tim Bell and Mark Chester sell for both. Former (not active): Tim Johnson, Cory Littleton.
- From the Dec 2026 questionnaire (docs/process-answers-round1.md):
  FiveSTAR and Capital COMPETE: a homeowner who contacts both gets a salesperson from each, and salespeople see only
  their own clients, leads and jobs. Mark sells for both, so watch for double-booking. Projects never move between companies.
  Quotes are priced for 30 days and are dead after 90. Repeat clients go back to their previous salesperson.
  Design is 3 meetings (preliminary, revision, final); later changes are billed at a 2-hour minimum; the client owns the design
  after the final payment; 100% of the design fee is credited toward the install; the designer is paid whether or not the client builds.
  Salespeople discount freely as long as job cost stays at or under 60%. Financing is applied for by the client with no dealer fee.
  No allowances. Permit and HOA fees belong to the client (rebilled if the company pays them). Dump fees and heavy equipment are line items.
  Subs buy materials and receive deliveries. The PM calls 811. Subs may get money up front at the company's discretion.
  Sub damage is back-charged to the sub. Subs warranty their work back to the company. Every change order touching a sub's
  scope needs that sub's sign-off. PMs may price change orders off the price book (cost can be the sub's agreed lower number).
  Change orders over about $10k can be split into payments. Commission is figured before card or financing fees.
  Commission advances happen sometimes. Unearned commission follows whoever takes over the job. Shared jobs with Mark are split case by case.
  Subs sign only the per-job sub contract (no master agreement). Workers' comp is required (no exemptions); a city business license must be on file.
  Mostly iPhone. Spanish is wanted for subs and some clients. Team calendar is Zoho (wants a calendar subscription feed).
  Bring over ALL Jobber history. Switch over during the current slow season. The app should replace the HQ dashboard and
  commission trackers (use the trackers-refresh and ops-meeting skills as the guide).
- Large-job (> $50k) "midpoint milestone" = first milestone where cumulative billing reaches half the contract (confirmed).

## Process answers batch (supabase/migrations/20261206000100_process_answers.sql, round 2 answers)
- Clients are private: can_see_client() = office roles (is_office), the creator, or staff who can see one of the client's
  projects/leads. Subs never read clients. Keep the two companies completely separate.
- Deletes: only admins (Tim, Shamarie) plus roles turned on in role_permissions (Team page "Who can delete"). Signed quotes,
  change orders, sub contracts and every signatures row can never be deleted; lines on signed documents are locked.
- Company countersign on mark_quote_sold = the salesperson.
- Pass-through fees (permit/HOA): price_book_items/quote_lines.pass_through, cost forced = price, counted in job cost,
  excluded from commission via commission_base(project). Sales commission is figured after the design credit.
- Advances (create_advance, admin) and back-charges (create_backcharge, admin or job PM) are recovered automatically from the
  payee's next payout (trigger recover_from_payout; payouts.gross_amount / recovered_amount).
- Workers' comp date missing or expired BLOCKS sub payment; city license is a warning (subcontractors.city_license_*).
- Completion sign-off: create_sign_request('completion', project) -> client signs -> completed_at set (PM closing 1%),
  office follow-up tasks at 30 and 90 days (call + email).
- Lead alerts: no contact after 24 business hours (Mon-Fri Pacific) -> task to Tim + office (cron lead-alerts-*).
- Quotes: "expired" badge after 30 days; daily_reminders marks sent quotes declined at 90 days and the lead lost.
- sub_scorecard view (jobs, late items, punch, callbacks, back-charges); sales_goals (monthly, set by Tim) + sales_vs_goal
  on the Reports page; schedule_conflicts() warns about double-booking (e.g. Mark) when booking a consultation.
- PMs can type the sub's agreed (lower) cost on change order lines. Credit COs do not reduce commission (option later).
- Built since (Dec 7 migrations): QuickBooks CSV export per company (qb_export; each company has its own QuickBooks),
  credit-CO commission option (companies.credit_cos_reduce_commission, off), projects.no_commission (admin only),
  design changes billed $150/hr with a 2-hour minimum (bill_design_change; designer 60% as "additional"), Spanish toggle on
  /sign pages (?lang=es; English controls), website/receptionist lead intake (/request/<slug>, submit_request with honeypot,
  IP limits, intake key), Zoho calendar feed (calendar_feed returns text/calendar via the "*/*" domain), Jobber CSV import
  (import_jobber; projects.imported; triggers skip while app.importing = 'on'; WIP uses project_cost_summary which excludes
  imported jobs, project_cost_summary_all includes them), company contract/design terms + warranty_url
  (get_client_portal / get_sign_request wrap *_base functions: future changes go in *_base, or in the wrapper for 'quote').
- Anon-callable set is now: get_sign_request, sign_document, get_client_portal, portal_request, submit_request,
  get_request_page, calendar_feed.

## HQ, sales, commissions, ops meeting (20261207000600_hq_dashboard.sql, app/src/HQ.tsx)
- Replaces the Jobber-fed HQ dashboard and commission trackers. sees_company_numbers(company) = admin, owner_overview,
  office_support. hq_summary / hq_jobs (flags: cost_over_60, no_cost, no_sub, sub_unsigned, cost_differs, no_job_walk, no_pm,
  co_unsigned, credit_no_backcharge, needs_update 14d, no_salesperson, ready_to_close, on_hold).
- Sales page: sales_report (salespeople see only their own row), call_list (+ quote_calls "called" tick), stale_drafts,
  sales_log (printable, never commission). My commissions: payee's payouts by job; mark_payout_received.
- Ops meeting mode: meeting_notes, action items = tasks with source 'meeting', set_project_flags (hold / ready to close ->
  close-out tasks for Shamarie), ops_recap -> recap text + mailto to profiles.receives_ops_recap (company_emails first).

## California contract (20261207000700_contracts.sql, app/src/Contract.tsx, ContractSettings.tsx; docs/contract-compliance.md)
- contract_document(quote) builds the home improvement contract in statutory order (dates, price, down payment + notice,
  progress schedule + notice, description, exclusions, incorporated docs, CO note, SB 517 subcontractor Yes + disclaimer,
  insurance, company terms, lien warning, CSLB notice, 3-day / 5-day (65+) right to cancel, Notice of Cancellation x2).
- Notice wording lives in legal_texts (versioned, {placeholders}); EVERY text starts NOT VERIFIED (reconstructed from research;
  leginfo/cslb were unreachable). An admin must check each word for word and mark it verified (Team page). Never edit
  wording in code.
- contract_readiness(quote): dates, salesperson HIS registration for that company (his_registrations; officers exempt),
  company address/cancel email (AB 1327)/license, insurance, deposit cap, schedule total (blocking); phase descriptions and
  verified wording (warnings). Blocking items stop create_sign_request('quote') and mark_quote_sold (trigger guard_quote_sold).
- Client e-signs the install contract at /sign/<token> (type 'quote') -> quotes.status client_signed + countersign task for
  the salesperson; contract_snapshot stores the exact contract at signing. Change orders carry payment_effect /
  schedule_effect and show the CO note + SB 517 disclaimer on the sign page.
- Still open: verify wording; Spanish contract text; block scheduling during the cancellation period; signed PDF copy
  emailed at signing; lien release forms; real subcontract terms (docs/contract-compliance.md section e).
- Quote presentation ideas (public /quote page, options, good/better/best, deposit payment, view tracking):
  docs/quote-design-research.md.

## Bell Landscape ledger (20261207001000_bell_ledger.sql, packages/core/src/bell.ts, app/src/BellLedger.tsx)
- Zachary Bell's private payback ledger: Bell Landscape pays his salary + car; his Capital/FiveSTAR commission payouts (paid,
  dated by received_at else paid_at) pay it back; whole quarter charged on day 1; surplus at quarter end = quarterly bonus;
  shortfall carries. Bonus checks and corrections are bell_ledger_entries.
- ONLY the ledger's person and the owner (is_owner() = receives_owner_tasks, Tim) can see it: not other admins, not office.
  Nav entry "Bell Landscape" shows only when my_bell_ledgers() returns rows.
- Until the Jobber cutover Zach marks commissions paid in his OLD tracker (HQ dashboard artifact, ctrk/<his id>/jobs).
  scripts/bell-tracker-import.py turns a summary of that (same math as the tracker's calc()) into SQL: bell_ledger_entries
  kind 'commission' keyed by source_key (re-runnable), unticked -> bell_ledgers.excluded, tracker_owed_cents / tracker_synced_at.

## Menu, dashboard, list pages (20261207001200-001400)
- Home = per-person card dashboard (app/src/Home.tsx CARDS): my_dashboard() -> own dashboard_layouts row, else dashboard_defaults
  for dashboard_role_key() (owner/office/pm/salesperson/designer/default). save_my_dashboard(null) resets; set_dashboard_default admin.
  Cards hide by role in the app; data behind each card is still RLS-limited. HQ page + ops meeting are reached from the cards.
- Menu groups: Home | Work: Leads, Clients, Projects, Schedule, Tasks | Money: Invoices & payments, Payouts, My commissions, Bell |
  Numbers: Sales, Reports | Setup (folded): Subcontractors, Price book, Team. Phone bottom bar: Home, Projects, Tasks, More.
- Projects = ProjectsHub tabs Estimates / Designs / Jobs / Change orders, opening tab by role (salesperson Estimates, designer Designs,
  PM/office Jobs). estimates_board / designs_board (no cost), project_notes (append-only log; notes merge project_notes,
  meeting_notes, leads.notes). Clients page uses company_clients(company). Schedule / Tasks / Invoices read through RLS (app/src/listData.ts).
- Light mode uses a white page background for both companies.

## Tim's process flow (20261207001600_process_flow.sql, app/src/DesignOffers.tsx; map: https://claude.ai/artifact/ECtcM9hYL6rPFCq4yyWPXE)
- Front office = Andalina (receptionist) + Bailey (office_support): front_office_recipients(company), falls back to
  office_task_recipients(). Shamarie is the office manager (payout approval), not front office.
- Design job offers: sales offers the design to designers (offer_design_job; designer_workload shows active designs/open offers);
  first to accept (respond_design_offer) gets it, other offers are withdrawn, design_contracts.designer_id is set, Tim gets an FYI
  task and the salesperson a task. Designers answer on their Home card "design_offers" (my_design_offers).
- Designers collect design money: record_design_payment (designer of the contract or can_edit_project), from the Designs board.
- consult_reminders() (cron consult-reminders, 15:00 UTC): "Confirm tomorrow's appointment" task for the salesperson.
- design_contracts.final_at set -> salesperson task to do the take-off and get the quote ready (final_design).
- PM + job_walk_at both set -> job walk tasks for the PM and salesperson; PM told to send unsigned subs their sign link.
- Warranty tickets: front office gets a warranty_intake task first, then PM (within 90 days) or Tim (after) as before.
- Completion: review request task ("Ask X for a review", companies.google_review_url) + 30/90-day calls go to the front office.
- Schedule drafting already exists in the app (ProjectField "Draft timeline" from production rates); no SQL version.

## Weekly Jobber sync (skill .claude/skills/jobber-sync, scripts/jobber-load.py, 20261207001800_jobber_refresh.sql)
- Until cutover the live app is refreshed from Jobber every Friday (scheduled task "Jobber → app weekly sync", 4:37 PM Pacific,
  fresh session). Pull through the Jobber connector (read-only), write JSON lines per kind, load with jobber-load.py as the owner.
- import_jobber now refreshes what it imported before (quote approved/archived, invoice paid, CO signed, lead converted), only on
  projects.imported rows, status only forward; app-made projects are never touched. jobber_syncs logs every run (window per company).
- The Jobber connector reaches one account at a time: Lisa York (Fair Oaks) = FiveSTAR. Capital is its own Jobber account.
- Client jobber_id = 'client:' || Jobber's encoded client id; quotes 'quote:<n>', invoices 'invoice:<n>', payments 'payment:invoice-<n>'.
  These plain keys are FiveSTAR's; every other company's carry its slug ('capital:quote:<n>', 20261207002100) because both
  Jobber accounts number from 1. Capital loaded Dec 8 from Tim's PC export (379 projects); jclient also matches normalised names.

## Project page (app/src/ProjectPage.tsx, Dec 9)
- Opens on the scope of work. Top: StageBar (Lead > Design > Quote > Sold > Building > Done) + nextStep() = what's next and whose turn.
  ScopeOfWork groups the sold (else latest proposed) install quote's lines by sub ("No sub yet"), change orders as their own
  cards (unsigned ones not in the total), current contract. Seven sections replace the twelve tabs (Schedule & field holds
  schedule / field log / punch / permits / warranty as chips). Desktop rail: people + contract / paid / balance.
- 20261207002200: the signed-document line locks are now INSERT/UPDATE/DELETE only (before, they hid signed lines from reads).
- Jobber line items (20261207002300, kind 'quote_lines', import_jobber_lines): FiveSTAR's 571 quotes loaded Dec 9, every total matches
  Jobber; $0 "… Title" price-book items show as headings. Capital waits on Tim's PC export (docs/pc-export-quote-lines.md).
- 20261207002500: a quote_lines row's "salesperson" (get_quote salesperson.name) fills an EMPTY project salesperson. Dec 11: 480 FiveSTAR
  imported jobs got their salesperson; PMs who wrote Jobber CO quotes (Scott Armstrong, Ryan Driffill, Zachary Bell) were set as PM on 22.
  Tim Johnson (former) has no profile, so his jobs stay unassigned. Jobber has no PM field.
- 20261207002400: line-table read policies test `quote_id in (select visible_quote_ids())` / visible_co_ids() (one check per query,
  not per line; per-line security-definer calls made the projects list time out at 8.5k lines). Keep new line-table policies in this shape.

## Portals, round 2 (Dec 11; plan: reports/CRM interfaces and portal design.md, Tim said "use the defaults")
- 20261207002600: every CO touching a sub's scope needs that sub's sign-off. change_order_sub_signoffs rows follow the CO lines
  (trigger; edited lines reset to unsigned). create_co_signoff_request(co, sub) -> /sign/<token> type 'co_signoff' (that sub's
  lines at COST only). Unsigned sign-off on a live CO (approved/sent/client_signed) blocks the sub's payment (payout_checklist +
  enforce_signed_before_payout). subcontractors.language (en/es) drives their pages.
- 20261207002700: sub portal /sub/<token>, one link per sub PER COMPANY (sub_portal_links; create_sub_portal_link: office or a PM
  with that sub on a job). get_sub_portal: jobs by ADDRESS (never client name/price), access_notes (properties, staff edit on the
  Subs section), PM + phone, dates, scope at cost, what to sign (tokens made on demand), punch/warranty, payments with plain-words
  holds (sub_payout_holds), compliance. sub_portal_action: confirm_dates, punch_done / warranty_done (sets sub_done_at -> PM task;
  PM confirms), message (PM task), papers (office task; upload needs an Edge Function), language. 30 actions/link/day.
- 20261207002800: client portal labelled per-person links (create_named_portal_link, read_only blocks portal_requests),
  revoke_portal_link(token), get_client_portal(token, p_preview) (staff preview doesn't touch last_opened_at), plus
  completion_sign_token / invoiced / pending_cos_total. Portal page: Your turn card, money strip, English/Español, print.
- 20261207002900-003100 speed: visible_project_ids() / visible_client_ids() / client_project_ids() are set-based copies of
  can_see_project / can_see_client; read policies on projects, clients, properties, quotes, COs, payments, milestones, design
  and sub contracts use them, and FOR ALL write policies there are split into insert/update/delete (FOR ALL also runs on reads).
  Projects list went from timing out (8 s) to ~1.8 s; estimates_board 7.5 s -> 1.4 s (hub_notes(p, n, true) skips re-checks).
  Never add a per-row can_see_* call or a FOR ALL policy on a big table again.
- Anon-callable set adds get_sub_portal, sub_portal_action.
- 20261207003200-003300 portal files: Edge Function supabase/functions/portal-files (verify_jwt off, deploy with
  scripts/deploy-function.sh portal-files). JSON {action:"photos", token} -> 1-hour signed URLs of project_photos with
  client_visible (staff toggle "Show to client" on Photos); multipart {token, kind, file} -> bucket sub-documents
  (private, 15 MB) + sub_documents row + office task. Office checks them on the Subcontractors page ("Papers from subs",
  review_sub_document). Service-only helpers: portal_shared_photos, sub_portal_whoami, sub_portal_record_upload.
- 20261207003400 change orders belong to their job (Tim, Dec 11): jobber_is_co(title) ("change order", "changeorder", "C/O1",
  "CO2", "C.O.", "c/o's") and jobber_co_parent(company, client, when, exclude, total) (latest install job on or before it, not
  design, not smaller than the CO) drive import_jobber; a CO job's invoices land on the CO's project. merge_co_project(project)
  turned 19 imported stray CO projects into change orders on their jobs (lines, status, Jobber key, invoices, payments, notes
  moved; COs renumbered by date).
- 20261207003500: a change order always lives on a job: no job in Jobber (sold before Jobber) -> placeholder "<client> - job from
  before Jobber" (jobber_placeholder_job). Once a Jobber quote is a CO it stays one on later syncs whatever its title; CO quotes
  import after jobs (job-only parents exist first); merge_co_project(project, parent) takes an explicit parent. Linda Wagner's
  job #15 became its own project, Scott Fitzgerald got a placeholder job, "Actual Plants minus Contract Plants" is the Dawsons' CO.
- SB 517 (Dec 11): Tim chose to keep the subcontractor notice / disclaimer per CSLB guidelines until the wording is verified.

## Live database
- Supabase project `fivestarcapital`, ref `vthbsuwaeapizefqipjp` (us-east-1).
- Apply SQL with `python3 scripts/supabase-sql.py vthbsuwaeapizefqipjp <files...>` (Management API;
  the access token is injected by the cloud environment's network proxy, never stored in the repo).
- Always run `scripts/test-db.sh` before applying a migration live.
- Every table has row-level security; anon has no table grants. Cost/price line detail is staff-only;
  client and sub portals must read trimmed data through server functions.
- Signing: staff call create_sign_request(type, id) -> token; public page /sign/<token> (no login) uses two
  anon-callable functions, get_sign_request (subs see COST only, clients see PRICE only) and sign_document
  (typed name + agree, records signatures row with IP/user agent, updates sub_contracts / change_orders).
  Links expire after 30 days. Quotes are sold via mark_quote_sold (one transaction; builds sub contracts).
- Remaining advisor warning (accepted): authenticated users can execute the security-definer helper
  functions (has_role, can_see_project, ...) that RLS policies rely on; they only answer about the caller.

## Money (supabase/migrations/20261203000200_money.sql)
- Inserting a client_payments row settles the milestone/CO when fully paid (trigger on_client_payment):
  sub payouts queued as awaiting_pm; sales/PM commissions queued awaiting_office; CO commission awaiting_office
  + co_bonus pending_trigger (released by release_month_end_bonuses); PM closing 1% when projects.completed_at set.
- payouts.source_key makes every automatic payout idempotent. Flow functions: okay_payout (job's PM),
  approve_payout / mark_payout_paid / create_clawback (admins). Unsigned sub contract blocks approval.
- Design contracts (design_contracts; payments tagged design_stage): designer 60% / salesperson 20% halves at concept
  and final payments; additional design 60%; planting_plan_delivered() $350 once per project.

## Payout controls, job cost, files (supabase/migrations/20261204000000_payout_controls_and_reports.sql)
- payout_checklist(payout) lists what stands between a sub payment and being paid. Approval is BLOCKED by an unsigned
  contract, any expired CSLB/GL/WC date on file, or (only if companies.require_lien_waivers, off by default) a missing
  signed conditional lien waiver. Additional insured and W-9 are warnings only. Lien waiver signing form not built yet.
- Sub payouts get due_by = queued date + 7 (CA 7-day rule). daily_reminders() (pg_cron 'daily-reminders', 14:00 UTC)
  makes tasks for office_task_recipients() (admins without receives_owner_tasks = Shamarie): compliance at 60/30/7 days
  and expired, and overdue sub payments. Idempotent via tasks.source_key.
- project_cost_summary view powers the ledger cost panel (margin fade, 52/60/61 thresholds) and the Reports WIP table.
- Quotes: contract_checklist jsonb + client_is_65_plus; "mark sold" is disabled until the California checklist is done
  (5-day cancellation notice when the client is 65+).
- Storage bucket project-files (private, 25 MB): <project_id>/<photos|receipts|documents>/<file>; read/add follow
  can_see_project, receipts staff-only, delete admin-only. App uses signed URLs (app/src/filesData.ts).

## Client portal (supabase/migrations/20261205000000_client_portal.sql, app/src/Portal.tsx)
- Staff: create_portal_link(project) -> token (reused while active, 2-year expiry), revoke_portal_links(project).
  Share box sits in the project page's right rail (phone: under View quote); shows when the client last opened it.
- Public page /portal/<token>, no login. Anon-callable: get_client_portal (PRICE only: contract scope, signed/pending COs
  with their sign links, payment schedule, payments, balance, schedule without sub names, punch list, warranty dates)
  and portal_request (message / punch item / warranty request; max 20 per link per day). Requests are stored in
  portal_requests and become tasks for the PM; warranty after 90 days, or no PM, goes to owner_task_recipients (Tim).
- The anon-callable set is now exactly: get_sign_request, sign_document, get_client_portal, portal_request.
- Not yet in the portal: photos (needs signed URLs from an Edge Function), online payment (Stripe), auto-sent emails.

## Leads
- suggest_salesperson(company) = round robin among active salespeople with in_round_robin (Tim & Mark off by default),
  least recently assigned first. Booked consultation -> task. mark_quote_sent -> follow-up tasks day 2/5/10, closed on sale;
  lead status follows (quoted / won). lead_source_stats view powers the source report. Website form intake not built yet.

## View as (admins)
- start_view_as(profile) / stop_view_as(); sessions expire after 8h, logged in view_as_log.
- ALL access rules and functions use public.uid() (the effective user), never auth.uid(). New migrations must use
  public.uid() too. The app gets "me" from effectiveUid() / rpc effective_uid, never auth.getUser().id.

## Outgoing email & texts (when Resend/Twilio are connected)
- Emails about a project use the project's company: From = companies.send_from_email (company branding),
  Reply-To = reply_to_for(sender, project) = the sender's company_emails address for that company.
  One login per person; company_emails stores their FiveSTAR and Capital addresses. Texts: companies.sms_number.
  Both domains need Resend DNS (SPF/DKIM) records; Zoho mailboxes are unaffected.

## Logins
- An admin adds a person as a profile with their email first; when they create a login with that
  email it links automatically (trigger on auth.users). Signups from unknown emails are refused.
- Email confirmation is on. Supabase auth site_url = https://fivestarcapital.vercel.app

## Hosting
- Web app: https://fivestarcapital.vercel.app (Vercel project `fivestarcapital`, account zbell92-fs).
- Deploy with `scripts/deploy-web.sh` (uploads only the built site; token injected by the environment proxy).
- Vercel deployment protection: production domain public, deployment URLs/previews protected.

## Design
- Theme: company-branded, either/or (no combined view in the app shell). The companies compete, so they differ beyond color
  (tokens in `app/src/theme.ts`: palette, font.display/label, labelUpper, radius, navStyle, sidebar, hero):
  FiveSTAR "garden" = warm stone canvas, green #225238, Fraunces serif display, round pill shapes, light sidebar with green
  pill nav, solid green hero. Capital "ledger" = porcelain/charcoal, gold #b8862b on charcoal #17181b (gold carries dark text),
  Space Grotesk display + uppercase tracked labels, 6-12px corners, dark sidebar with a thin gold marker, charcoal hero with gold
  number. Fonts load in App.tsx Root (expo-font). Light/dark mode toggle, saved per device.
  Screens must use theme tokens and the shared styles, never hard-coded colors or fonts.
- People who work for only one company never see the switcher.
- Responsive: width >= 1000 uses the desktop shell (left sidebar with brand block + company switch + nav,
  framed content panel, projects as a searchable table, project page = main column + right properties rail);
  narrower screens use the phone layout (branded header, cards, pill tabs). References: Programa, folk, Clerk.
- Inspiration: yum.design (UI search engine; connected as a claude.ai connector "UI Designs", free = 20 searches/day).
  Brand split drawn from SuperHi (FiveSTAR) and Mercury / Grafana (Capital). Earlier direction from Linear, Shopify, Airtable and Wallet screens: neutral cool-gray (light) / charcoal (dark)
  backgrounds, big bold titles with tight letter spacing, pill tabs and pill buttons, 20px rounded cards with
  hairline borders, one solid brand-colored hero tile for the key number, large label-over-number stat tiles.

## Next up
- Done in Phase 1: projects, quote builder + mark sold, change orders, sub contracts, signing links, tasks, home.
- Next: Phase 3 scheduling & field (timeline, photos, daily logs, punch lists, permits/inspections, warranty),
  Phase 4 money (milestone invoicing, payments, payouts approval flow, commissions engine, QuickBooks),
  Phase 5 leads + app store. Sending links by text/email needs Twilio/Resend accounts.
