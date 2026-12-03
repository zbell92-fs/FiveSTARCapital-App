# Client quote / proposal design research

Researched 2026-12-03 for the FiveStarCapital app (FiveSTAR Landscape + Capital Landscape).
Goal: client-facing quotes that look and work better than what competitors send, without breaking the
rules in `CLAUDE.md` (clients see PRICE only, never cost; CSLB deposit 10% max $1,000; 3/5-day cancel notice;
quotes priced for 30 days, dead after 90; no allowances; design fee credited 100% toward install).

Method note: web search only (direct page fetches were blocked in this cloud session for intercom.help,
help.getjobber.com, youraspire.com, synkedup.com, yardzen.com). Facts below come from vendor help centers,
vendor reports and trade press as summarized by search. **Almost every close-rate number in this space is
vendor-reported** (from companies selling the feature); they are marked as such and should be read as
directional, not proven. The only way to know what works for us is to measure our own quotes (see feature 9).

---

## 1. Comparison table

| Tool / source | Client view | Options & packages | How prices are shown | Approve / sign / pay | Tracking & follow-up | Notable / claimed results |
|---|---|---|---|---|---|---|
| **Jobber** (what we use today) | Client Hub web page, mobile friendly | Optional line items (checkbox, total updates live); "Quote options" beta = good/better/best: up to 3 option sets of 2-5 items, client must pick one | Line items with prices; can hide quantities/unit prices/line totals | "Approve" or "Approve and Pay Deposit"; draw or type signature; % deposits recalculate when add-ons change; selected options become job lines, unselected dropped | Quote viewed notification; automated follow-up texts/emails (Connect plan+) | Vendor: quotes with optional add-ons average **35% higher** accepted totals (elsewhere worded "up to 35%"); a secondhand claim of 28% close-rate lift from automated follow-up is unverified |
| **Buildertrend** | Client Portal + app | Optional groups: client must approve or decline every optional group before approving; choices update total. Selections & allowances module | Configurable estimate/proposal formats | E-sign in portal; attach a payment request (flat or %), due on approval or after; can **require payment to approve** ("Pay and Approve"); ACH/card/Apple Pay/Google Pay, card fee 2.99% | Portal activity | Help article title: "use online payment options within proposals to accelerate sales" |
| **JobTread** | Branded customer portal | Selections documents (client signs each, comments, uploads files) | Configurable | Customer signs proposal in portal; invoices and payments in portal | Status and change history of every shared document | Customer/vendor initials in document footer (2026 update) |
| **Houzz Pro** | Web + mobile; clients approve/sign from phone | Mood boards with multiple design options, selection boards -> convert to estimate | Can hide columns, category totals, or show totals only | Approve whole proposal **or each line separately**; deposit + payment schedule carry to invoices; installments | Instant notification on view / approve / sign; automatic reminders | UK landscape case study: ~4 hours of back-and-forth saved per client |
| **LMN** (landscape) | Web proposal, no login, no PDF download needed | Optional work areas and services: checkbox + "Optional" badge, total updates; declined items stay in estimate to re-add later as a change order | Per item / per work area pricing controls; can hide contract totals | **Approve & Sign / Request Changes / Decline**; final PDF regenerated with only accepted items + signature | Status of each proposal | Draft PDF shows "optional" with hand checkboxes for print |
| **SingleOps** (landscape/tree) | Web proposal | Three item states: **Locked** (required), **Recommended** (pre-checked, can uncheck), **Optional** (unchecked) | Line items | Client checks, refreshes, approves; unchecked show as Declined | Portal | Options proposals need Plus/Premier tier |
| **Aspire** (commercial-leaning landscape) | Customer Portal 2.0 | Limited documented options; integrates Proposify for richer proposals | Proposal layouts | E-sign in portal; proposals stay visible during work | Pending / Approved status | Blog: customized cover letter, site map from aerial imagery, detailed bid info |
| **ServiceTitan** | Tablet presentation in home | Good/better/best templates; playbook says present **at least 3 options** | Tiered side-by-side | Sign + finance on the spot | Option analytics | Vendor (informal): with G/B/B + financing, techs close the most expensive option **32%** of the time; financing users see **16%** higher average tickets |
| **Housecall Pro** | Sales Proposal Tool (web + mobile) | Good/better/best side by side | Tiers with "as low as $X/mo" (Wisetack) | Approve, finance link | - | Recommends at least 3 options and selling value over cost; no close-rate data published |
| **Projul** | Branded client portal, no app download | - | You control what clients see | E-sign estimates and change orders | - | - |
| **Knowify** | Customer portal | - | - | Comment, **request revision**, or sign; confirmation email | Sent / opened / responded tracking | - |
| **CoConstruct** (now part of Buildertrend) | Client portal (Plus plan) | Selections with upgrade/downgrade pricing | On fixed-price jobs client sees **only the upgrade/downgrade difference**, never base budget | Client approves selections | Budget "Revised" column | Good model for showing deltas instead of costs |
| **Proposify** (generic proposals, has landscaping template) | Interactive web doc | Optional items, quantity editing | Pricing tables ("Investment") | E-sign | View count, time per section | Vendor 2026 report (742k proposals): 34% close rate vs ~20% "industry"; open in 34 min avg, open-to-close 2.5 days; winners avg 11 pages vs 13 for losers; won proposals viewed 7.1x vs 5.1x; 43% won within 24 h of opening; buyers read 91% of proposals they sign |
| **PandaDoc / Qwilr / Better Proposals** | Interactive web pages | Qwilr: quote block updates live as add-ons/quantities change | - | Accept and **pay on the page** (QwilrPay via Stripe) | View analytics | Better Proposals: 46% of proposals first opened on a phone (2021); proposals titled "Investment" on the price page most common among signed ones; video lift small and inconsistent (1-4.5%); PandaDoc 2020: ~20% average close rate |
| **Structure Studios / Pool Studio** (pool 3D) | 3D renders and video walkthroughs | - | - | - | - | One testimonial: close rate ~10% -> 80% after 3D presentations (anecdote, not data) |
| **Real design-build firms / trade press** (Fine Homebuilding, JLC, Lawn & Landscape, synkedUP, Yardzen) | In-person presentation of design, then proposal | 3-4 preliminary concepts narrowed in follow-up meetings | Lump sum by scope or category totals; detailed line items "read like a shopping list" and invite bid shopping; keep pricing page clean, push detail to appendix | Paid design contract before the presentation | - | Bidsketch (via Inc.): proposals under 5 pages 31% more likely to win |

