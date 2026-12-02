# Residential Remodel / Builder PM Software: Buildertrend, JobTread, CoConstruct, Houzz Pro, Contractor Foreman, Projul, Builder Prime, Knowify

Research date: 2026-12-02. Method note: this session's network blocked direct page fetches (vendor sites, capterra, reddit all unreachable; reddit also blocked from search). Findings below come from web-search result summaries of vendor help pages, vendor product-update pages and third-party review sites. Many third-party review sites are affiliate/SEO content; pricing in particular conflicts across sources and is flagged where it does. No Reddit threads could be read.

## Leads/CRM, sales pipeline, proposals/estimates, e-signature

### Takeaway
Builder Prime is the sales-first CRM of the group (instant text+email speed-to-lead, price book, e-signed proposals that flow to production); JobTread and Buildertrend lead with a cost-catalog/assembly estimate that becomes the budget; Houzz Pro ties estimates to its 3D floor plan and mood boards so designed items become proposal lines.

### Cited Findings
- Builder Prime pairs a CRM with a price book, digital proposals with e-signature and change-order tracking, so an estimate flows into production without re-entry — [Builder Prime remodeling page](https://www.builderprime.com/industries/remodeling)
- Builder Prime automated follow-up: when a homeowner fills out a web form it sends an immediate text and email so the contractor is first to respond; also lists lead tracking, scheduling, GPS time clock, invoicing, QuickBooks integration — [Builder Prime remodeling page](https://www.builderprime.com/industries/remodeling)
- JobTread "Cost Groups" are pre-built assemblies of cost items (assemblies, selections, allowances, upgrades) pulled into jobs as templates; estimators adjust labor rates and margins and add allowances or alternates — [JobTread cost catalog](https://www.jobtread.com/features/cost-catalog); [JobTread cost catalog (alt)](https://www.jobtread.com/cost-catalog)
- JobTread is described as budget-first: estimate, POs, change orders and invoices all connect to one budget — [estimatorsuite JobTread pricing](https://estimatorsuite.com/blog/jobtread-pricing-change-2026/); [contractorsoftwarehub review](https://www.contractorsoftwarehub.com/jobtread-review/)
- JobTread can push/pull cost item details across the cost catalog, budget and documents — [JobTread QuickBooks Online integration](https://jobtread.com/integrations/quickbooks-online)
- Houzz Pro: products added to a 3D floor plan can be added as items to the proposal; mood boards can be applied to the floor plan; related features listed as Estimate builder, Proposals, CRM, Mood boards — [Houzz Pro 3D floor plan](https://pro.houzz.com/for-pros/feature-3d-floor-plan)
- Houzz Pro takeoff measurements can be grouped by category, carrying into estimates, marked-up plans and Excel exports; "AutoMate" scans uploaded plans to calculate areas, lengths, counts — [Houzz Pro Learn: what's new for construction pros](https://www.houzz.com/pro-learn/blog/whats-new-in-houzz-pro-for-construction-pros)
- Houzz Pro client dashboard lets clients view proposals/estimates and sign contracts — [Houzz client dashboard article](https://www.houzz.co.uk/magazine/how-the-houzz-pro-client-dashboard-works-for-you-stsetivw-vs~181545493)
- Contractor Foreman "Document Writer" generates contracts, warranties, lien waivers and other documents from data already in the system — [Contractor Foreman plans page](https://contractorforeman.com/plans-test-page/)
- Projul limitation reported by reviewers: cannot convert estimates directly into invoices; no digital takeoff — [softwareadvice Projul](https://www.softwareadvice.com/construction/projul-profile/); [estimatorsuite Projul review](https://estimatorsuite.com/reviews/projul/)
- Buildertrend tiers per one review: Advanced adds detailed estimating, change orders, takeoffs — [buildoutreach Buildertrend review](https://toolkit.buildoutreach.io/blog/buildertrend-review.html) (tier contents conflict across sources, see Pricing)

### Inferences
- The common pattern is catalog item -> assembly/group -> estimate line -> budget line, with markup applied per line or group. FiveStarCapital's price-book COST -> quote PRICE -> sub contract at cost already matches this "budget-first" model; borrowing "Cost Groups" (reusable assemblies like "paver patio per sq ft" bundling base, pavers, edging, labor-sub) would speed quoting.
- Speed-to-lead auto text/email (Builder Prime) is a cheap, high-value addition once Twilio/Resend exist.

### Gaps
- Could not verify how each product handles optional line items/alternates on the client-facing proposal (client toggles options before signing) beyond JobTread "alternates" and Buildertrend selections.
- Native e-signature specifics (audit trail, countersign) not confirmed for most vendors.

## Selections, allowances, design/3D, mood boards

### Takeaway
Buildertrend and JobTread treat selections as budget-linked allowance items the client approves in the portal; Houzz Pro is the only one with real design tooling (3D floor planner on all plans, mood boards, selection boards).

### Cited Findings
- Buildertrend selections: create allowances, present options with photos and pricing, get client approval, all tracked and tied to the budget — [buildoutreach Buildertrend review](https://toolkit.buildoutreach.io/blog/buildertrend-review.html); [connecteam Buildertrend review](https://connecteam.com/reviews/buildertrend/)
- JobTread selections, allowances and upgrades are cost groups in the catalog; customer portal covers documents, selections, messages, payments — [JobTread cost catalog](https://www.jobtread.com/features/cost-catalog); [followupcrm remodeling tools](https://www.followupcrm.com/blog/remodeling-contractor-software)
- Houzz Pro 3D floor planner is on all plans (Forbes Advisor); reviewers call it the standout that helps close deals; some report 3D measurements can be off and design tools not robust — [Forbes Advisor Houzz Pro review](https://www.forbes.com/advisor/business/software/houzz-pro-review/); [Capterra Houzz Pro](https://www.capterra.com/p/199689/Houzz-Pro/)
- Houzz renamed "Room Planner" to "Selections" after pro feedback; clients open shared selection boards from a Selections section — [Houzz help: project dashboard for clients](https://pro.houzz.com/pro-help/r/how-to-use-your-project-dashboard-for-clients)

### Inferences
- For landscape design-build, "selections" maps to paver/stone/plant palette choices and lighting packages. A lightweight version: present 2-3 priced options per allowance line with photos; the client picks in the portal; difference becomes an auto-drafted CO. Full 3D is out of scope; attaching the designer's concept/final PDFs plus a mood board of product photos covers most of the value.

### Gaps
- No source found on how selection overages auto-convert into change orders in Buildertrend/JobTread (likely, but unverified).

## Change orders

### Takeaway
Best-in-class flow (Buildertrend, Knowify): CO drafted with cost+price lines -> client approves/e-signs from email or portal -> approved CO revises the budget and can auto-generate the invoice; clients can optionally submit CO requests themselves.

### Cited Findings
- Buildertrend: clients approve or decline COs from email or the client portal; if permitted, clients can submit change order requests from the portal (Pro and up) — [contractortoolstack Buildertrend review (via search)](https://contractortoolstack.com/software/buildertrend/)
- Buildertrend "Invoice upon client approval" setting creates and sends the CO invoice automatically once the client approves; approved COs flow into the budget's Revised Budget Costs — [contractortoolstack Buildertrend review (via search)](https://contractortoolstack.com/software/buildertrend/)
- Knowify: create COs, send through the customer portal for e-signature, approved COs flow into billing/invoicing schedules automatically; costs tracked against approved COs and synced to QuickBooks Online — [Knowify change order page](https://knowify.com/demo-change-order-management); [Knowify features](https://knowify.com/features/)
- JobTread tracks all COs across projects and updates the budget to the most recent costs — [fieldservicesoftware JobTread review](https://fieldservicesoftware.io/software/jobtread/)
- Builder Prime includes change-order tracking linked from proposal to production — [Builder Prime remodeling page](https://www.builderprime.com/industries/remodeling)
- Projul gates change orders to Core+ tier — [contractorstackhq Projul pricing](https://contractorstackhq.com/projul-pricing)

### Inferences
- FiveStarCapital's CO rules (PM approval, Tim flag >61% cost or internal COs, commission tier by cost %) go beyond any of these products; none surfaced cost-%-based approval routing or CO commission. Borrow: auto-invoice on client signature, client-initiated CO requests (as a "request" that a PM prices), and auto-revise the sub contract/PO for the affected scope.

### Gaps
- Unconfirmed whether Buildertrend/JobTread auto-create a sub PO variance when a CO is approved.

## Subcontractor/vendor management (bids, POs, compliance, portals, lien waivers, paying subs)

### Takeaway
Buildertrend has the most complete sub loop: bid requests -> sub-approved POs act as a secondary contract -> sub requests payment from the PO in their portal -> conditional/unconditional lien waivers e-signed and mass-applied to bills. Knowify is strongest on compliance expiry alerts. Portals for subs/clients are free seats in JobTread.

### Cited Findings
- Buildertrend bid requests notify subs by email and portal; subs respond inside Buildertrend — [Buildertrend subcontractor software](https://buildertrend.com/communication/subcontractor-software/)
- Buildertrend POs: sub approval acts as a "secondary contract for a scope of work"; status moves from "Under Review by Sub/Vendor" to "Sub/Vendor Approved" with approval date — [Buildertrend POs & Bills overview](https://buildertrend.com/help-article/purchase-orders-bills-overview/)
- Sub-approved POs are eligible for a payment request through the sub portal; requests appear under Bills/Lien Waivers on the PO — [Buildertrend Advanced POs & Bills](https://buildertrend.com/help-article/advanced-purchase-orders-bills-overview/)
- Buildertrend supports Conditional, Unconditional and Final Unconditional lien waivers, e-signed by subs, with status tracking (Pending Signature vs completed); waivers can be mass-applied to multiple bills/POs — [Buildertrend: mass apply lien waivers](https://helpcenter.buildertrend.net/en/articles/6811623-mass-apply-lien-waivers-to-bills-pos)
- Buildertrend Payments can pay subs (US, package-dependent) — [Buildertrend Payments FAQs](https://buildertrend.com/help-article/buildertrend-payments-faqs/)
- No official Buildertrend doc found on native COI tracking; a third-party automation vendor sells checks for licenses/COIs expiring within 60 days — [webrun.ai Buildertrend automation](https://webrun.ai/automate/apps/buildertrend)
- Knowify automatically tracks sub licenses, insurance and documents and notifies when expired — [Knowify subcontractor management](https://knowify.com/?p=29781)
- Knowify advanced sub management and customer portal sit in higher (Enterprise) tier per listings — [sourceforge Knowify](https://www.sourceforge.net/software/product/Knowify)
- JobTread customer, sub and vendor portals are free/unlimited; POs and work orders generated from budgets; vendor bills reconciled against POs with variance by category/phase/item — [estimatorsuite JobTread pricing](https://estimatorsuite.com/blog/jobtread-pricing-change-2026/); [servicebusinessacademy JobTread alternatives](https://servicebusinessacademy.org/top-10-best-jobtread-alternatives-in-2026/)
- Contractor Foreman: client/sub portal invites people to specific projects without exposing company finances; lien waivers only as Document Writer templates per one comparison (another review claims lien waiver tracking — conflicting); only insurance-expiration alerts, no named sub compliance module per one comparison — [smallgctools Buildertrend vs Contractor Foreman](https://smallgctools.substack.com/p/buildertrend-vs-contractor-foreman); [findstack Contractor Foreman](https://findstack.com/products/contractor-foreman/reviews)

### Inferences
- FiveStarCapital already enforces "unsigned sub = no payment" in the DB; the Buildertrend pattern suggests adding: sub-initiated payment requests against a signed contract, conditional waiver attached to each payout and unconditional waiver on clearing, and COI/license expiry dates on the sub record that block new contracts/payouts when expired (Knowify-style alerts). Bid requests matter less since subs are a known roster, but a "send scope to 2-3 subs for price" could feed sub cost overrides.

### Gaps
- ACH fees for paying subs via Buildertrend not found. JobTread sub payment capabilities not confirmed.

## Scheduling

### Takeaway
Buildertrend's scheduler is the reference: workdays + workday exceptions, dependencies with critical path on Gantt, a baseline snapshot showing planned vs actual and slips, and sub confirmation requests (confirm/decline) tracked per task. Projul gets praise for multiple schedule views; Gantt is tier-gated there.

### Cited Findings
- Buildertrend default workdays; Workday Exceptions for holidays/closures/extra weekend work; dependencies; critical path toggle on Gantt shown in blue — [Buildertrend Advanced Schedule Overview](https://buildertrend.com/help-article/advanced-schedule-overview/); [Buildertrend Schedule Overview](https://buildertrend.com/help-article/schedule-overview/)
- Buildertrend baseline: set from Baseline tab once initial schedule is complete; shows expected vs actual start, durations, slips/shifts — [Buildertrend Advanced Schedule Overview](https://buildertrend.com/help-article/advanced-schedule-overview/)
- Buildertrend sub confirmations: after assigning a sub to a task, a confirmation request goes to their email; they confirm or decline; tracked in Confirmations tab — [Buildertrend Schedule Overview](https://buildertrend.com/help-article/schedule-overview/)
- Changing the default work week requires exporting a template, deleting and re-importing the schedule — [Buildertrend Advanced Schedule Overview](https://buildertrend.com/help-article/advanced-schedule-overview/)
- TeamGantt (competitor) claims Buildertrend supports only two dependency types — unverified — [TeamGantt vs Buildertrend](https://teamgantt.com/compare/buildertrend)
- One 2026 review claims Buildertrend added AI-powered schedule optimization and a rebuilt mobile app — [stackvett Buildertrend review](https://stackvett.com/buildertrend-review/) (third-party, unverified)
- Projul: seven schedule views; Gantt, client portal, change orders, job costing, QBO sync gated to Core+ — [estimatorsuite Projul review](https://estimatorsuite.com/reviews/projul/); [contractorstackhq Projul pricing](https://contractorstackhq.com/projul-pricing)

### Inferences
- For 100%-subbed landscape installs, the highest-value piece is sub confirm/decline per scheduled task plus automatic downstream shift and a client-facing simplified timeline; full critical-path Gantt is secondary.

### Gaps
- Whether a sub decline auto-shifts successors in Buildertrend is undocumented. Client-facing schedule detail levels not confirmed.

## Daily logs, photos, to-dos, warranty/punch, RFIs

### Takeaway
All major tools have daily logs shared selectively with clients/subs; Houzz Pro adds auto weather and voice-to-text; Buildertrend now lets clients choose which daily-log activity notifies them and generates AI weekly client updates.

### Cited Findings
- Houzz Pro daily logs can be shared with team, clients and subs; newer logs add automatic weather and voice-to-text — [Houzz Pro project management](https://pro.houzz.com/for-pros/feature-project-management); [Houzz help](https://pro.houzz.com/pro-help/r/how-to-use-your-project-dashboard-for-clients)
- Buildertrend 2026 update: customizable notification preferences so clients choose which daily-log activity triggers alerts — [stackvett Buildertrend review](https://stackvett.com/buildertrend-review/)
- Buildertrend Complete tier (per one review) includes warranties — [buildoutreach Buildertrend review](https://toolkit.buildoutreach.io/blog/buildertrend-review.html)
- JobTread lists tasks, daily logs, warranties among build-phase tools — [followupcrm remodeling tools](https://www.followupcrm.com/blog/remodeling-contractor-software); [contractorsoftwarehub JobTread](https://www.contractorsoftwarehub.com/jobtread-review/)

### Inferences
- Client-tunable notifications are worth copying to avoid notification fatigue.

### Gaps
- RFI and punch-list workflows not surfaced in search results for these residential tools (RFIs are mostly a commercial feature).

## Job costing, WIP, billing, payments, financing

### Takeaway
Budget vs actual by cost code is table stakes; Buildertrend added an enhanced WIP report (percent complete, earned revenue, over/under billing); Knowify leads on AIA/progress billing with retainage; card fees ~2.99% at Buildertrend with optional pass-through; Wisetack consumer financing appears in Builder Prime (and Jobber/Housecall Pro), not confirmed for JobTread.

### Cited Findings
- Buildertrend 2026 enhanced WIP report: percent complete, earned revenue, over/under billing — [connecteam Buildertrend review](https://connecteam.com/reviews/buildertrend/)
- Buildertrend card processing: 2.99% per client payment; fee can be added to client's total; no Amex; contractor responsible for fee-passing compliance — [Buildertrend Payments: receiving client payments](https://buildertrend.com/help-article/buildertrend-payments-receiving-client-payments/)
- CoConstruct let builders absorb or pass ACH/card fees to clients — [CoConstruct passing fees](https://www.coconstruct.com/learn-construction-software/passing-fees-to-clients)
- Knowify: G702/G703 pay apps, retainage tracking, cost codes for labor/materials/equipment/subs, QBO sync; some sources say split retainage/auto retainage release not offered — [constructionbids AIA billing](https://constructionbids.ai/blog/best-aia-billing-software-contractors-2026); [aparbooks AIA billing](https://aparbooks.com/blog/best-aia-billing-software/)
- QuickBooks Online has progress invoicing but no AIA pay apps, SOV or auto retainage — [constructionbids AIA billing](https://constructionbids.ai/blog/best-aia-billing-software-contractors-2026)
- JobTread vendor bills reconciled with POs, variance by category/phase/item — [servicebusinessacademy](https://servicebusinessacademy.org/top-10-best-jobtread-alternatives-in-2026/)
- JobTread lists homeowner financing and online payments under customer experience — [contractorsoftwarehub JobTread](https://www.contractorsoftwarehub.com/jobtread-review/) (which financing partner JobTread uses is unverified; no search result tied it to Wisetack)
- Builder Prime integrated payments: card, ACH, check, mobile check capture; financing via Wisetack — [slabwise Builder Prime review](https://slabwise.com/reviews/builder-prime-review); [socialatoz Builder Prime](https://www.socialatoz.com/software/builder-prime/)
- Wisetack financing on quotes in Jobber; Housecall Pro gates Wisetack to MAX tier ($329/mo) — [servicebusinessacademy](https://servicebusinessacademy.org/top-10-best-jobtread-alternatives-in-2026/)

### Inferences
- FiveStarCapital's milestone billing with CSLB deposit cap is simpler than AIA; retainage is unlikely needed for residential. A WIP-style "billed vs earned vs cost-to-date" per project is the valuable report. Offering ACH free and passing card fee (where legal in CA) mirrors Buildertrend; Wisetack is the common financing partner.

### Gaps
- ACH fee amounts for Buildertrend/JobTread not found.

## Client portal, messaging, notifications

### Takeaway
Client portals converge on: schedule, selections, CO signing, payments, photos, daily logs, messages, documents. Buildertrend adds AI-written weekly client updates; Houzz Pro's dashboard adds floor plans/mood boards.

### Cited Findings
- Buildertrend portal: view schedules, approve selections, sign COs, make payments, access photos from one dashboard; AI "Client Updates" auto-generate weekly progress updates — [augmentedtrades AI client portals](https://augmentedtrades.com/ai-client-portals-builders-remodelers-2026/); [connecteam](https://connecteam.com/reviews/buildertrend/)
- Houzz Pro dashboard sections: Messages, Contracts, Financials, Selection Boards, Mood Boards, 3D Floor Plans, Tasks, Schedule, Files & Photos, Daily Logs — [Houzz help: dashboard for clients](https://pro.houzz.com/pro-help/r/how-to-use-your-project-dashboard-for-clients)
- JobTread portal seats free for customers/subs/vendors — [estimatorsuite](https://estimatorsuite.com/blog/jobtread-pricing-change-2026/)
- Projul and Knowify gate the client portal to upper tiers (Core+ / Enterprise) — [contractorstackhq Projul](https://contractorstackhq.com/projul-pricing); [sourceforge Knowify](https://www.sourceforge.net/software/product/Knowify)

### Inferences
- An AI weekly client update drafted from daily logs/photos/schedule changes, reviewed by the PM before sending, is a strong borrowable idea.

### Gaps
- Two-way SMS messaging specifics not confirmed for any vendor.

## Reporting, integrations, mobile

### Takeaway
QuickBooks Online is the universal integration; JobTread is notable for an April 2026 AI Connector (MCP-style) letting AI tools like Claude operate the account.

### Cited Findings
- JobTread AI Connector (2026-04-13) lets AI tools like Claude connect directly to a JobTread account — [JobTread product update](https://jobtread.com/product-updates/2026-04-13-job-tread-ai-connector)
- JobTread QBO: time entry rates map to QBO employee compensation (2026-02-12); also QuickBooks Desktop integration page exists — [JobTread update](https://www.jobtread.com/product-updates/2026-02-12-sync-time-entry-rates-to-qbo-payroll); [JobTread QB Desktop](https://www.jobtread.com/quickbooks-desktop)
- Projul: QuickBooks Desktop, Spanish support and geofencing locked to $14,388/yr Pro plan — [softwareadvice Projul](https://www.softwareadvice.com/construction/projul-profile/)
- Knowify typically run alongside QuickBooks, books stay in QB — [constructionbids](https://constructionbids.ai/blog/construction-billing-software-progress-invoicing-guide)
- JobTread mobile: available on Apple/Android; a competitor says it is a web app in the browser — [JobTread features](https://www.jobtread.com/features); [Projul on JobTread pricing](https://www.projul.com/blog/jobtread-pricing)

### Inferences
- Exposing FiveStarCapital data through an AI/MCP connector mirrors JobTread's direction and fits Tim's Claude-heavy workflow.

### Gaps
- Xero support not confirmed for most.

## Pricing, target size, reviews

### Takeaway
Buildertrend is the expensive incumbent (~$499-$1,099+/mo, price and learning curve are top complaints, support praised); JobTread moved in 2026 to $199/mo base + per-user with free portal seats and top G2 scores; Contractor Foreman is the budget pick (~$49+/mo); Projul flat-rate $199-$1,199/mo; Builder Prime ~$300/mo platform + per user; Knowify ~$99+/mo; Houzz Pro ~$99-$399/mo. CoConstruct is being phased out into Buildertrend.

### Cited Findings
- Buildertrend: Essential ~$499/mo, Advanced ~$799, Complete ~$1,099 (annual) per one review; tier contents conflict across sources — [buildoutreach](https://toolkit.buildoutreach.io/blog/buildertrend-review.html)
- Buildertrend complaints: price (loudest), renewal increases, steep learning curve; support praised; one quote required 1-year minimum and Tier 1/2 support at $100/$300 per month; Buildertrend doesn't publish standard pricing — [connecteam](https://connecteam.com/reviews/buildertrend/); [GetApp Buildertrend](https://www.getapp.com/construction-software/a/buildertrend/reviews/); [BBB](https://www.bbb.org/us/ne/omaha/profile/computer-software/buildertrend-solutions-0714-300027310/customer-reviews)
- Capterra Buildertrend ~2,489 reviews, 94% positive sentiment; GetApp: 59% of 155 price/value comments positive — [Capterra](https://www.capterra.com/p/70092/Buildertrend/); [GetApp](https://www.getapp.com/construction-software/a/buildertrend/reviews/)
- G2: Buildertrend 4.3/5 (175 reviews); JobTread 5.0/5 (65 reviews), rated higher on ease of use, setup, support — [G2 Buildertrend vs JobTread](https://www.g2.com/compare/buildertrend-vs-jobtread)
- JobTread 2026: $199/mo base incl. 1 user; added users $20 (2-10), $15 (11-20), $10 (21-30), $5 beyond; sources disagree on annual discount — [estimatorsuite](https://estimatorsuite.com/blog/jobtread-pricing-change-2026/); [G2 JobTread pricing](https://www.g2.com/products/jobtread/pricing)
- CoConstruct: no longer sold; existing customers can add projects through 2027-03-31, after which new projects must be created in Buildertrend; JobTread blog says Buildertrend notices require migrations to begin by 2027-06-30 (not officially verified); historical data said to remain accessible; existing pricing months 1-3 then matched Buildertrend package — [CoConstruct migration](https://coconstruct.com/migration); [JobTread press release](https://www.jobtread.com/news/jobtread-opens-a-migration-path-for-builders-facing-the-coconstruct-phase-out); [Projul migration guide](https://projul.com/blog/coconstruct-shutdown-migration-guide/)
- Contractor Foreman: $49-$332/mo annual banded by users; plans differ mainly by user count — [findstack](https://findstack.com/products/contractor-foreman/reviews); [dupple](https://dupple.com/reviews/contractor-foreman)
- Projul: Starter $199/mo (3 users), Core $399, Core+ $599, Pro $1,199 (annual), flat-rate no per-user — [contractorstackhq](https://contractorstackhq.com/projul-pricing)
- Builder Prime (checked Oct 2026): $300/mo platform + $60/core user + $10/field user; another listing $399 (3 core users)/$747 (5 core users + Bolt Insights AI) — [ustechautomations Builder Prime vs JobTread](https://ustechautomations.com/resources/blog/builder-prime-vs-jobtread-2026); [tile.marketing](https://tile.marketing/blog/top-5-crms-kitchen-bath-remodeling-companies)
- Knowify: Core ~$99/mo annual (1 user), Advanced ~$329/mo (10 users); other figures $149/$186 conflict — [constructionbids](https://constructionbids.ai/blog/best-aia-billing-software-contractors-2026)
- Houzz Pro: Design $99, Pro $199, Teams $399+ per one site; others cite $249 or $399 entry — [softwarefinder](https://softwarefinder.com/construction/houzz-pro-software); [GetApp Houzz Pro](https://www.getapp.com/construction-software/a/houzz-pro/pricing/)

### Inferences
- Tiering pain (portal, COs, Gantt gated behind upper tiers) is a recurring complaint pattern; an in-house app avoids it entirely.

### Gaps
- Reddit sentiment unavailable (reddit blocked). G2/Capterra individual review text not read directly.

## Standout UX ideas worth borrowing

### Takeaway
A shortlist synthesized from the above findings.

### Cited Findings
- Auto-invoice on client CO approval (Buildertrend) — [contractortoolstack](https://contractortoolstack.com/software/buildertrend/)
- Client-submitted CO requests from the portal (Buildertrend) — same source
- Sub confirm/decline per scheduled task, Confirmations tab (Buildertrend) — [Buildertrend Schedule Overview](https://buildertrend.com/help-article/schedule-overview/)
- Baseline vs actual with slip display (Buildertrend) — [Buildertrend Advanced Schedule](https://buildertrend.com/help-article/advanced-schedule-overview/)
- Sub payment request from signed PO + mass-applied lien waivers (Buildertrend) — [Buildertrend help](https://helpcenter.buildertrend.net/en/articles/6811623-mass-apply-lien-waivers-to-bills-pos)
- Compliance expiry alerts (Knowify) — [Knowify subcontractor management](https://knowify.com/?p=29781)
- AI weekly client updates; client-chosen notification preferences (Buildertrend) — [augmentedtrades](https://augmentedtrades.com/ai-client-portals-builders-remodelers-2026/); [stackvett](https://stackvett.com/buildertrend-review/)
- Daily logs with auto weather + voice-to-text (Houzz Pro) — [Houzz Pro project management](https://pro.houzz.com/for-pros/feature-project-management)
- Floor plan/mood board items become proposal lines (Houzz Pro) — [Houzz 3D floor plan](https://pro.houzz.com/for-pros/feature-3d-floor-plan)
- Speed-to-lead instant text+email (Builder Prime) — [Builder Prime](https://www.builderprime.com/industries/remodeling)
- Free unlimited portal seats; budget-first single ledger; AI connector (JobTread) — [estimatorsuite](https://estimatorsuite.com/blog/jobtread-pricing-change-2026/); [JobTread AI connector](https://jobtread.com/product-updates/2026-04-13-job-tread-ai-connector)
- WIP report with over/under billing (Buildertrend) — [connecteam](https://connecteam.com/reviews/buildertrend/)

### Inferences
- Highest-leverage for FiveStarCapital given 100% subcontracting: (1) sub schedule confirmations, (2) sub payment requests gated by signed contract + lien waiver + valid COI, (3) CO auto-invoice and auto sub-contract amendment on client signature, (4) PM-reviewed AI weekly client update, (5) per-project WIP (billed vs cost vs earned) tile.

### Gaps
- None of the products surfaced landscape-specific features (plant lists, irrigation zones, plant warranty by species); landscape-specific tools (e.g., LMN, Aspire, SynkedUP) were out of scope here.
