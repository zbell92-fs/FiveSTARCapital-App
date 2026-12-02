# General Contracting & Construction Management Practices and Software (beyond Procore)

Scope: how GCs manage subs, bids, contracts, changes, billing, compliance and project controls, and which of these a small Sacramento design-build landscape GC (two sister companies, 100% subcontracted field work, residential homeowners) could adapt. Researched 2026-12-02.

Method note: Research was done with web search snippets. Direct page fetches to cslb.ca.gov, hklaw.com and foley.com were blocked by this session's network policy, so California statute details come from search-result summaries of CSLB pages, Justia/FindLaw code text and law-firm alerts, not the full pages. Exact statutory wording should be checked on leginfo.legislature.ca.gov before it goes into contract templates.

## 1. Bid management: inviting subs, leveling, scope sheets, awarding

### Takeaway
Commercial bid tools (BuildingConnected, with TradeTapp for prequalification) are built around one idea a small firm can copy: send the same scoped line-item bid form to several subs, so the bids can be compared line by line and the winner turned into a subcontract. The network, marketing and risk-scoring layers are overkill at this firm's size.

### Cited Findings
- BuildingConnected Pro builds bid packages (an invitation to bid, or ITB) from project details, design files and custom bid forms. Autodesk's headline claim is "get bids out the door in under 10 minutes." — [Autodesk BuildingConnected Pro](https://www.autodesk.com/products/building-connected-pro/overview)
- Custom bid forms can carry "scope-specific line items for the subcontractor to complete." — [Autodesk UK product page](https://www.autodesk.com/uk/products/building-connected-pro/overview)
- Bid leveling "ensure[s] the subcontractors you've invited to a project are all pricing the same scopes or services. It enables you to compare bids apples to apples." A sub's bid is never shown to other subs. — [BuildingConnected support](https://support.buildingconnected.com/hc/en-us/articles/360018938534)
- Scope sheets can be edited after bids arrive, and unsolicited bids can be included in leveling. — [SelectHub BuildingConnected](https://www.selecthub.com/p/construction-bidding-software/buildingconnected/)
- TradeTapp is Autodesk's subcontractor prequalification product. Subs fill out the prequal questionnaire on the same platform they bid from. Company, financial, safety and insurance data flows into BuildingConnected, and automated qualification results are shown to estimators before they pick a sub. — [Autodesk blog: bid management & qualification](https://www.autodesk.com/blogs/construction/bid-management-qualification-workflows/)
- Prequal questionnaires can be customized. A review says a paid add-on team will review and rate sub financials (the review's product name for the add-on is unreliable). — [SelectHub](https://www.selecthub.com/construction-bidding-software/buildingconnected/)
- GetApp lists pricing from about $3,600/yr. Reviewers report a steep learning curve and limited customization. — [GetApp BuildingConnected](https://www.getapp.com/construction-software/a/buildingconnected/); [SelectHub vs SmartBid](https://www.selecthub.com/construction-bidding-software/buildingconnected-vs-smartbid/)

### Inferences
- What to adapt: a "Request sub pricing" action on a draft quote. It sends selected quote lines (the scope sheet) to 2–3 subs in a trade through the existing tokenized public link pattern (like /sign/<token>). The sub enters cost per line plus exclusions and inclusions. Staff see a leveling grid (subs as columns, lines as rows, low cost highlighted, missing lines flagged). Awarding writes the winning cost into the quote lines or the price-book override, and mark_quote_sold then builds that sub's contract. This fits the existing rule that subs see COST only.
- Most landscape work is priced from the price book, not bid out, so bid requests should be optional and per-line (for example a one-off pool, outdoor kitchen or masonry scope), not a mandatory stage.
- Prequalification can be a light checklist on the subcontractor record (CSLB license number and class, workers' comp or exemption, general liability COI, W-9, signed master agreement), not scored questionnaires.

### Gaps
- No independent data on how much leveling software improves bid prices. Autodesk's "100% more bids" figure is vendor self-reported.
- Did not research other bid tools (Procore Bid Management is covered elsewhere; SmartBid, Pantera, iSqFt/ConstructConnect).

## 2. Subcontract management: scopes, SOV, retainage, sub pay apps, lien waivers, COI, prequal

### Takeaway
GC accounting systems (Sage 100 Contractor, Sage Intacct Construction, Foundation) treat each subcontract as a commitment with its own schedule of values (SOV), retention rate, change orders and compliance items. They block payment when a lien waiver or insurance item is missing or expired. That "compliance gate on payout" is the most valuable idea for this firm, and it extends the existing "unsigned sub = no payment" trigger.

### Cited Findings
- Sage 100 Contractor "helps you avoid subcontractor overpayment by monitoring for retention, approved and open change orders, expired Workers' Compensation, liability insurance, safety certification, and more." Retention tracking, insurance withholds, charge-backs, lien tracking and lien waivers are integrated with accounts payable. — [Sage 100 Contractor](https://www.sage.com/en-us/cp/sage-100-contractor-for-customers/)
- Sage 100 Contractor withholds retention at the rate on the subcontract record and keeps it out of invoice aging. — [Sage help: AP retention](https://help-sage100contractor.na.sage.com/Sage100Contractor/US/26_1/Content/Modules/4-Accounts%20Payable/About%20accounts%20payable%20retention.htm)
- Issued purchase orders and subcontracts become committed costs. Sage suggests the Committed Costs report to confirm subcontracts haven't exceeded budget. — [Sage help: verifying subcontract balances](https://help-sage100contractor.na.sage.com/Sage100Contractor/US/26_1/Content/Modules/4-Accounts%20Payable/Verifying%20subcontract%20balances.htm)
- Sage Intacct Construction creates lien-waiver compliance records. When a signed waiver comes back, staff mark the record received. If it doesn't come back, "you can withhold future payments from the vendor." — [Sage Intacct lien waiver compliance overview](https://www.intacct.com/ia/docs/en_US/help_action/Construction/Lien_waivers/lien-waiver-compliance-overview.htm)
- A third-party site says Sage 100 Contractor and Deltek ComputerEase enforce automated AP holds for expired insurance and missing lien waivers. This is not confirmed in Sage's own docs. — [ConstructionCoverage](https://constructioncoverage.com/?p=31033)
- Siteline (a subcontractor-side billing tool) generates G702/G703 and custom GC pay app forms. It handles prior billing, retainage and stored materials, and generates, sends, signs and tracks lien waivers, including lower-tier waivers, with automated reminders. It says it has digitized 23,000+ forms from 17,000+ GCs and connects to Oracle Textura and Procore Pay. — [Siteline FAQ](https://www.siteline.com/faq); [Siteline lien waiver](https://www.siteline.com/l/lien-waiver); [Siteline CA lien waiver page](https://www.siteline.com/lien-waiver/california)
- California waivers must substantially follow the statutory forms: Conditional Waiver and Release on Progress Payment (Civ. Code §8132), Unconditional on Progress Payment (§8134), Conditional on Final Payment (§8136), Unconditional on Final Payment (§8138). — [CSLB: Conditional and Unconditional Waiver and Release Forms](https://www.cslb.ca.gov/consumers/legal%5Fissues%5Ffor%5Fconsumers/mechanics%5Flien/Conditional_And_Unconditional_Waiver_Release_Form.aspx); [LCW: what and why of conditional waivers](https://lcwlegal.com/news/california-construction-payments-the-what-and-why-of-conditional-waivers-releases)
- A conditional release is binding only if there is evidence the claimant was paid. An unconditional release is enforceable once signed, even if the claimant has not been paid. — [CSLB waiver forms page](https://cslb.ca.gov/consumers/legal_issues_for_consumers/Mechanics_Lien/Conditional_And_Unconditional_Waiver_Release_Form.aspx); [FindLaw Civ. Code §8138](https://codes.findlaw.com/ca/civil-code/civ-sect-8138/)
- COI tracking: a certificate alone does not make you an additional insured. That status needs an endorsement to the policy, so tools should check endorsements, not just dates. — [Billy COI tracking for GCs](https://billyforinsurance.com/coi-tracking-software-for-general-contractors/); [Highwire](https://www.highwire.com/blog/contractor-insurance-verification)
- Typical expiry reminder cadence is 90/60/30/7 days before expiry, or a vendor email 60 days out that escalates only if ignored. — [ExpirationReminder](https://www.expirationreminder.com/blog/coi-tracking-software); [BCS starter guide](https://www.getbcs.com/blog/starters-guide-to-coi-tracking-software-for-general-contractors-managing-subcontractors)
- Billy says it cannot verify additional-insured wording automatically. BCS advertises tracking additional-insured status across projects. Small GCs often start with a spreadsheet of sub, policy numbers, expiry dates and renewal status. — [Billy](https://billyforinsurance.com/coi-tracking-software-general-contractors/); [BCS construction COI tracking](https://www.getbcs.com/construction-coi-tracking)

### Inferences
- What to adapt:
  - **Sub compliance record.** Store CSLB license number, class and expiry; GL COI expiry and an additional-insured endorsement checkbox; workers' comp policy or a CSLB exemption; W-9; and the signed master agreement. Show status chips (OK / expiring in 30 days / expired) and send reminders at 60/30/7 days. An expired item should block new sub contracts and payouts, the way an unsigned contract does today.
  - **Lien waiver gate on payouts.** Before paying a sub, generate a Conditional Progress waiver (§8132) for the amount, sign it on the existing /sign/<token> flow, and pay. After the check or ACH clears, request the Unconditional Progress waiver (§8134). Use §8136/§8138 for final payment. Track "unconditional waiver outstanding" as a task, and keep waivers attached to the project so the homeowner can be shown that the subs are paid.
  - **Sub contract SOV.** Sub contract lines already come from quote lines at cost, and those lines are effectively the SOV. Sub pay requests can be "% complete per line" or milestone-based. Retention on subs is optional for small residential jobs. If used, keep it within the CA rules in section 8.
- The sub pay-app side (Siteline) solves a commercial problem (subs filling out many GC forms). For this firm, the sub "pay request" can be a one-tap "request payment for milestone X" in the sub portal.

### Gaps
- Could not fetch Foundation Software or Sage Intacct subcontract feature pages in detail. Foundation's compliance and payment-hold specifics are unverified.
- Levelset (now part of Procore) lien waiver exchange specifics were not retrieved directly. Only its CA prelim notice and prompt-payment guides surfaced.
- Did not verify whether the CSLB statutory waiver form text is available as a machine-readable template.

## 3. Change management: change events, PCOs, owner vs sub COs, markups, approvals, budget and schedule ties

### Takeaway
Enterprise tools split a change into stages: a change event or Potential Change Order (PCO) is opened, which hits budget and forecast immediately, and is later converted into an owner CO (revenue) and one or more sub COs (cost). Each change carries a scope type (in scope / out of scope / budget-only / contingency). The small-firm version: every CO records both the client price change and the linked sub cost changes, and pending COs show in the forecast before they're signed.

### Cited Findings
- In Autodesk Build Cost Management, "Potential Change Orders (PCOs) are the starting point of any budget or cost change. You can generate other change orders from a PCO." Scope options are In Scope, Budget Only, Out of Scope and Contingency. Leaving the Estimated, Proposed and Committed columns empty makes a change budget-side only. — [Autodesk Build help: PCOs](https://help.autodesk.com/cloudhelp/ENG/Build-Cost/files/change-orders/Cost_Potential_Change_Orders.html)
- Setting a PCO to Open triggers the budget and cost calculations in the overview. Forecast final cost = projected cost + forecast adjustments. — [Autodesk Build help: PCOs](https://help.autodesk.com/cloudhelp/ENG/Build-Cost/files/change-orders/Cost_Potential_Change_Orders.html); [Autodesk cost management workflow](https://construction.autodesk.com/workflows/construction-cost-management)
- Release notes: PCOs or budget transfers can be generated from a forecast adjustment (Sept 2025), and a PCO can be created without linking budget or cost items (Nov 2025). — [Autodesk release notes Sept 2025](https://blogs.autodesk.com/bim360-release-notes/2025/09/09/bim-360-cost-management-september-2025/); [Nov 2025](https://blogs.autodesk.com/bim360-release-notes/2025/11/18/bim-360-cost-management-november-2025/)
- CA home improvement law: the contract "and any changes to the contract must be in writing and signed by all parties." — [CSLB Home Improvement Contracts consumer guide](https://cslb.ca.gov/Resources/GuidesAndPublications/HomeImprovementContractsConsumerGuide.pdf)
- New CA SB 440 (Civ. Code §8850 et seq.) sets a claim-resolution process for private-works claims for time extensions, delay-damage relief and extra compensation, for contracts entered on or after Jan 1, 2026. Contracts may add "reasonable change order, claim, and dispute resolution procedures" that don't conflict with its timeframes. — [JD Supra: CA retention cap and change-order dispute requirements](https://www.jdsupra.com/legalnews/california-to-implement-retention-cap-5550315/); [Lathrop GPM](https://www.lathropgpm.com/insights/california-overhauls-private-sector-construction-payment-practices/)
- Change orders stuck in approval are cited as a common cause of underbilling. — [ServiceTitan WIP report](https://www.servicetitan.com/blog/wip-report-mastery)

### Inferences
- What to adapt (the firm already has COs with commission tiers and PM approval):
  - **CO lifecycle.** Draft (a "potential CO" a PM logs from the field with a photo) → priced (cost from price book or sub quote, markup to price, live cost % against the 52/61% tiers) → PM approved → sent to client → client signed → sub CO(s) auto-generated → billed.
  - **Scope type field.** Client-paid / internal absorbed (already flags Tim) / sub back-charge / credit (deduct). Back-charges against a sub are a common GC feature for things like damage or re-work and could feed into sub payouts.
  - **Schedule impact field** (days added) on each CO, shown to the client before signing. This also gives a record for SB 440-style time-extension claims.
  - **Pending COs in the project forecast** (projected price and cost including unsigned COs), so PMs see margin before signing.
- Whether SB 440 applies to small residential home improvement contracts was not confirmed. The firm should ask counsel and may want a simple written CO/claim procedure in its contract template anyway.

### Gaps
- Did not retrieve Autodesk Build's exact handling of owner CO vs subcontract CO conversion or markup settings.
- SB 440's residential applicability, thresholds and timelines are not confirmed (law-firm summaries only).

## 4. Owner billing: AIA G702/G703 vs milestone, retainage, draws, financing

### Takeaway
AIA G702/G703 pay apps (percent-complete per SOV line, less retainage, less previous billings) are the commercial standard. CA home improvement law instead requires a payment schedule tied to work actually done, plus the down payment cap. For this firm, milestone billing tied to defined work stages is the legally aligned model. Borrowing the G703 continuation-sheet concept (billed to date and balance per line) still helps clients and lenders.

### Cited Findings
- G702 is the summary (contract sum, change orders, work completed to date, retainage, amount due this period). G703 is the continuation sheet listing the schedule of values. — [Autodesk blog: G702 and G703 in AIA billing](https://www.autodesk.com/blogs/construction/g702-g703-forms-aia-billing/); [Siteline: how to fill out G702](https://www.siteline.com/blog/how-to-fill-out-an-aia-g-702-form)
- AIA's payment application procedure document describes the process. — [AIA Payment Application Procedure (PDF)](https://content.aia.org/sites/default/files/2017-02/Payment%20Application%20Procedure.pdf)
- CA home improvement down payment can't exceed $1,000 or 10% of the contract price, whichever is less, excluding finance charges (BPC §7159(d)(8)–(9)). It also applies to residential solar. — [CSLB Home Improvement Contracts consumer guide](https://cslb.ca.gov/Resources/GuidesAndPublications/HomeImprovementContractsConsumerGuide.pdf); [CSLB Industry Bulletin: Progress Payment Restrictions](https://www.cslb.ca.gov/Resources/IndustryBulletins/2022/Industry_Bulletin_Progress_Payment_Restrictions.pdf)
- Contractors generally can't take payment for work or materials before they're done or delivered. The contract needs a payment schedule showing each payment and the work it covers. The contract must have a "Down Payment" heading with a boldface notice of the cap. — [CSLB Industry Bulletin](https://www.cslb.ca.gov/Resources/IndustryBulletins/2022/Industry_Bulletin_Progress_Payment_Restrictions.pdf)
- There is a blanket performance and payment bond exception, but only a few licensees have it. — [CSLB Industry Bulletin](https://www.cslb.ca.gov/Resources/IndustryBulletins/2022/Industry_Bulletin_Progress_Payment_Restrictions.pdf)
- SB 61 (Civ. Code §8811): for private contracts entered on or after Jan 1, 2026, retention is capped at 5% of each payment and 5% of the contract price. The cap can't be waived, a prevailing party gets attorneys' fees, and negotiated reductions below 5% must be flowed down to subs. — [Stoel Rives](https://www.stoel.com/insights/publications/new-california-law-limits-retention-on-private-construction-projects-to-5); [O'Melveny](https://www.omm.com/insights/alerts-publications/california-s-new-5-retention-cap-for-private-construction-contracts-takes-effect-in-2026-what-contractors-and-owners-need-to-know/); [LegiScan SB61 text](https://legiscan.com/CA/text/SB61/2025)
- SB 61 residential carve-out: the cap does not apply to residential projects that are not mixed-use and are four stories or fewer (Stoel; the Senate Judiciary analysis says "less than five stories"). Allen Matkins notes "residential" is not defined in §8811. — [Stoel](https://www.stoel.com/insights/publications/new-california-law-limits-retention-on-private-construction-projects-to-5); [Allen Matkins](https://allenmatkins.com/real-ideas/how-to-prepare-for-5-retention-in-california-construction-contracts.html); [Senate Judiciary analysis](https://sjud.senate.ca.gov/media/1613)
- Billd (materials financing for subs): Billd pays the supplier directly, and the sub repays when the GC pays or within 120 days, whichever comes first. The term depends on project timeline and credit. Billd says pricing is transparent but publishes no rate in these sources. It is aimed at commercial subcontractors (a Procore partnership, and a "Pay App Advance" product). — [Billd materials financing](https://billd.com/contractor-materials-financing/); [Billd FAQ](https://billd.com/faqs/); [PYMNTS](https://www.pymnts.com/?p=1152707); [BusinessWire Pay App Advance](https://www.businesswire.com/news/home/20211026005105/en/Billd-Unveils-Pay-App-Advance-Product-To-Ease-Rising-Labor-Costs-on-Major-Commercial-Construction-Projects)

### Inferences
- The firm's model (CSLB deposit = 10% max $1,000, then milestone invoices) already matches CA law. Keep a validation that each milestone names the work it covers and that no milestone is billed ahead of completion (for example, require PM "milestone complete" with photos before invoicing).
- Single-family landscape installs fall under SB 61's residential carve-out (not mixed-use, under 4–5 stories). Retention on owner contracts is unusual in home improvement anyway. Retention the firm holds on its own subs is a contract choice. If used, keep it at 5% or below so it is safe if a job falls outside the carve-out (for example small commercial or HOA work), and release it promptly (see section 8).
- "Design-build-finance": for client financing, a G703-style statement (contract + COs, billed to date, paid, balance per milestone) is what lenders and financing partners ask for on draws. A printable "billing statement" per project is a low-cost add.
- Billd itself targets commercial subs. The relevant idea is that sub cash-flow pain is real, and paying subs fast after milestone payment (within 7 days) is a retention lever for good subs.

### Gaps
- Did not research consumer financing partners for residential landscape (GreenSky, Service Finance, Hearth, etc.) or lender draw-inspection workflows. That may be covered by another researcher.
- The exact SB 61 residential threshold wording differs across sources (four stories or fewer vs. fewer than five stories, which may be the same rule worded differently). Verify on leginfo.

## 5. Project controls: cost codes, budget vs committed vs actual, cost to complete, WIP, profit fade, dashboards

### Takeaway
The core GC control loop is budget (estimate) → committed (signed subcontracts and POs plus approved sub COs) → actual (invoiced or paid) → forecast (actual + cost to complete), compared monthly against billed revenue in a WIP schedule. For a fully subcontracted firm, committed cost is nearly the whole job cost, so this is cheap to compute and highly valuable.

### Cited Findings
- Sage 100 Contractor job costing estimates job profits with cost-to-complete and committed-cost reports comparing budgets, job costs and actuals by line item. — [Sage help: Working with Project Management](https://help-sage100contractor.na.sage.com/Sage100Contractor/US/26_1/Content/Modules/6-Project%20Management/Working%20with%20Project%20Management.htm)
- A WIP schedule compares percent-complete earned revenue with amounts billed. Overbilling means billing ahead of work (cash that's really a deferred obligation, and the risk is spending it, called "job-borrowing"). Underbilling means earned but not billed ("financing your customer"), often from slow invoicing or COs stuck in approval. — [Corpay construction WIP report](https://www.corpay.com/resources/blog/construction-wip-report); [ServiceTitan WIP mastery](https://www.servicetitan.com/blog/wip-report-mastery); [CMAA/Marcum WIP Schedules (PDF)](https://www.cmaanet.org/sites/default/files/resource/WIP%20Schedules.pdf)
- Profit fade/gain compares original estimated gross profit with the current projected gross profit and should be reviewed at least monthly. Example: a $2M contract at 20% estimated margin whose revised cost reaches $1.72M has faded 6 points to 14%. — [CFMA: how to read a WIP schedule](https://cafe.cfma.org/blogs/michael-dedo/2026/07/06/how-to-actually-read-a-wip-schedule); [Marcum (PDF)](https://www.marcumllp.com/wp-content/uploads/RobertMercado-ConstructionBusinessOwner-12122023.pdf)
- Red flags: estimated margin declining three periods in a row; actual costs rising while estimated cost to complete is unchanged; heavy overbilling on a nearly complete job. — [JMCO: WIP warning signs](https://www.jmco.com/articles/construction/what-your-wips-warning-signs-actually-mean/)
- Sureties look for patterns of underbilling and fade. Lenders check overbilling balances. — [Baker Tilly](https://www.bakertilly.com/insights/asking-the-right-questions-about-your-wip-schedule); [Forvis (PDF)](https://www.forvis.com/getmedia/fe038542-66f9-4f12-9e84-7ed876460e98/Taming%20Uncertainty%20With%20Your%20WIP.pdf)

### Inferences
- What to adapt:
  - **Per-project cost panel.** Sold price + signed COs = revised contract. Price-book cost at sale = original budget. Signed sub contracts + sub COs = committed. Sub payouts approved or paid = actual. Committed minus paid = remaining to pay subs. Then projected margin %, original margin %, and **fade** (difference in points), color-coded against the 52/60/61% thresholds the firm already uses for commissions and sales docking.
  - **Simple WIP list (company level, monthly).** Every active job with contract, % complete (cost-to-cost: paid-or-approved sub cost ÷ committed cost, or milestone-based), earned revenue, billed to date, over/under billed, and projected margin. This also helps with the sales "docked when job cost > 60%" rule and the >$50k midpoint milestone.
  - **Cost codes.** The price-book categories (hardscape, softscape, irrigation, lighting, drainage, design) can act as cost codes. No CSI MasterFormat needed.
- Alerts worth building: "job projected cost % crossed 60%," "committed exceeds budget on category X," "milestone complete but not invoiced > 3 days" (underbilling), "client paid but sub payout not issued within 7 days" (prompt pay).

### Gaps
- Foundation Software's WIP/job-cost reporting specifics were not retrieved.
- No benchmark data on typical margin fade for residential landscape design-build.

## 6. Field: daily reports, photos, inspections, punch lists, RFIs and submittals

### Takeaway
Raken and Fieldwire show what a good field log looks like: weather captured automatically, who was on site, notes and delays, photos auto-attached and searchable, and plan-pinned punch items with photo-backed PDF reports. Formal RFIs and submittals are commercial overhead. In residential design-build, they map to "client selections/approvals" and "design questions," which are worth a light version.

### Cited Findings
- Raken daily reports capture weather automatically (multiple times a day, customizable) at the top of every report. Crews log who was on site and hours, which roll up into manpower reports. Delays are logged in notes and an issues section. Photos and videos taken in-app attach automatically to the daily report and go into a gallery searchable by project and date. — [Raken daily reports](https://www.rakenapp.com/features/daily-reports); [Raken blog: weather delays](https://www.rakenapp.com/blog/using-construction-management-software-document-deal-weather-delays)
- Raken toolbox talks: a library of 100+ topics, with digital attendance signatures attached to the daily report. — [Raken: how to use safety tools](https://rakenapp.com/blog/how-to-use-rakens-safety-tools)
- A review says Raken lacks geofencing and scheduling tools. — [Connecteam Raken review](https://connecteam.com/reviews/raken/)
- Fieldwire punch lists are integrated with plan markups. Every task pins to a location on the drawings, deficiencies are documented with photos and markups, PDF reports can be generated, and the app works fully offline on paid tiers. Custom forms (inspections, QC) are a paid tier feature. — [ProjectManager: What is Fieldwire](https://www.projectmanager.com/blog/what-is-fieldwire); [Capterra Fieldwire](https://www.capterra.com/p/142801/Fieldwire/)
- Fieldwire pricing: free tier; Pro $54, Business $74, Business Plus $104 per user/month per Capterra, but Fieldwire's own blog cites Business at $64 (conflict unresolved). Reviewers call it steep for small teams. — [Capterra](https://www.capterra.com/p/142801/Fieldwire/); [Fieldwire blog](https://www.fieldwire.com/blog/best-work-order-management-software/)
- Formal multi-step submittal routing is "essential for commercial GC work and unnecessary overhead for residential remodels." Another source says those problems don't exist at small residential scale. — [The Contractor Matrix: PM software for small crews](https://www.thecontractormatrix.com/project-job-management-software/pm-software-for-small-crews); [Projul: best GC software](https://projul.com/blog/best-general-contractor-software/)

### Inferences
- Since the firm self-performs nothing, "daily report" really means **PM site-visit log**: auto weather (from the project address), which sub crew was on site (sub company + approximate headcount, no hours, consistent with the no-hour-tracking rule), progress against the milestone, issues and delays (weather / client / sub no-show / inspection / material), and photos with timestamp and GPS.
- **Photos** carry the most value for this firm. They prove milestone completion before invoicing, document pre-existing conditions (protects against damage claims), feed the warranty record, and give sales and marketing before/after images.
- **Punch list.** Items pinned to the design plan image or a photo, assigned to a sub, with a photo after the fix. The client walkthrough signs off the punch list, which can gate final payment and the PM's 1% closing-signatures payout.
- **RFIs/submittals → "Design questions" and "Selections."** Sub or PM asks a question on the design (RFI-lite). Client approves material and product selections (pavers, plants, fixtures) with a signature (submittal-lite). These protect against "that's not what I picked" disputes.
- Inspections/checklists: municipal inspections (already in Phase 3 permits) plus short QC checklists per scope (irrigation pressure test, base compaction, lighting test) are useful. Toolbox talks and safety are subs' responsibility as independent contractors, so skip.

### Gaps
- No Reddit primary threads retrieved (search surfaced vendor blogs). Field practitioner sentiment is thin.
- Did not compare photo apps (CompanyCam) — likely covered by another researcher.

## 7. Scheduling: CPM/Gantt, lookahead, sub coordination

### Takeaway
Full CPM scheduling is commercial-scale overhead. The transferable practices are a simple Gantt or sequence of sub phases per job, a 2–3 week lookahead that subs confirm, and automatic notification of the next trade when a predecessor finishes.

### Cited Findings
- Raken reviewers note it has no scheduling tools, so field-reporting tools and schedulers are often separate products. — [Connecteam Raken review](https://connecteam.com/reviews/raken/)
- Residential-focused platforms (Buildertrend $339–$829/mo; Contractor Foreman $49–$332/mo) are named as the small-firm alternative to Procore for scheduling, budgeting and client communication. Pricing comes from a competitor blog. — [Projul](https://projul.com/blog/best-general-contractor-software/); [The Contractor Matrix](https://www.thecontractormatrix.com/project-job-management-software/pm-software-for-small-crews)

### Inferences
- What to adapt: a schedule built from sold sub contracts (one bar per sub contract, ordered demo → grading/drainage → irrigation rough → hardscape → lighting → softscape → final), with dependencies. Add a "3-week lookahead" view across all jobs grouped by sub, so the firm sees one sub booked on overlapping jobs. Subs confirm start dates through the sub portal link. Weather-delay entries from the site log should push dependent bars.
- Show the client a simplified timeline (milestones only) in the client portal.

### Gaps
- Did not research Autodesk Build's or Fieldwire's scheduling modules, or last-planner/lookahead tooling specifically. Sources here are thin.

## 8. California-specific: CSLB home improvement contracts, prompt pay, retention, preliminary notices, mechanics liens

### Takeaway
For a CA residential prime contractor, the rules software must enforce are: home improvement contract content (down payment cap, payment schedule, mechanics lien warning, CSLB notice, 3-day cancel notice, written signed COs), prompt payment to subs (7 days after receiving progress payment, 10 days for retention), and statutory lien waiver forms. Preliminary notices are mainly what subs and suppliers send to the owner. The prime should expect and track them, since each one is a potential lien to clear with a waiver.

### Cited Findings
- **Contract basics.** A written contract is required for home improvement over $500 in labor and materials. The contract and all changes must be written and signed by all parties. The contract type must be identified in bold (Civ. Code §1689.7). — [CSLB consumer guide](https://cslb.ca.gov/Resources/GuidesAndPublications/HomeImprovementContractsConsumerGuide.pdf); [CSLB Contracting for Success](https://WWW.CSLB.CA.GOV/Resources/GuidesAndPublications/ContractingForSuccess.pdf)
- **Required notices** include a Mechanics Lien Warning (BPC §7159(e)(4)) and a CSLB notice explaining the Board's role in disputes. — [CSLB Warnings and Exceptions](https://www.cslb.ca.gov/consumers/hire_a_contractor/Home_Improvement_Contracts/Warnings_And_Exceptions.aspx); [CSLB Contracting for Success](https://WWW.CSLB.CA.GOV/Resources/GuidesAndPublications/ContractingForSuccess.pdf)
- **Right to cancel.** Three days generally applies unless the contract was negotiated at the contractor's place of business or is under $25. Cancellation is by written notice mailed before midnight of the third day. Seniors (65+) get five days. A seven-day notice applies to repair or restoration after a declared disaster. If the Notice of Cancellation is missing, the buyer may complain to CSLB. — [DCA Legal Guide K-10](https://www.dca.ca.gov/publications/legal_guides/k_10.shtml); [CSLB 2025 sample home improvement contract](https://www2.cslb.ca.gov/Resources/GuidesAndPublications/2025/SAMPLE%20HOME%20IMPROVEMENT%20CONTRACT.pdf); [Justia BPC §7159.10](https://law.justia.com/codes/california/code-bpc/division-3/chapter-9/article-10/section-7159-10)
- **Down payment and progress payments.** The down payment is capped at the lesser of 10% or $1,000. No payment ahead of work done or materials delivered. The contract needs a payment schedule naming the work each payment covers. Disaster rebuilds (e.g., 2025 LA wildfires) follow the same rules. — [CSLB Industry Bulletin](https://www.cslb.ca.gov/Resources/IndustryBulletins/2022/Industry_Bulletin_Progress_Payment_Restrictions.pdf)
- **Service and repair contracts** (under $750 total) are a separate lighter category. — [CSLB Warnings and Exceptions](https://www.cslb.ca.gov/consumers/hire_a_contractor/Home_Improvement_Contracts/Warnings_And_Exceptions.aspx)
- **Prompt payment to subs (BPC §7108.5).** Pay subs within 7 days of receiving each progress payment unless otherwise agreed in writing. It applies to private and public works. — [california.public.law BPC §7108.5](https://california.public.law/codes/ca_bus_and_prof_code_section_7108.5)
- **Retention to subs.** Per Levelset and JAMS, a GC must pay retention to subs within 10 days of receiving it. Withholding is allowed under Civ. Code §8814 for a good-faith dispute. Levelset cites a 2%/month late penalty (not verified in statute text). — [Levelset CA prompt payment FAQ](https://www.levelset.com/prompt-payment/california-prompt-payment-faqs/); [JAMS article (PDF)](https://www.jamsadr.com/files/uploads/documents/articles/la_lawyer-reeves-gibbs_past_due-jan.2011.pdf)
- **5% retention cap (SB 61, Civ. Code §8811)** for private contracts from Jan 1, 2026, with a residential carve-out (non-mixed-use, roughly four stories or fewer) and a bond exception. See section 4. — [Stoel Rives](https://www.stoel.com/insights/publications/new-california-law-limits-retention-on-private-construction-projects-to-5)
- **Preliminary (20-day) notice.** Claimants must serve it within 20 days after first furnishing work. It is required from nearly everyone not in direct contract with the owner. A vendor says it's optional under $400 (unverified). — [Justia Civ. Code §8204](https://law.justia.com/codes/california/code-civ/division-4/part-6/title-2/chapter-2/section-8204/); [Levelset CA 20-day notice](https://www.levelset.com/blog/california-20-day-preliminary-notice/)
- **Mechanics lien timing.** A direct contractor must record before the earlier of 90 days after completion or 60 days after a Notice of Completion/Cessation is recorded. Others get 30 days after such a notice. Foreclosure suit within 90 days of recording. Sources summarize this in varying detail. — [CSLB: if a mechanics lien is filed](https://www.cslb.ca.gov/consumers/legal_issues_for_consumers/mechanics_lien/If_A_Mechanics_Lien_Is_Filed_Against_You.aspx); [National Lien Services CA guide](https://www.nationallienservices.com/states/california/); [Stimmel Law procedural chart](https://stimmel-law.com/articles/mechanics-lien-law-claimants-procedural-chart-updates-july-2012/)
- **Statutory waiver forms** §§8132/8134/8136/8138 (see section 2). — [CSLB waiver forms page](https://www.cslb.ca.gov/consumers/legal%5Fissues%5Ffor%5Fconsumers/mechanics%5Flien/Conditional_And_Unconditional_Waiver_Release_Form.aspx)

### Inferences
- What to build into the app:
  - **Client contract template checklist**, validated before a contract or quote can be sent for signature: down payment ≤ min(10%, $1,000) (already a rule); a payment schedule where every milestone names its work; Mechanics Lien Warning; CSLB notice; Notice of Cancellation with a 3-day or 5-day (client 65+) variant, chosen by a client "senior" flag; license number shown; bold "Home Improvement" header. Change orders signed by client and company (already modeled as client signs → company countersigns).
  - **Prompt-pay timer.** When a client payment posts to a milestone, start a 7-day countdown for the related sub payouts (PM okay → Shamarie → check/ACH). Show it as overdue on the home dashboard. This maps onto the existing payout flow.
  - **Prelim notice inbox.** Log 20-day notices received from subs' suppliers (e.g., a stone or nursery supplier) per project. Show "open lien exposure" until a matching waiver is collected. Optionally record a Notice of Completion at job end, which shortens lien windows to 60/30 days. A "record NOC?" task at closeout is cheap.
  - **Lien release packet for the homeowner** at final: all sub unconditional final waivers plus supplier releases. This is a selling point ("we prove every sub was paid").
- The firm can largely ignore SB 61's cap on single-family work but should not exceed 5% sub retention, to stay safe on any mixed-use or commercial jobs.

### Gaps
- CSLB pages could not be fetched directly (network block), so the full list of BPC §7159 required contract elements (e.g., commercial general liability and workers' comp disclosure notices, the "Information about the Contractors' State License Board" text, the start/completion date description, and the 10-point type rules) was not verified item by item. Use the CSLB 2025 sample contract as the template source.
- The owner-occupied residential specifics for prelim notice and lien deadlines were not confirmed. One source says CA adds no extra residential formality.
- Whether a design-build firm's design contract alone (no construction) falls under §7159 was not researched.

## 9. Overkill vs genuinely valuable for a small residential design-build firm

### Takeaway
Worth building: compliance-gated sub payouts (signed contract + current COI/license + lien waivers), CO lifecycle with sub cost linkage, a budget/committed/paid/forecast panel with margin fade, CA contract and prompt-pay guardrails, photo-heavy PM site logs, punch lists, selections approvals, and a cross-job sub lookahead. Overkill: AIA G702/G703 pay apps for homeowners, formal RFI/submittal routing, CPM scheduling, bid-network marketplaces, scored prequalification, BIM, takeoff AI (unless plan volume justifies it), and commercial materials financing.

### Cited Findings
- Procore is "overkill for a four-person remodeling crew." Its pricing is based on annual construction volume, so small GCs can pay enterprise prices. One Reddit user managing $55M/yr reportedly paid about $55k/yr (secondhand). — [The Contractor Matrix](https://www.thecontractormatrix.com/project-job-management-software/pm-software-for-small-crews); [contractorschat: why small contractors ditch Procore](https://contractorschat-website.pages.dev/blog/procore-alternative-small-contractors/)
- Formal submittal routing is unnecessary overhead for residential remodels. — [The Contractor Matrix](https://www.thecontractormatrix.com/project-job-management-software/pm-software-for-small-crews)
- Takeoff tools: PlanSwift is about a $1,595 one-time license (G2). Togal.AI starts at $299/user/month (ConstructConnect 2026 guide). STACK pricing is quote-only. G2 ratings: STACK 4.5, PlanSwift 4.3, Togal 4.8 (60 reviews). LandOne Takeoff is a landscape and irrigation-specific takeoff tool. — [ConstructConnect AI takeoff guide 2026](https://www.constructconnect.com/blog/ai-powered-takeoff-and-estimating-software-a-contractors-guide-to-the-top-players-in-2026); [G2 PlanSwift vs STACK](https://www.g2.com/compare/planswift-vs-stack-takeoff-estimate); [TrustRadius LandOne vs STACK](https://www.trustradius.com/compare-products/landone-takeoff-vs-stack)
- Togal and PlanSwift market AI area/linear/count takeoff from floor plans. STACK's AI assists plan setup. These are vendor claims. — [Togal vs PlanSwift](https://togal.ai/vs/planswift); [PlanSwift vs STACK](https://www.planswift.com/?p=21491)
- Billd's financing is designed around commercial subcontractor cash flow (GC pay cycles, pay app advances). — [Billd](https://billd.com/contractor-materials-financing/)

### Inferences
- Priority list (value ÷ effort for this app, given existing tables):
  1. Sub compliance record + expiry alerts + payout block (extends the existing unsigned-sub trigger).
  2. CA statutory conditional/unconditional waivers on the existing signing flow, tied to each sub payout.
  3. Project cost panel (budget / committed / paid / forecast / margin fade) + company WIP list.
  4. Prompt-pay 7-day timer from client payment to sub payout.
  5. CO lifecycle upgrades: potential CO from field, schedule-days impact, back-charges/credits, pending COs in forecast.
  6. PM site log (auto weather, sub on site, delays, geo-timestamped photos) + punch list with client sign-off gating final.
  7. Client selections approvals (submittal-lite) and design questions (RFI-lite).
  8. Optional sub bid requests + leveling grid for non-price-book scopes.
  9. Cross-job sub lookahead schedule with sub confirmations.
  10. Later or never: G702/G703 output (only if a lender or commercial client demands it), AI takeoff (the designers produce the plans, so area measurement from design files may be easier than buying Togal; LandOne is the landscape-specific option to evaluate), materials financing.
- Since subs carry their own labor and safety, skip manpower hours, timecards, toolbox talks and equipment tracking.

### Gaps
- BuildOps was not researched. It is a commercial service-contractor (MEP) dispatch platform, likely relevant only for warranty/service tickets. Recommend skipping or covering it in a field-service research track.
- No primary Reddit r/Construction or r/ConstructionManagers threads were retrieved. Practitioner sentiment relies on blog summaries.
- No landscape-specific accuracy comparison of takeoff tools was found.
