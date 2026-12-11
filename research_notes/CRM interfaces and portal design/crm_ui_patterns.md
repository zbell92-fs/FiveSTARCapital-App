# CRM UI and interaction patterns (inspiration for the FiveStarCapital web + iPhone app), Dec 2026

Scope note: about 17 tool calls (web search/fetch, plus 2 yum.design "UI Designs" searches and 3 screen opens). Most sources are vendor help centres and changelogs, which describe screens precisely. Independent user-review evidence (Reddit, G2) was thin and mostly comes through vendor or affiliate articles. That is flagged where it matters.

## 1. Record/detail page layout (HubSpot, Attio, Twenty, Salesforce, monday, Linear-style)

### Takeaway
The 2026 convention is: a compact header (name, avatar, 2–5 key fields, 1–2 primary action buttons, a "+" overflow) over a main column, with an editable properties panel and a related-records rail beside it. The activity timeline is one tab or section, not the whole page. Attio moved its attribute panel to the LEFT in May 2026 so fields are the first thing users see. Both HubSpot and Attio are cutting timeline noise: automation events are collapsed, and filters plus pins are added.

### Cited Findings
**HubSpot (2026 record page)**
- HubSpot's "Understand the default record layout" article (updated Sep 25, 2026) describes three areas: a **page header**, a **main workspace** and a **right sidebar**. This updated layout is in beta, behind the "Universal record page" private beta. — [HubSpot KB](https://knowledge.hubspot.com/records/understand-the-default-record-layout)
- **Header contents:** up to 5 admin-chosen properties (for example name and email), an avatar, **two configurable quick activity buttons plus a "+" icon** to create or log any activity, an Actions dropdown (customise page, follow, property/association history, merge, clone, delete), a record tag, **pagination arrows** (to step to the next record in the list) and breadcrumbs. — [HubSpot KB](https://knowledge.hubspot.com/records/understand-the-default-record-layout)
- **Main workspace tabs:** Overview (collapsible AI Summary and "Health" sections), Activities (timeline), Revenue (quotes, invoices, subscriptions, lifetime value) and Intelligence (enrichment). — [HubSpot KB](https://knowledge.hubspot.com/records/understand-the-default-record-layout)
- **Right sidebar:** a "Key information" card with editable properties, an **Associations** card (previews of related records that you can add, edit or remove there) and an Attachments card. — [HubSpot KB](https://knowledge.hubspot.com/records/understand-the-default-record-layout)
- **Timeline (Activities tab):** quick filter chips (Emails, Notes, …) plus "All activities", full-text search across call notes, email subjects and task titles, dropdown filters for owner and date range, a team filter, and **pin an activity** to the top. — [HubSpot KB](https://knowledge.hubspot.com/records/understand-the-default-record-layout)
- **Conflicting description:** another rendering of HubSpot's KB (search snippet) describes the older/current GA layout as **left sidebar (highlight card: primary + secondary display properties, editable property cards) / middle column (tabs + collapsible sections + side-by-side cards) / right sidebar (associations)**. It says Pro/Enterprise accounts got the "updated layout" from mid-April 2026. Treat the 3-column left/middle/right layout as current GA and the header/workspace/sidebar layout as the newer beta. — [HubSpot KB (work with records)](https://knowledge.hubspot.com/records/work-with-records?facet1=crm); [HubSpot KB variant](https://knowledge.hubspot.com/records/understand-the-default-record-layout?pp=env)

**Attio**
- **Overview tab:** a row of up to **6 "highlight" widgets** (attribute values) at the top. Defaults are Connection strength, Last email interaction and Last interaction; "+ Add widget" picks others. — [Attio help: Record pages / Understanding records](https://attio.com/help/reference/attio-101/attios-data-model/understanding-records)
- **Standard tabs:** Overview, Activity, Notes, Tasks, Emails, Files. The Activity tab has View settings with a per-event-type on/off toggle. Admin "Configure page" changes apply to all members. — [Attio help](https://attio.com/help/reference/attio-101/attios-data-model/understanding-records); [Configure record pages](https://attio.com/help/reference/managing-your-data/records/configure-record-pages)
- **May 28, 2026 "Record page redesign":**
  - The headline and primary actions moved top-left, so the name, key info and actions sit together.
  - The **detail panel moved to the left** ("attributes are the first thing users see").
  - The full attribute list is **searchable by name**.
  - Comments open in the sidebar from the header without leaving the record.
  - **Automation events are collapsed by default** in the timeline.
  - The user can **drag to expand** the activity section.
  - Sections are **resizable**.
  - List cards toggle **compact** (shows more lists) or **standard** (edit in place). — [Attio changelog](https://attio.com/changelog/2026/record-page-redesign)

**Twenty (open source)**
- Clicking a record in a list opens a **side panel summary**; an "Open" button goes to the full record page. Record pages are built from **configurable tabs and widgets**, edited via the command menu ("Edit record page layout"). — [Twenty docs: navigate around Twenty](https://docs.twenty.com/user-guide/getting-started/how-tos/navigate-around-twenty); [Twenty layout docs](https://docs.twenty.com/user-guide/layout/overview)

**monday CRM / monday work management (item card)**
- The item opens as a **large modal (~1094×836, 8px radius) over the dimmed board**. The left pane holds the title, "in → Board" breadcrumb and 5 icon-labelled field rows with grey value cells. Status is a **solid coloured cell** (orange "Working on it").
- The right pane (~582px) has tabs Updates / Files / Activity Log / +. The Activity Log is a **filter button + Person chip + "AI Powered" chip**, then 40px rows (age, avatar, field icon, **old value › new value**). A strip separates "Other activities" from "Automation activity". — [yum.design screen: monday.com item activity log](https://yum.design/s/app-monday-com-item-activity-log-desktop.jpg) (source site [monday.com](https://monday.com/))

**Linear-style (Plane, captured Nov 2026; same idiom as Linear)**
- The detail page is a **736px content column + 328px properties sidebar split by a 1px hairline**. The content column stacks:
  - a 12px muted ID and a 24px title;
  - a row of **borderless ghost chips** for state, priority, assignee, start and due dates (each a click-to-edit dropdown);
  - the description and an icon toolbar;
  - **underline tabs** All / Activity / Comments / Updates / History;
  - a comment composer, then one-line activity entries.
- The sidebar has collapsible "Details" groups and muted "Created by / on, Updated on" lines at the bottom. Breadcrumb top-left; follow/unsubscribe, link and "…" top-right. — [yum.design screen: Plane work item detail](https://yum.design/s/app-plane-work-item-detail-desktop.jpg) (source site [plane.so](https://plane.so/))

**Salesforce Lightning**
- The record page puts the **Path** (stage chevrons) under the highlights panel, with key fields and guidance in a collapsible drawer below it (details in section 2). — [Trailhead: Path and Kanban](https://trailhead.salesforce.com/content/learn/modules/leads_opportunities_lightning_experience/visualize-success-with-path-and-kanban)

### Inferences
- **Recommended skeleton for the project/client page:**
  - Header: name, address, company badge, stage bar, 2 primary buttons that change by role (for example salesperson "Log call" / "Send quote"; PM "Add field log" / "Add CO"), and "+" for the rest.
  - Then a left/inline **editable key-fields strip** of 4–6 "highlights", such as contract, paid, balance, job cost %, next step, last touch.
  - Main column: scope of work.
  - Rail: people + related records (quotes, COs, sub contracts, invoices) as **compact preview cards with in-place add**.
- The existing `ProjectPage.tsx` direction (StageBar + nextStep + scope + rail) already matches the 2026 consensus. The gaps are highlight widgets, a filterable/pinnable timeline, collapsed system events, and prev/next record arrows.
- Activity timeline: show **old → new value** rows for field changes (monday style). Collapse automated/system events behind a toggle (Attio). Allow **pinning** a note (HubSpot), for example the gate code or a dog warning.
- On the phone, the Twenty pattern (list → peek panel → full page) maps to a bottom sheet "peek", with "Open" going to the full page.

### Gaps
- Exact visuals of HubSpot's GA vs beta layouts. The two KB renderings conflict, and no screenshots were retrieved.
- Pipedrive's and Close's deal/lead detail layouts were not fetched directly. From general knowledge (unverified here), Pipedrive's deal page is a left details sidebar plus a right "Focus / History" timeline with a top stage bar, and Close's lead page is a left contacts/opps sidebar plus a central activity feed with an inline composer.
- folk's contact page layout was not described in the sources found.

## 2. "Where a deal stands and what to do next" (stage bars, next steps, nudges, stale warnings)

### Takeaway
There are three proven devices:
1. A **clickable stage bar with per-stage guidance** (Salesforce Path: up to 5 key fields + 1,000 characters of guidance per stage + "Mark Stage Complete").
2. **Rot/stale colouring on pipeline cards** (Pipedrive: red when untouched for N days per stage).
3. **Visible next-activity/reminder indicators** (folk's clock icon; Pipedrive's activity status).

In 2026 vendors add AI "next step" feeds (HubSpot mobile Action Feed). Simple deterministic rules beat AI for a small team.

### Cited Findings
- **Salesforce Path:**
  - a horizontal bar with **one chevron per picklist value**, with **key fields and "guidance for success" displayed below**;
  - admins set **up to 5 key fields and up to 1,000 characters of guidance per step**;
  - a **"Mark Status as Complete"** button beside the path advances to the next step. — [Trailhead: Optimize Sales Processes with Path](https://trailhead.salesforce.com/content/learn/modules/sales_admin_optimize_salesforce_for_selling/sales_admin_optimize_for_selling_unit_1); [Salesforce Help: Path overview](https://help.salesforce.com/apex/HTViewHelpDoc?id=path_overview.htm)
- Setup advice: include required fields and validation-rule fields among a stage's key fields, so reps fill them before advancing. — [Salesforce Ben](https://www.salesforceben.com/implement-salesforce-path/)
- **Pipedrive "Rotting":**
  - rotting deals turn **red on the pipeline card**;
  - the rot timer is based on the deal's **last-updated time** (activity marked done, email sent or received, etc.);
  - scheduling a new activity or editing deal fields (value, expected close, custom fields) **restores it to healthy**;
  - the feature **ignores far-future scheduled activities**, so a deal can rot even with something on the calendar;
  - email actions can reset the timer without visibly changing the deal. — [Pipedrive KB: The Rotting feature](https://support.pipedrive.com/en/article/the-rotting-feature)
- Pipedrive sends **no rot notification by default**; teams wire automations or Zapier (third-party claim). — [Solvaa](https://solvaa.co.uk/?p=12380)
- **folk reminders:**
  - attach to a contact, company or deal;
  - optionally recurring (daily … yearly);
  - shared by default, can be made private;
  - a **clock icon next to the name** on table and pipeline cards shows a reminder is set;
  - due reminders go to the notification centre and optionally email. — [folk help: Set reminders](https://help.folk.app/en/articles/5658439-set-reminders-on-your-contacts)
- folk's late-2025 changelog added AI follow-ups / a follow-up assistant; no 2026 entries were seen. — [folk changelog](https://www.folk.app/de/changelog) (per search summary; not fetched)
- **HubSpot mobile (Aug 2026):** a redesigned app with a **sales-rep home screen "Action Feed"**, an AI-prioritised list of the day's meetings, tasks and follow-ups, **each with its next step one tap away** (Sales Hub Pro+). May 2026 added meeting-prep summaries in the Home calendar widget. — [HubSpot Community: August 2026 Product Updates](https://community.hubspot.com/t/august-2026-product-updates/157733); [May 2026 Product Updates](https://community.hubspot.com/t/may-2026-product-updates/150000)
- **HubSpot record Overview "Health"** section: sentiment, challenges and positive feedback summarised by AI. — [HubSpot KB](https://knowledge.hubspot.com/records/understand-the-default-record-layout)
- **Close "deals gone quiet":** a saved Smart View of stale opportunities that you can start the Power Dialer on in one click. — [Close CRM page](https://close.com/crm)

### Inferences
- **Stage bar + "what's next and whose turn":** pair each stage with 3–5 checklist "key fields", the Salesforce way. Examples:
  - Sold: deposit received, PM assigned, sub assigned, subs signed.
  - Building: 811 called, permit, job walk.
- The bar should show **which item blocks advancement**. The app's contract_readiness / payout_checklist logic already produces these lists, so surface them right under the StageBar.
- **Rot colouring rules:** per-stage day thresholds. Examples:
  - lead with no contact > 24 business hours (already a rule);
  - quote sent > 30 days = "expired" chip, 90 = dead;
  - building with no field log in 14 days = `needs_update`, already an HQ flag.
- Put the colour on **cards and table rows**, not only the HQ page.
- Avoid Pipedrive's flaw: count a future scheduled appointment as "not stale" until its date passes, or show "next: Tue job walk" on the card.
- Show a **next-activity chip** on every card (date + type icon), with red when overdue and a grey "none scheduled" warning. This is folk's clock icon made explicit.

### Gaps
- No source described exactly how Pipedrive cards render the next-activity status icon (green/red/grey). That is general knowledge only, not verified here.
- No independent evidence on whether AI next-step feeds are actually used or liked.

## 3. Pipeline/board vs table views: switching, filtering, saved views, bulk edit

### Takeaway
Every modern tool treats board and table as **two layouts of the same saved view** (same filters, toggled by a button or Cmd/Ctrl+B in Linear). Board columns come from a single-select field (status/stage), and dragging a card writes that field. Views are personal by default, with an explicit "set as default for everyone".

### Cited Findings
- **Linear display options:**
  - a top-right **Display** button (Shift+V);
  - **Cmd/Ctrl+B toggles list ↔ board**;
  - group by status, assignee, priority or label, plus "No grouping";
  - **sub-grouping** for swim-lanes;
  - ordering by status, priority, dates or manual (board defaults to manual), reversible;
  - a "properties shown" picker for which fields appear on each row or card (separate from filters);
  - changes are **personal until "Set as default"** for the workspace, and "Reset to default" reverts. — [Linear docs: Display options](https://linear.app/docs/display-options)
- **Attio:** table views (spreadsheet-style) and **kanban views on both objects and lists**, with filter/sort as a separate control. — [Attio help: Views](https://attio.com/help/reference/managing-your-data/views)
- **folk:** a pipeline view is created inside a group and grouped by any **single-select field** ("Group by"). If none exists, folk creates a "Status" field with everyone in a "No status" column. **Moving a card updates the field on the profile and in table view.** — [folk help: Create custom pipeline views](https://help.folk.app/en/articles/6044821-create-custom-pipeline-views)
- **Twenty:** kanban for opportunities by stage. Kanban **column headers can be dragged to reorder**. Views are created from the command menu. — [Twenty docs](https://docs.twenty.com/user-guide/getting-started/how-tos/navigate-around-twenty); [Twenty releases](https://twenty.com/releases)
- **Close Smart Views:** saved searches that **refresh live as reps work**. From a Smart View you can run the Power Dialer through it, bulk email, or enroll in a Workflow. Keys **j/k** move through Inbox, search and Smart View lists. — [Close help: Keyboard shortcuts](https://help.close.com/docs/keyboard-shortcuts); [Close CRM](https://close.com/crm)
- **Salesforce:** Kanban list view alongside table list views (record Path + Kanban taught together). — [Trailhead: Visualize success with Path and Kanban](https://trailhead.salesforce.com/content/learn/modules/leads_opportunities_lightning_experience/visualize-success-with-path-and-kanban)
- **Pipedrive:** praised as "the best pipeline UI in the market" but thin on automation (commentary, not a primary source). — [dev.to comparison 2026](https://dev.to/devtoolpicks/hubspot-vs-attio-vs-pipedrive-for-indie-hackers-in-2026-which-crm-is-actually-worth-it-fgg)

### Inferences
- ProjectsHub tabs (Estimates / Designs / Jobs / Change orders) should each offer **Table | Board** with one toggle. The board groups by stage. Remember the choice per person (localStorage is fine for this).
- Use "properties shown" chips instead of many columns. Defaults by role:
  - salesperson: client, value, quote age, next activity;
  - PM: sub, start, % billed, cost %.
- Saved views as **named pills above the table**, for example "My jobs", "Unsigned subs", "Quotes > 30 days", "Deals gone quiet". Make them personal, plus admin-set defaults per role (this mirrors dashboard_defaults).
- Bulk edit: checkbox column → sticky bottom action bar (assign PM, set stage, export). This is common practice; none of the fetched sources documented it.
- Board drag must respect business rules. For example, you can't drag to "Sold" without mark_quote_sold. Snap back with a toast saying what is missing.

### Gaps
- Bulk-edit UI details for Attio, HubSpot and Pipedrive were not retrieved (the Linear page also doesn't cover bulk selection).

## 4. Mobile apps (iPhone): priorities, praise, complaints

### Takeaway
CRM iPhone apps prioritise:
- a **today/agenda list**;
- **one-tap call/email/text** from a record, with **call logging and notes after the call**;
- **map/nearby**;
- **offline with sync**.

The repeated complaint is that **the app is a cut-down web app**: missing features, no control over font size, "half the features only on desktop". In 2026 HubSpot moved its mobile home to an action feed of the day's next steps.

### Cited Findings
- **Pipedrive iPhone app:**
  - features: log calls, activities/to-do list, contacts, **map view**, **agenda view**, **offline syncing**, **one-tap calls and emails**, attach files, record or type meeting notes that sync to web;
  - rating **3.8/5 from 680 ratings**; version 27.4 with boilerplate notes;
  - complaints: "give the user some control over appearance and **font size**", "the mobile app is **almost useless, missing many of the core features**" (2024), no repeating tasks (2022). — [App Store: Pipedrive](https://apps.apple.com/us/app/pipedrive/id921456160)
- **HubSpot mobile (2026):** Aug 2026 redesign with an Action Feed home (prioritised meetings, tasks and follow-ups, next step one tap away). Other 2026 additions: hands-free voice Breeze assistant (beta), file upload, meeting briefings from the meeting detail page. — [HubSpot Community: Aug 2026](https://community.hubspot.com/t/august-2026-product-updates/157733)
- HubSpot mobile: reviewers rate quick activity logging well, but **task/workflow management is shallow on mobile; complex actions require desktop** (secondary guide). — [Streak: best mobile CRM apps](https://www.streak.com/post/best-mobile-crm-apps-for-teams)
- Generic mobile-CRM complaints (competitor-authored, so biased): **logging a call takes too many taps**, notes sync hours later, half the features are desktop-only. — [Bitrix24: Top mobile CRM 2026](https://www.bitrix24.com/articles/top-mobile-crm-solutions-of-2024.php)
- Advice: **test in airplane mode**, because many CRMs show data offline but fail silently on sync. — [Streak](https://www.streak.com/post/best-mobile-crm-apps-for-teams)
- **Phone quick-add references (yum.design, 2026 captures):**
  - Craft: Inbox/Today/Upcoming tabs with a large dashed "Add Task" tile;
  - Evernote: a task composer sheet with "Due today / Due tomorrow / Repeat" chips and a toolbar (date, reminder, assign);
  - TickTick: quick add that **parses a typed date word and highlights it**, with a "Today" chip;
  - Asana: My tasks as a month grid + day agenda with a floating add bar. — [yum.design search results](https://yum.design/) (screens: app-craft-tasks, app-evernote-task-composer, app-ticktick-quick-add-typed, app-asana-my-tasks-calendar)

### Inferences
- iPhone Home for salespeople and PMs should be a **"Today" action feed**: today's appointments (consults, job walks), overdue tasks, quotes to follow up, subs to chase. Each row gets one primary action button (Call, Text, Directions, Mark done). This is HubSpot's 2026 direction without the AI.
- **Post-call logging sheet:** tapping Call on a client opens the dialer (tel:). On return to the app, show a bottom sheet "How did the call go?" with outcome chips (Reached / Voicemail / No answer), a note, and a "Next follow-up" date chip row (Tomorrow, 3 days, 1 week). That's 2–3 taps, which answers the "too many taps" complaint.
- Quick-add sheet from a "+" in the tab bar: New lead, Note/photo to project, Task, Field log, CO. Use **natural-language date chips** (TickTick/Evernote style).
- Respect Dynamic Type (iOS font size). This is a named Pipedrive complaint, and it matters for field users.
- Offline: show at least read-only cached Today, projects and contacts, with a visible "Offline – changes will sync" banner. Never fail silently.
- Keep parity on the things field users actually do (photos, field log, punch, sign links). Leave admin/settings desktop-only on purpose and say so.

### Gaps
- No dated 2025–2026 independent iPhone reviews of HubSpot, Attio, folk, Close, Salesforce or monday mobile apps were retrieved. App Store pages other than Pipedrive's were not fetched.
- Attio and folk mobile capabilities are unverified here (from general knowledge, Attio's iOS app is lighter than web; unverified).

## 5. Speed features: command palette, shortcuts, inline editing, quick-create

### Takeaway
A Cmd/Ctrl+K command menu that searches all objects **and** runs actions (create record, create view, import, open AI chat) is standard in Twenty, Linear-style tools and Attio. Close adds list-navigation keys (j/k) and "?" for a shortcut sheet. Inline editing happens on table cells and header chips (Linear/Plane ghost chips, Attio "standard" list cards).

### Cited Findings
- **Twenty Cmd/Ctrl+K:** also reachable from the "…" menu. It can create records, import/export CSV, create views, open deleted records and show keyboard shortcuts, and it **searches across all objects**, with a **record preview while searching** (release notes). v2.52.0 (Oct 27, 2026) added "New chat / Open chat" (AI) entries. — [Twenty docs](https://docs.twenty.com/user-guide/getting-started/how-tos/navigate-around-twenty); [Twenty releases](https://twenty.com/releases)
- **Close shortcuts:** **?** opens the full list; **j/k** move through lists; ⌘. hangs up; ⌘⇧X calls the next lead / starts the dialer on a Smart View. — [Close help: Keyboard shortcuts](https://help.close.com/docs/keyboard-shortcuts)
- **Linear:** Shift+V display options, Cmd/Ctrl+B list/board toggle. — [Linear docs](https://linear.app/docs/display-options)
- **Inline editing:** Plane/Linear header ghost chips (state, priority, assignee, dates) are each click-to-edit, and the properties sidebar is editable in place. — [yum.design: Plane](https://yum.design/s/app-plane-work-item-detail-desktop.jpg)
- Attio list cards in "standard" mode allow **in-place editing**; Attio's attribute list is searchable. — [Attio changelog](https://attio.com/changelog/2026/record-page-redesign)
- HubSpot left-sidebar/key-information cards allow **editing property values in place**. The header "+" quick-creates any activity. — [HubSpot KB](https://knowledge.hubspot.com/records/understand-the-default-record-layout)

### Inferences
- Add a **Cmd-K palette on web**:
  - search clients, projects, leads, subs and invoices across the active company only (the companies are separate);
  - plus actions: "New lead", "New CO on <current project>", "Log call", "Go to HQ", "Start ops meeting";
  - show a preview of the highlighted record;
  - honour RLS by calling the same RPCs.
- On the phone, the equivalent is a **search field at the top of Home** plus the "+" quick-add.
- Shortcuts worth adding: `/` or ⌘K search, `c` create, `j/k` move rows, `Enter` open, `Esc` close the peek, `?` cheat sheet.
- Inline-edit the header chips on the project page (stage, PM, sub, start date) instead of separate edit forms. Show locked state (padlock) for signed-document fields.

### Gaps
- HubSpot's and Attio's Cmd-K specifics (shortcut keys, action coverage) were not fetched.

## 6. Navigation, inbox/tasks, dashboards, onboarding/empty states, and what feels easy vs cluttered (2025–2026 reviews)

### Takeaway
Users consistently call Attio and folk "clean/simple" and HubSpot "cluttered over time". Pipedrive is "simple visual pipeline, thin features". Clutter comes from feature accretion, extra clicks to find things and noisy timelines. Ease comes from one clear primary list per role, a to-do-style inbox, and hiding what's not needed.

### Cited Findings
- **Close Inbox:**
  - described as a **to-do-style hub for notifications and tasks**;
  - can be organised by Lead Status, Opportunity pipeline/stage and Smart View;
  - richer Inbox filters arrived in 2025;
  - j/k navigation. — [Close help: Inbox](https://help.close.com/v1/docs/inbox); [Close 2025 product roundup](https://www.close.com/blog/close-2025-product-roundup)
- **HubSpot:** "most teams end up using the additional features, so the UX often becomes more cluttered over time"; "navigation is cluttered, and finding what you need often takes more clicks than it should" (comparison articles, partly vendor-authored). — [Softr: Attio vs HubSpot](https://www.softr.io/blog/attio-vs-hubspot); [TechRadar: Attio review](https://www.techradar.com/pro/software-services/attio-crm-review)
- **Attio:** "modern, sleek middle ground for people who find HubSpot too expensive and Salesforce too bloated" (TechRadar). Called "Best UI of any CRM in 2026" (dev.to indie comparison). A G2 reviewer says **simplicity** is what stands out. Counter-views: a forum user switched HubSpot → Attio and back, citing support and documentation. — [TechRadar](https://www.techradar.com/pro/software-services/attio-crm-review); [dev.to](https://dev.to/devtoolpicks/hubspot-vs-attio-vs-pipedrive-for-indie-hackers-in-2026-which-crm-is-actually-worth-it-fgg); [G2 Attio reviews](https://g2.com/products/attio/reviews?page=2); [RevGenius thread](https://community.revgenius.com/x/chat-revops/q28pp2xkuhah/looking-for-real-advice-on-alternatives-to-hubspot)
- **folk:** "lightweight, beautiful CRM for small teams" (third-party). — [Softr: Attio alternatives](https://www.softr.io/blog/best-attio-alternatives)
- **Noise reduction:** Attio collapses automation events by default (May 2026). monday separates "Automation activity" from other activity. HubSpot adds timeline filters and pins. — [Attio changelog](https://attio.com/changelog/2026/record-page-redesign); [yum.design monday screen](https://yum.design/s/app-monday-com-item-activity-log-desktop.jpg); [HubSpot KB](https://knowledge.hubspot.com/records/understand-the-default-record-layout)
- **Empty state default (folk):** creating a pipeline without a status field auto-creates "Status" with a "No status" column, so the board is never blank or broken. — [folk help](https://help.folk.app/en/articles/6044821-create-custom-pipeline-views)
- **Navigation shell (Plane/Linear idiom, 2026 capture):**
  - a narrow icon rail (Work, Wiki, AI, Settings);
  - a ~250px sidebar with "New work item" button, Home / Drafts / Your work, collapsible Workspace and Projects groups (each project expands to Overview, Work items, Cycles, Views…), and a "Try" group at the bottom;
  - a global search field centred in the top bar. — [yum.design: Plane](https://yum.design/s/app-plane-work-item-detail-desktop.jpg)
- **Basecamp "My activity":** a personal timeline opened as a full-height sheet, with a 36px title and a filter field. — [yum.design search result: Basecamp my activity](https://yum.design/) (screen id app-basecamp-my-activity-desktop)

### Inferences
- **Patterns to copy:**
  - one **Inbox/Tasks** page that is literally a to-do list, grouped by "Overdue / Today / Upcoming", filterable by company/project/type, with j/k + Done on desktop and swipe-to-complete on the phone;
  - a role-based default landing page (already done via dashboard_role_key);
  - a "New …" primary button at the top of the sidebar;
  - collapsed system/automation events;
  - pinned notes;
  - prev/next arrows on record pages;
  - auto-created sensible defaults instead of empty boards.
- **Patterns to avoid:**
  - HubSpot-style tab sprawl (Overview / Activities / Revenue / Intelligence plus endless cards): keep 5–7 sections max (the 7-section project page is at the limit);
  - AI summary panels that add a layer without a clear action;
  - mobile apps that silently drop features or fail sync silently;
  - fixed font sizes;
  - stale-deal logic that ignores scheduled appointments (Pipedrive);
  - many per-field edit modals.
- **Empty states:** each list should explain what will appear and offer the one action that fills it. Examples: "No leads yet — add one or share your request link /request/<slug>"; "No change orders — Add CO". Sample data is already available via "Look around with sample data".
- **Dashboards:** the strongest 2026 pattern is an actionable feed (HubSpot Action Feed, Close Inbox) over chart walls. Keep the HQ numbers as a small stat-tile row and put actionable flags (cost > 60%, sub unsigned, needs update) as clickable lists.

### Gaps
- No Reddit threads surfaced in searches; the review sentiment above comes from review sites, vendor comparisons and forums, and much of it is vendor or affiliate content.
- Dashboard screens of Pipedrive (Insights), HubSpot (dashboards) and monday CRM were not retrieved.
- Onboarding flows (setup checklists, import wizards) for these CRMs were not researched within the call budget.
- Salesforce Lightning's overall shell and its iPhone app were not examined beyond Path.