---

## 2. Best ideas ranked by impact for a landscape design-build firm

Ranked by expected effect on close rate and average job size, weighed against effort in our stack.

1. **Approve + sign + pay the CSLB deposit in one flow, on the phone.** Every serious tool ends the proposal
   with one button (Jobber "Approve and Pay Deposit", Buildertrend "Pay and Approve", Qwilr pay-on-page).
   Removing the gap between "yes" and "deposit" is where deals stall. Our deposit is capped (10%, max $1,000),
   so it is small enough to take by card or ACH without friction. Company countersign follows automatically.
2. **Optional add-ons with a live total (the cheapest upsell).** Jobber's own figure is +35% on accepted
   totals with add-ons (vendor claim). For us: lighting, irrigation upgrade, drip conversion, extra planting,
   fire feature, sealing, maintenance plan. Use SingleOps' three states (Required / Recommended pre-checked /
   Optional unchecked). Declined add-ons stay on file for a later change order (LMN).
3. **Good / better / best packages per area, not per whole job.** "Patio: concrete / stamped / pavers" or
   "Turf: standard / pet / premium". 3 choices is the standard advice (ServiceTitan, Housecall Pro) and the
   compromise effect pulls buyers to the middle (Simonson). Price the middle as the one we want to sell.
   Pair tiers with a monthly payment line (ServiceTitan: top tier closes 32% when financing shown, vendor data).
4. **Show prices by area, hide unit prices.** Client sees a total per area (Front yard, Backyard patio,
   Lighting...) and plain-language scope bullets, not qty x unit price. Fine Homebuilding and design-build
   firms: line-item bids turn into shopping lists and get bid-shopped against other contractors. It also
   protects price-book data and stops "just drop item 14" haggling. Line detail stays staff-only (already
   our rule for cost).
5. **Lead with the design.** Rendering/plan image at the top of each area and a cover hero photo of the
   property. Design-build is our edge over install-only competitors; pool builders report big lifts from 3D
   presentations (anecdotal). We already sell designs; the quote should reuse the concept/final images.
6. **Speed and follow-up automation.** Proposify: 43% of wins happen within 24 h of opening; trade sources
   (vendor) say same-day quotes close far better than ones sent days later. We already create day 2/5/10
   follow-up tasks; add view-triggered nudges ("opened 3 times, not signed").
7. **View tracking for the salesperson.** Notify on first open and repeat opens; won proposals are viewed
   more often (7.1 vs 5.1) and multiple viewers doubles close rate (Proposify, vendor). Show "Opened 4x, last
   tonight 9:12 pm, spouse device" so the salesperson calls at the right time.
8. **Financing shown as a monthly number.** Client applies themselves, no dealer fee (our policy), so we
   can show "as low as $X/mo" with a lender link without cost to us. Vendor data: Wisetack 4.5x job size,
   EnerBank +40%, ServiceTitan +16% ticket (all lender/vendor numbers).
9. **"Request changes" instead of silence.** LMN and Knowify offer Approve / Request changes / Decline.
   A decline with a reason (price, timing, went with someone else) is data; a change request becomes a new
   quote version. Feeds our lead source / win-loss reports.
10. **Short, clean document.** Winning proposals are shorter (Proposify 11 vs 13 pages; Bidsketch <5 pages
    +31%). One screen of summary, then areas, then the contract fine print collapsed. Call the price page
    "Your investment" (Better Proposals).
11. **Trust block: about us, reviews, license, insurance, warranty.** Short. CSLB license number is legally
    required on the contract anyway; warranty (90 days softscape / 1 year hardscape) is a selling point when
    stated plainly. Include 2-3 photos of finished local jobs similar to this one.
12. **Personal video intro (optional).** A 60-second phone video from the salesperson. Evidence is weak and
    mixed (Better Proposals 1-4.5% lift, Proposify claims 3.3x), so nice-to-have.

---

## 3. Recommended proposal structure (client view)

One public page, `/quote/<token>` (same pattern as `/sign/<token>` and `/portal/<token>`; anon-callable
function returns PRICE-only data, never cost or sub names). Company-branded (FiveSTAR green / Capital gold),
light/dark aware, English/Spanish toggle.

### Phone (primary: most clients on iPhone; ~46% of proposals first opened on mobile per Better Proposals)

1. **Cover** - full-width hero (rendering or property photo), company logo, "Backyard renovation for the
   Garcia family", address, salesperson photo + name + tap-to-call/text, "Priced through Jan 2" (30-day rule).
2. **Summary card (sticky total)** - Your investment $XX,XXX, as low as $XXX/mo, deposit due at signing
   $1,000. A sticky bottom bar on every scroll position: running total + "Review & approve" pill button.
3. **Your design** - swipeable gallery of concept/final renderings and plan; note "Your $X design fee is
   credited toward this installation" (we credit 100%).
4. **Scope by area** - one card per `quote_section`: image, area total, 3-6 plain bullets of what's included
   (materials named, e.g. "Belgard Catalina pavers, Victorian color, ~620 sq ft"). No unit prices. Tap to
   expand fuller description.
   - **Choice inside an area** (good/better/best): segmented pill picker with photo per tier, price delta
     shown as "+$2,400" vs the recommended tier; middle tier tagged "Most popular".
   - **Add-ons** at the end of each area: toggle rows with photo, one-line benefit, price. Recommended ones
     pre-checked. Total animates as toggles change.
5. **Not included** - exclusions list (permit/HOA fees billed to client, items outside scope). Short.
6. **Timeline** - estimated start window and duration, simple steps (design final -> permits -> 811 ->
   demo -> hardscape -> irrigation -> planting -> walkthrough).
7. **Payment schedule** - deposit (10%/max $1,000), then milestones with amounts that recompute from the
   selected options; financing link.
8. **Warranty & why us** - warranty terms in two lines, reviews, license #, insurance, 3 local project photos.
9. **Terms** - collapsed accordion: full contract text, CA-required notices (3-day / 5-day for 65+ cancel,
   mechanics lien warning, etc.).
10. **Approve** - full-screen sheet: final selections summary, typed name + agree checkbox (our existing
    `sign_document` pattern), then **pay deposit** (card / ACH via Stripe). Secondary buttons:
    "Request changes" (free text) and "Not moving forward" (reason picker).
11. **After approval** - confirmation page with what happens next, signed PDF download, and a link into the
    client portal.

### Desktop (>= 1000 px)

Two columns, same content. Left (wide): cover, design gallery, scope by area cards with pickers and add-ons,
timeline, warranty, terms. Right rail (sticky): summary card with live total, monthly payment, deposit, the
selected options list, "Approve & pay deposit" button, salesperson card, "Request changes". Print stylesheet
produces a clean PDF of the current selections.

### What the client never sees
Unit cost, margin, unit price per line (by default), sub names, price-book codes, internal notes,
commission. Staff choose per section: "show area total" (default), "show line totals", or "lump sum only"
for the whole job.

---

## 4. Concrete features to build next

Sized to fit the existing schema (`quotes`, `quote_sections`, `quote_lines.is_option/option_selected`,
`quote_exclusions`, `payment_milestones`, signing tokens).

1. **Public quote page + `get_quote_view(token)`** (anon, PRICE only, section totals, option groups),
   replacing PDF-only sending. Reuse the sign-link token table and 30-day expiry; show "expired, ask for an
   updated price" after 30 days and block after 90.
2. **Option model:** add `quote_lines.option_state` (`required` / `recommended` / `optional`) and
   `option_group_id` + `quote_option_groups(section_id, name, kind: 'pick_one'|'add_on')` for good/better/best;
   `select_quote_options(token, selections)` anon function that recomputes totals server-side (never trust
   client math). Selected lines drive `mark_quote_sold` and sub contract generation; declined ones kept for
   later change orders.
3. **Section display mode + media:** `quote_sections.display` (`area_total` default / `line_totals` /
   `hidden_in_lump_sum`), `client_description`, and image(s) from the `project-files` bucket (needs the signed-
   URL Edge Function already noted as missing for the portal).
4. **Approve & pay deposit:** one flow that records the signature, then a Stripe Checkout for the deposit
   (card + ACH), inserts `client_payments` on webhook (existing trigger settles the deposit milestone), then
   queues company countersign. Enforce deposit = min(10%, $1,000) of the selected total.
5. **Request changes / decline with reason:** `quote_responses(kind, reason, message)` -> task for the
   salesperson; decline reasons roll into lead/source reports.
6. **View tracking:** `quote_views(token, opened_at, ip_hash, user_agent)`; push/task to salesperson on first
   open and on 3rd+ open without signing; show "Opened 4x" on the quote in the app. Pause the day 2/5/10
   follow-ups once signed.
7. **Financing line:** per-company lender link and an "as low as $X/mo" estimate (configurable APR/term,
   labeled as an estimate).
8. **Branded template content:** per-company about-us blurb, license #, insurance, warranty text, review
   snippets, gallery of finished projects, salesperson photo; English + Spanish strings.
9. **Measure it:** report of quotes sent / opened / approved, time-to-open, time-to-sign, add-on attach rate,
   tier chosen, average sold vs first-sent total, by salesperson and company. This is how we find out whether
   the vendor numbers above hold for our clients.

---

## Pitfalls to avoid

- **Exposing unit prices / long line lists.** Invites bid shopping and line-by-line haggling; reads like a
  shopping list (Fine Homebuilding). Keep detail staff-side; show area totals and scope.
- **Too many choices.** 3 tiers, a handful of add-ons per area. Buildertrend forces a decision on every
  optional group, which adds friction; default to "recommended" pre-checked instead.
- **Client-side math only.** Totals, deposit and milestones must be recomputed in the database on approve.
- **Option changes that break sub contracts.** Sub contracts come from the *selected* lines at cost; any
  later change touching a sub's scope needs that sub's sign-off (our rule).
- **Allowances.** Common in remodel tools (Buildertrend, CoConstruct) but our policy is no allowances; use
  named materials and tiers instead.
- **Deposit over the CSLB cap**, or forgetting the 5-day cancel notice for 65+ clients (already gated by
  the contract checklist).
- **Stale prices.** Show the 30-day price-good-through date prominently; dead after 90 days.
- **PDF-only proposals.** Unreadable on phones, no tracking, no live options. Generate PDF as a by-product.
- **Trusting vendor statistics.** Treat the numbers above as hypotheses to test with feature 9.

---

## Sources

Jobber
- https://help.getjobber.com/es/articles/optional-line-items-on-quotes/
- https://help.getjobber.com/hc/en-us/articles/33970469537047-Quotes-Options-Beta
- https://help.getjobber.com/es/articles/quote-approvals/
- https://www.getjobber.com/solutions/win-jobs/
- https://getjobber.com/academy/itemized-quote/
- https://community.getjobber.com/discussions/service-based-skilled-trades/do-you-offer-tiered-pricing-options-good-better-best-options/15074
- https://ustechautomations.com/resources/blog/automate-estimate-and-quote-followup-for-plumbing-companies-2026 (secondhand 28% claim)

Buildertrend / CoConstruct
- https://buildertrend.com/help-article/how-to-approve-a-proposal/
- https://helpcenter.buildertrend.net/en/articles/9460527-advanced-estimate-overview
- https://buildertrend-publicroadmap.launchnotes.io/announcements/oct-14-18-buildertrend-updates
- https://buildertrend.com/help-article/how-to-use-online-payment-options-within-proposals-to-accelerate-sales/
- https://buildertrend.com/help-article/can-i-collect-payment-on-a-lead-proposal/
- https://buildertrend.com/help-article/selections-and-allowances-overview/
- https://www.coconstruct.com/learn-construction-software/client-view-of-specs-selections
- https://www.coconstruct.com/learn-construction-software/how-are-cost-differences-calculated-on-selections-

JobTread, Projul, Knowify
- https://jobtread.com/resources/help/customer-portal/sign-a-proposal
- https://jobtread.com/resources/help/customer-portal/make-selections
- https://www.jobtread.com/customer-portals
- https://projul.com/features/client-portal/
- https://projul.com/features/esignatures
- https://knowify.com/resources/esigning-proposals-change-orders/

Houzz Pro
- https://pro.houzz.com/pro-help/r/recommended-document-flow
- https://www.houzz.com/for-pros/feature-estimating
- https://pro.houzz.com/pro-help/r/customize-what-your-client-sees-on-financial-documents
- https://pro.houzz.co.uk/pro-learn/blog/selby-landscapes-on-streamlining-the-leads-to-projects-process
- https://pro.houzz.com/pro-learn/blog/how-to-write-landscape-proposal-template

LMN, SingleOps, Aspire
- https://intercom.help/lmn/en/articles/17173879-standard-web-proposals
- https://intercom.help/lmn/en/articles/16804258-optional-work-areas-and-services
- https://intercom.help/lmn/en/articles/15939077-estimating-faq
- https://intercom.help/singleops-49bd59/en/articles/15938720-options-proposals
- https://docs.singleops.com/hc/articles/43339918321307
- https://guide.youraspire.com/docs/using-the-customer-portal-20
- https://www.youraspire.com/faq
- https://www.youraspire.com/blog/boost-your-win-rate

ServiceTitan, Housecall Pro, financing
- https://help.servicetitan.com/docs/best-practices-playbook-present-multiple-options
- https://www.servicetitan.com/field-service-management/upsell-financing
- https://www.servicetitan.com/coronavirus/pricebook-pro-users-seeing-stronger-ticket-sizes-in-2020
- https://help.housecallpro.com/en/articles/7216553-sales-proposal-tool
- https://help.housecallpro.com/en/articles/5815953-wisetack-and-sales-proposal-integration
- https://www.housecallpro.com/resources/home-services-sales-tips/
- https://www.wisetack.com/press/home-services-businesses-can-win-jobs-4-5-times-bigger-by-offering-financing-new-wisetack-report-shows
- https://enerbank.com/blog/what-weve-learned-about-how-homeowners-approach-home-improvement-financing

Proposal software reports and templates
- https://www.proposify.com/state-of-proposals-2026
- https://www.proposify.com/blog/sales-closing-statistics
- https://www.proposify.com/blog/proposal-follow-ups
- https://proposify.com/proposal-templates/landscaping-proposal-template
- https://betterproposals.io/reports/2021/
- https://betterproposals.io/report/2018/
- https://info.pandadoc.com/hubfs/State%20of%20Deals%202020/State%20of%20Deals%202020%20Summer%20Edition.pdf
- https://qwilr.com/product/quotes/
- https://qwilr.com/product/payments/
- https://www.inc.com/geoffrey-james/proposals-that-win-business-5-rules.html (Bidsketch <5 pages stat)

Pricing presentation, design-build practice, psychology
- https://finehomebuilding.com/2018/09/25/construction-pricing-line-item-or-lump-sum
- https://synkedup.com/to-itemize-or-not-to-itemize-proposals
- https://www.jlconline.com/business/legal/selling-the-design-in-design-build_o/
- https://www.lawnandlandscape.com/article/the-business-of-design--confidence-is-king
- https://yardzen.com/build-and-budgeting/reviewing-your-estimate
- https://www.structurestudios.com/poolstudio
- https://www.gsb.stanford.edu/insights/itamar-simonson-what-influences-shoppers
- https://en.wikipedia.org/wiki/Decoy_effect
- https://ustechautomations.com/resources/blog/automate-stop-slow-quote-turnaround-in-landscaping-2026 (speed-to-quote, secondhand)

California contract rules
- https://www.cslb.ca.gov/resources/GuidesAndPublications/HomeImprovementContractsConsumerGuide.pdf
- https://www.cslb.ca.gov/consumers/hire_a_contractor/Home_Improvement_Contracts/Warnings_And_Exceptions.aspx
- https://www.dca.ca.gov/publications/legal_guides/k_10.shtml
