# California contract compliance: client contracts, change orders, design agreements, sub agreements

Prepared 2026-12-03 for the FiveStarCapital app (FiveSTAR Landscape and Capital Landscape).

> **Not legal advice.** This is a working checklist assembled from statutes, CSLB publications and secondary summaries so the app
> can generate compliant documents. A California construction attorney must review the final templates (especially every
> prescribed notice, font sizes, the arbitration clause, and the 2026 changes) before they go to clients or subs.

## How this was researched, and what is not verified

- The official sources (leginfo.legislature.ca.gov and cslb.ca.gov) **could not be opened from this cloud session** (the network
  blocks both hosts). Research used web search results that summarize or quote those pages, plus law-firm summaries.
- Where this file gives **prescribed wording**, it is reconstructed from the statute as it has read since the 2012 lien-law
  recodification and AB 2471 (2020), cross-checked against search snippets. Every block marked **[VERIFY VERBATIM]** must be
  compared word for word with the current Business and Professions Code (B&P) section 7159 on leginfo, or the
  **2026 CSLB Contractors License Law & Reference Book**, before use. Prescribed notices must match exactly; paraphrase is a
  violation.
- To finish the verification, either allow `leginfo.legislature.ca.gov` and `www.cslb.ca.gov` in the environment's network
  settings, or have someone paste the current B&P 7159, 7159.5 and Civil Code 1689.7 text into the repo. CSLB also publishes a
  sample home improvement contract (`web.cslb.ca.gov/Resources/GuidesAndPublications/2025/SAMPLE HOME IMPROVEMENT CONTRACT.pdf`)
  that is the best layout reference.

## What applies to these companies

- **Landscaping is "home improvement."** B&P 7151 lists landscaping, patios, fences, driveways, walls and similar work on
  residential property. An install contract with a homeowner over **$500** is a home improvement contract (HIC) under B&P 7151.2
  and must meet B&P 7159 / 7159.5. (CSLB: "the terms of all home improvement projects over $500 (combined material and labor
  costs) must be in a contract".) The $500 HIC threshold did **not** move in 2024: AB 2622 (2024) raised only the unlicensed
  "minor work" exemption to $1,000 (B&P 7048 / 7027.2), effective 2025-01-01.
- **Service and repair contracts** (B&P 7159.10–7159.14) are a lighter regime for small repair calls (historically at or under
  $750, customer-initiated). Not useful here: installs, COs and warranty-paid work should all use the full HIC format.
- **B&P 7164** (contracts to build a new single-family home) does not apply.
- **Most quotes are sold at the client's home** or after a home visit, so they are also **home solicitation contracts**
  (Civil Code 1689.5: goods or services over $25 sold somewhere other than the seller's business premises). That brings in the
  Civil Code 1689.6–1689.7 cancellation notice and form, including for the **design contract**.

## Changes from 2024 to 2026 to build in

| Law | Effective | What changed | App impact |
|---|---|---|---|
| AB 2471 (2020) | 2021-01-01 | **Five business days** to cancel for buyers **65 or older** (Civil Code 1689.6/1689.7, B&P 7159). | Already have `client_is_65_plus`; must switch the notice text, the Notice of Cancellation form and the refund deadline logic. |
| AB 2622 (2024) | 2025-01-01 | Unlicensed minor-work limit $500 → $1,000. | None for the companies' own contracts. Do not let anyone without a license do "small jobs" over $1,000 as a sub. |
| SB 1455 (2024) | — | Universal workers' comp for **all** licensees moved from 2026-01-01 to **2028-01-01**; CSLB to build an exemption audit by 2027. | Sub compliance: their rule (WC required, no exemptions) is already stricter than the law. |
| SB 291 (2025, ch. 455) | 2026-01-01 | Higher minimum penalties for lacking workers' comp ($10k sole owner / $20k others); CSLB exemption verification. Whether it also changed the 2028 mandate is **unverified**. | Keep WC dates enforced in `payout_checklist`. |
| **AB 1327 (2025, ch. 348)** | **2026-01-01** | Buyers may **cancel by email**. The HIC must show the contractor's **name, address and email address** to which the Notice of Cancellation is sent, and the cancellation notice text now includes email. A phone-cancellation provision appeared in drafts; whether it survived is **unverified**. | Contract first page must print the company's cancellation email; the app needs a monitored inbox per company and a "cancellation received" workflow. |
| **SB 517 (2025)** | **2026-01-01** | Every HIC must state **whether a subcontractor will be used**, with **[ ] Yes [ ] No** boxes. If Yes, a prescribed **disclaimer** must appear (key words: "One or more subcontractors will be used on this project" and the contractor must provide, **upon request**, a list with each subcontractor's **name, contact information, license number and classification**). **The same disclaimer must appear on every change order.** The prime contractor is responsible (for discipline) for completing the project per the contract. An earlier draft required naming any sub doing >50% of the cost; the chaptered version reportedly replaced that with the checkbox **[VERIFY]**. | Both companies subcontract 100% of field work: always check **Yes**, print the disclaimer on the contract **and every CO**, and give staff a one-click "send sub list" (names, phone/email, CSLB #, classification) from the project. |
| Electronic signatures | — | California UETA (Civil Code 1633.1 et seq.) generally allows e-signing, but **Civil Code 1633.3 excludes transactions under certain home-solicitation provisions** (believed to include 1689.6–1689.7). **[VERIFY]** | Get an attorney opinion before relying on the typed-name `/sign/<token>` flow alone for home-solicitation sales. Safe pattern: deliver a complete signed copy (PDF) immediately, include the Notice of Cancellation form in duplicate, and keep the audit trail already recorded (IP, user agent, timestamp). |

## (a) Home improvement contract (install quote) checklist

Format rules (B&P 7159, **[VERIFY]** point sizes):

- [ ] In writing, legible, with all agreed terms. Printed text at least **10-point**; required **headings at least 10-point bold**.
- [ ] The required items appear **under the statutory headings, in the order the statute lists them** (B&P 7159(e) says "in the
  order set forth" **[VERIFY]**).
- [ ] Signed and dated by the buyer and the contractor (or the HIS salesperson for the contractor) **before any work starts**; a
  complete copy given to the buyer **at the time it is signed**. The buyer's receipt of that copy starts the cancellation period.
- [ ] **First page**, in type no smaller than the body: the **date the buyer signed**, and the contractor's **name, address and
  email address** where the Notice of Cancellation is sent (AB 1327).
- [ ] Language: if the sale was negotiated mainly in Spanish (or another Civil Code 1632 language), give a translation of the
  contract and notices before signing; the cancellation notice must be in the language of the sales presentation (Civil Code
  1689.7) **[VERIFY scope]**.

Required content, by statutory heading (B&P 7159(e) unless noted):

| # | Element / heading | Rule and source | Prescribed wording |
|---|---|---|---|
| 1 | Contractor name, business address, **license number** | B&P 7159(e); license # on all contracts, bids and ads, B&P 7030.5 | — |
| 2 | **Salesperson name and HIS registration number** (if a home improvement salesperson solicited or negotiated it) | B&P 7159(e); registration B&P 7152–7154. Each salesperson must be registered for **each** contractor they sell for (Mark Chester: both companies). Officers / RMO / qualifiers listed on the license are exempt. Contractor is liable for using an unregistered salesperson (B&P 7154). | — |
| 3 | Job site street address (or legal description / assessor parcel number if none) | B&P 7159(e) | — |
| 4 | **Approximate start date** | B&P 7159(e) | Heading "Approximate Start Date" |
| 5 | **Approximate completion date** | B&P 7159(e) | Heading "Approximate Completion Date" |
| 6 | **Contract Price** (total, including all finance charges) | B&P 7159(e) | Heading "Contract Price" |
| 7 | **Down Payment** (if any) with notice | B&P 7159(e); limit in B&P 7159.5(a)(3): not more than **$1,000 or 10% of the contract price, whichever is less** (that is, 10% capped at $1,000). | In at least 12-point bold **[VERIFY VERBATIM]**: "THE DOWN PAYMENT MAY NOT EXCEED $1,000 OR 10 PERCENT OF THE CONTRACT PRICE, WHICHEVER IS LESS." |
| 8 | **Schedule of Progress Payments** (if any payment other than the down payment is due before completion): each payment amount, the phase it pays for and the type and amount of work or materials in each phase | B&P 7159(e); payments may not get ahead of work performed and materials delivered, B&P 7159.5(a)(5) | In at least 12-point bold **[VERIFY VERBATIM]**: "The schedule of progress payments must specifically describe each phase of work, including the type and amount of work or services scheduled to be supplied in each phase, along with the amount of each proposed progress payment. IT IS AGAINST THE LAW FOR A CONTRACTOR TO COLLECT PAYMENT FOR WORK NOT YET COMPLETED, OR FOR MATERIALS NOT YET DELIVERED. HOWEVER, A CONTRACTOR MAY REQUIRE A DOWN PAYMENT." |
| 9 | **Description of the Project and Description of the Significant Materials to be Used and Equipment to be Installed** | B&P 7159(e) | Heading; then scope lines (sold quote lines at **price** only), brands/models/sizes where relevant |
| 10 | **List of Documents to be Incorporated into the Contract** (plans, design, price sheet, financing docs, warranty) | B&P 7159(e) | Heading |
| 11 | **Note About Extra Work and Change Orders** | B&P 7159(e); change orders, B&P 7159(d) | **[VERIFY VERBATIM]** "Extra Work and Change Orders become part of the contract once the order is prepared in writing and signed by the parties prior to the commencement of work covered by the new change order. The order must describe the scope of the extra work or change, the cost to be added or subtracted from the contract, and the effect the order will have on the schedule of progress payments." |
| 12 | **Subcontractor use** [ ] Yes [ ] No, and the disclaimer if Yes | B&P 7159 as amended by **SB 517** (2026) | Disclaimer text must be copied from the chaptered statute **[NOT VERIFIED]**; core phrases: "One or more subcontractors will be used on this project" … list provided "upon request" with "names, contact information, license number, and classification". |
| 13 | **Commercial general liability insurance** disclosure (one of the statutory options) | B&P 7071.19 / 7159 **[VERIFY]** | Options: "[Contractor] carries commercial general liability insurance written by [insurer]. You may call [insurer] at [phone] to check the contractor's insurance coverage." / "[Contractor] is self-insured." / "[Contractor] is a limited liability company that carries liability insurance or maintains other security as required by law. You may call [insurer/trust/bank] at [phone] to check on the contractor's insurance coverage or security." / "[Contractor] does not carry commercial general liability insurance." (LLCs: B&P 7071.19 security requirement.) |
| 14 | **Workers' compensation** disclosure | B&P 7159 **[VERIFY]** | "[Contractor] has no employees and is exempt from workers' compensation requirements." or "[Contractor] carries workers' compensation insurance for all employees." (Show the one that is true for each company.) |
| 15 | **Mechanics Lien Warning** (full text, under that heading) | B&P 7159(e)(4) per CSLB guide; lien law Civil Code 8000+ | Full text below **[VERIFY VERBATIM]** |
| 16 | **Information about the Contractors State License Board (CSLB)** | B&P 7159(e) | Full text below **[VERIFY VERBATIM]** |
| 17 | **Three-Day Right to Cancel** (or **Five-Day** if the buyer is 65+), plus the **Notice of Cancellation** form attached in duplicate | B&P 7159(e); Civil Code 1689.5–1689.14 (form: 1689.7); seniors AB 2471; email AB 1327 | Full text below **[VERIFY VERBATIM]** |
| 18 | **Arbitration clause** (only if they want one) | B&P 7191: prescribed notice, in at least 10-point **bold or red** type, immediately before a line for **both parties' initials** **[VERIFY VERBATIM]** | If no arbitration clause, omit entirely. |
| 19 | Lien releases on payment | B&P 7159 / 7159.5 (as amended by SB 190, 2011) **[VERIFY paragraph]**: on satisfactory payment for a portion of the work, before further payment, the contractor furnishes a **full and unconditional release** from potential lien claimants for that portion (or uses a bond / joint control alternative). Release forms are prescribed by Civil Code 8132–8138. | Statutory forms (conditional/unconditional, progress/final). |
| 20 | Salesperson commission paid "out of the contract price" must be paid pro rata to the payment schedule | B&P 7159.5 **[VERIFY paragraph]** | Their commissions are paid by the company from its own revenue at payment milestones, which already tracks payments; have counsel confirm. |

### Prescribed notice texts [VERIFY VERBATIM before use]

**Mechanics Lien Warning** (B&P 7159)

> MECHANICS LIEN WARNING: Anyone who helps improve your property, but who is not paid, may record what is called a mechanics
> lien on your property. A mechanics lien is a claim, like a mortgage or home equity loan, made against your property and
> recorded with the county recorder.
>
> Even if you pay your contractor in full, unpaid subcontractors, suppliers, and laborers who helped to improve your property may
> record mechanics liens and sue you in court to foreclose the lien. If a court finds the lien is valid, you could be forced to pay
> twice or have a court officer sell your home to pay the lien. Liens can also affect your credit.
>
> To preserve their right to record a lien, each subcontractor and material supplier must provide you with a document called a
> "Preliminary Notice." This notice is not a lien. The purpose of the notice is to let you know that the person who sends you the
> notice has the right to record a lien on your property if he or she is not paid.
>
> BE CAREFUL. The Preliminary Notice can be sent up to 20 days after the subcontractor starts work or the supplier provides
> material. This can be a big problem if you pay your contractor before you have received the Preliminary Notices.
>
> You will not get Preliminary Notices from your prime contractor or from laborers who work on your project. The law assumes that
> you already know they are improving your property.
>
> PROTECT YOURSELF FROM LIENS. You can protect yourself from liens by getting a list from your contractor of all the
> subcontractors and material suppliers that work on your project. Find out from your contractor when these subcontractors
> started work and when these suppliers delivered goods or materials. Then wait 20 days, paying attention to the Preliminary
> Notices you receive.
>
> PAY WITH JOINT CHECKS. One way to protect yourself is to pay with a joint check. When your contractor tells you it is time to
> pay for the work of a subcontractor or supplier who has provided you with a Preliminary Notice, write a joint check payable to
> both the contractor and the subcontractor or material supplier.
>
> For other ways to prevent liens, visit CSLB's Internet Web site at www.cslb.ca.gov or call CSLB at 800-321-CSLB (2752).
>
> REMEMBER, IF YOU DO NOTHING, YOU RISK HAVING A LIEN PLACED ON YOUR HOME. This can mean that you may have to pay twice, or face
> the forced sale of your home to pay what you owe.

(First sentence confirmed against a leginfo search snippet; the rest is reconstructed.)

**Information about the Contractors State License Board (CSLB)** (B&P 7159)

> CSLB is the state consumer protection agency that licenses and regulates construction contractors.
>
> Contact CSLB for information about the licensed contractor you are considering, including information about disclosable
> complaints, disciplinary actions and civil judgments that are reported to CSLB.
>
> Use only licensed contractors. If you file a complaint against a licensed contractor within the legal deadline (usually four
> years), CSLB has authority to investigate the complaint. If you use an unlicensed contractor, CSLB may not be able to help you
> resolve your complaint. Your only remedy may be in civil court, and you may be liable for damages arising out of any injuries to
> the unlicensed contractor or the unlicensed contractor's employees.
>
> For more information:
> Visit CSLB's Internet Web site at www.cslb.ca.gov
> Call CSLB at 800-321-CSLB (2752)
> Write CSLB at P.O. Box 26000, Sacramento, CA 95826.

**Three-Day Right to Cancel** (B&P 7159; email wording per AB 1327)

> **Three-Day Right to Cancel**
>
> You, the buyer, have the right to cancel this contract within three business days. You may cancel by e-mailing, mailing, faxing,
> or delivering a written notice to the contractor at the contractor's place of business by midnight of the third business day
> after you received a signed and dated copy of the contract that includes this notice. Include your name, your address, and the
> date you received the signed copy of the contract and this notice.
>
> If you cancel, the contractor must return to you anything you paid within 10 days of receiving the notice of cancellation. For
> your part, you must make available to the contractor at your residence, in substantially as good condition as you received them,
> goods delivered to you under this contract or sale. Or, you may, if you wish, comply with the contractor's instructions on how to
> return the goods at the contractor's expense and risk. If you do make the goods available to the contractor and the contractor
> does not pick them up within 20 days of the date of your notice of cancellation, you may keep them without any further
> obligation. If you fail to make the goods available to the contractor, or if you agree to return the goods to the contractor and
> fail to do so, then you remain liable for performance of all obligations under the contract.

For a buyer 65 or older: same notice headed **Five-Day Right to Cancel** with "five business days" / "fifth business day".
The statute also calls for a place for the buyer to acknowledge receipt (checkbox / initials) next to the notice **[VERIFY]**.

**Notice of Cancellation form** (Civil Code 1689.7(c)) — attach **two copies**, easily detachable, filled in with the transaction
date and the cancel-by date, in at least 10-point bold **[VERIFY VERBATIM and the 65+ version]**:

> NOTICE OF CANCELLATION
>
> (enter date of transaction)
>
> You may cancel this transaction, without any penalty or obligation, within three business days from the above date.
>
> If you cancel, any property traded in, any payments made by you under the contract or sale, and any negotiable instrument
> executed by you will be returned within 10 days following receipt by the seller of your cancellation notice, and any security
> interest arising out of the transaction will be canceled.
>
> If you cancel, you must make available to the seller at your residence, in substantially as good condition as when received, any
> goods delivered to you under this contract or sale, or you may, if you wish, comply with the instructions of the seller regarding
> the return shipment of the goods at the seller's expense and risk.
>
> If you do make the goods available to the seller and the seller does not pick them up within 20 days of the date of your notice
> of cancellation, you may retain or dispose of the goods without any further obligation. If you fail to make the goods available
> to the seller, or if you agree to return the goods to the seller and fail to do so, then you remain liable for performance of all
> obligations under the contract.
>
> To cancel this transaction, mail or deliver a signed and dated copy of this cancellation notice, or any other written notice, or
> send a telegram to (name of seller), at (address of seller's place of business) [or email to (email address)] not later than
> midnight of (date).
>
> I hereby cancel this transaction. (Date) (Buyer's signature)

**Starting work during the cancellation period:** the seller may not begin work or deliver goods during the cancellation period
except as the Civil Code allows (the emergency-repair waiver in 1689.13 does not fit landscaping). The app should block
"schedule start" until the period has run (3 or 5 business days after the signed copy was delivered).

### Related statutes the app should respect

- **B&P 7159.5(a)(3) down payment** — enforced already (`cslbMaxDeposit`). Apply it to every HIC, **including change orders
  that collect money up front** (see gap table, quote 781).
- **B&P 7159.5(a)(5) no payment ahead of the work** — milestones must be tied to described phases; no "100% due at signing".
- **B&P 7031** — an unlicensed contractor cannot sue to collect and can be forced to return everything paid. Keep each
  company's license active and in the right classification, and only hire subs whose license is active and covers the work
  (a sub without a license can also expose the GC).
- **B&P 7030 / 7030.5** — license number on every contract, bid and ad. B&P 7030's general "Contractors are required by law to be
  licensed and regulated by the Contractors State License Board…" notice is required on non-HIC contracts that need a license
  **[VERIFY whether HICs are carved out]**; it costs nothing to print it on the design agreement and sub agreement.
- **Civil Code 8200+** — subs and suppliers who have no direct contract with the owner must serve a **20-day preliminary notice**
  to keep lien rights; the direct (prime) contractor does not. Process answers say subs and suppliers do not send them today, and
  subs buy the materials, so suppliers to subs (SiteOne, nurseries) may still lien the client.
- **Civil Code 8132–8138** — the four statutory lien release forms (conditional / unconditional × progress / final). Only these
  forms are valid.
- **Civil Code 8180–8190** — the owner may record a **Notice of Completion** within 15 days of completion, which shortens the
  lien window for subs/suppliers from 90 to 30 days. Worth offering to clients at completion sign-off.
- **Civil Code 8800 / 8812–8814** (private works prompt payment and retention) and **B&P 7108.5** (pay subs within **7 days**
  of receiving each progress payment, unless otherwise agreed in writing; 2% per month penalty) — see section (e).

## (b) Change orders and the design agreement

### Change orders (B&P 7159(d) and the "Note About Extra Work and Change Orders")

- [ ] Prepared **in writing** and **signed by both parties before the CO work starts**. The signed CO becomes part of the contract.
- [ ] Describes the **scope** of the extra work or change.
- [ ] States the **cost to be added or subtracted** from the contract.
- [ ] States the **effect on the schedule of progress payments** (new or changed milestone, or "added to milestone X").
- [ ] **SB 517 subcontractor disclaimer on every CO** (2026).
- [ ] References the original contract (number, date, address) and keeps the contractor name, license # and salesperson/PM.
- [ ] Payment terms still obey B&P 7159.5: no collecting for CO work not yet done. Permit fees the company advances can be
  rebilled at actual cost once paid (they are not "work"); labor items (for example an electrical disconnect) cannot be
  collected in full before they are done. Splitting large COs into payments (their "> ~$10k" practice) fits the rule if each
  payment follows work performed.
- [ ] Recommended (not prescribed): new completion date if it moves; who requested it; sub sign-off when the sub's scope changes
  (their own rule, not statute). Whether a CO itself re-opens a cancellation right is unsettled; most practitioners do not give a
  new 3-day notice for a CO under an existing contract, but a CO that is really a new project sold at the home should be treated
  as a new HIC **[ask counsel]**.

### Design-only agreement: is it a home improvement contract?

- **Probably not on its own, but treat it as one.** B&P 7151.2 defines an HIC as an agreement to perform a home improvement
  (labor, services and materials on the property). A design that the client may take elsewhere is a professional service, not
  construction. But (1) the design fee is credited 100% toward the install and sold as the first step of a design-build job,
  so CSLB or a court could treat it as part of the HIC; (2) it is sold at the home, so it **is a home solicitation contract**
  under Civil Code 1689.5 (over $25) regardless, which requires the cancellation notice and the Notice of Cancellation form.
- **Landscape architecture.** B&P 5615 / 5641 regulate who may prepare landscape plans for others. Licensed contractors
  designing work they will build, and certain plans for single-family homes, are exempt **[VERIFY 5641 exemptions]**. If a
  client takes a design to another contractor, have counsel confirm the designers (independent contractors) and the company
  fit an exemption, and print a notice that the plan is not stamped by a licensed landscape architect.
- **Recommended content for the design agreement:**
  - [ ] Company name, address, email, **license #** (B&P 7030.5), salesperson/designer name and HIS # if applicable.
  - [ ] Scope: site visit and measurements; **3 meetings (preliminary, revision, final)**; what is delivered (to-scale plan,
    plant palette, 3D render only if purchased).
  - [ ] Fee, payment schedule (deposit ≤ 10% / $1,000 to stay inside 7159.5 if this is ever treated as an HIC; current Jobber
    designs use 10%), concept and final payments.
  - [ ] Extra work: billed hourly, **two-hour minimum**, rate stated (Jobber says $150/hr), payable at time of service.
  - [ ] **Design credit:** 100% of the design fee is credited toward the install if the client signs an install contract with the
    same company (state a time limit, for example while the quote is valid).
  - [ ] **Ownership/licence:** client owns (or receives a licence to use) the design after the final payment; company keeps the
    right to show it in its portfolio.
  - [ ] Not a construction contract; no construction pricing is guaranteed; quotes are priced for 30 days and expire at 90.
  - [ ] Three-Day (Five-Day if 65+) Right to Cancel and Notice of Cancellation in duplicate (Civil Code 1689.6–1689.7).
  - [ ] Signatures and dates; copy delivered at signing.

## (c) Gap table: Jobber today and the app today vs. what is required

Sources: Jobber install message (recon §4.A, unchanged on quote 783), design message (quotes 752, 761), and 8 more quotes opened
for this review: install 783 and 773, sub contract 770, client CO 789 and 790, CO credit 753, CO reimbursement 781 (plus its sub
copy 782), design 752. **Jobber's account-level "Contract / Disclaimer" text (Settings → Quotes) is not exposed by the API and
was not reviewed**; it may contain some of the notices below. Process answers mention "in our disclosures we say if a rental is
needed we can charge the client", which is not in any quote message, so that disclaimer exists somewhere. **Ask Tim for it and
for the separate signed contract PDF referenced in Jobber notes ("Landscape Contract – signed by client & sales").**

| Requirement | Jobber quotes (what the API shows) | App today | Gap / action |
|---|---|---|---|
| License # on contract | Not in message; may be in PDF header | `companies.cslb_license`, shown on sign page | Print on every document header. |
| HIS salesperson name + registration # | Salesperson name only (on COs it is the PM) | Not stored | Add `profiles.his_registration` per company (Mark needs one per company) and print it. Block "mark sold" if the selling salesperson lacks an active HIS for that company (owners/RMO exempt). |
| Approximate start / completion dates | None | Checklist item "dates are stated" (honor system) | Make them **fields** on the quote, printed under the statutory headings. |
| Contract Price heading | Total only | Totals | Print as heading. |
| Down Payment + 12-pt bold notice | `depositAmount: 1000` field, no notice. **Quote 781 (CO) collected 100% ($2,750, including an electrical disconnect and a $400 admin fee) as a "deposit" up front.** Quote 752 design: 10% deposit. Quote 770 (sub): no deposit. | Enforces 10%/$1,000 cap on the quote | Print the prescribed notice. **Apply the deposit cap and the "no pay ahead of work" rule to COs too.** |
| Schedule of progress payments + prescribed notice | **Paraphrased** notice ("…it is unlawful for a contractor to collect payment for work that has not yet been completed…"), not the statutory text, not bold caps, and no actual schedule of phases/amounts. Quote 773 ($48k) has **no message at all**. | Milestones exist and must sum to the price | Use the statutory text verbatim, bold 12-pt; print each milestone with its phase description. |
| Description of project and materials | Line items with good descriptions (price-book text) | Sold quote lines | OK; include brand/model/size where relevant and the "Exclusions" line. |
| List of documents incorporated | None | None | Add (design, plans, exclusions, warranty, financing). |
| Note About Extra Work and Change Orders | None | Checklist item "client knows changes must be in writing" | Print the prescribed paragraph. |
| **SB 517 subcontractor Yes/No + disclaimer (contract and every CO)** | None | None | **New 2026 requirement; missing everywhere.** Always "Yes" for these companies. |
| CGL insurance disclosure | None | None | Add per company (insurer name + phone). |
| Workers' comp disclosure | None | None | Add per company. |
| Mechanics Lien Warning | None | Checklist item only | Print full text. |
| CSLB information notice | None | Checklist item only | Print full text. |
| Three/Five-Day Right to Cancel + Notice of Cancellation (x2) | None in the message | Checklist item; `client_is_65_plus` flag | Print the notice and two forms; add **cancellation email** (AB 1327) on page 1; block start of work until the period ends; one-click refund within 10 days. |
| Date buyer signed, notice address/email on page 1 | Not visible | Signature timestamp recorded | Put on page 1. |
| Copy delivered at signing | Client hub | Sign page | Email/download the **complete signed PDF** immediately after signing (needs Resend or a download button). |
| Change orders: scope, +/- cost, effect on payment schedule, signed before work | Line items only; `message` null; **quote 790 has no title or reference to the contract**; no payment-schedule effect anywhere | `change_orders` + sign link; lines and total | Add "effect on schedule of payments" (milestone picker), contract reference, schedule impact, SB 517 disclaimer; block CO work tasks until signed. |
| Lien releases on payment | None | Lien waiver tracking for subs is optional (`require_lien_waivers` off); signing form not built | Turn on: collect **conditional** release from each sub with their payment and **unconditional** after it clears, using the Civil Code 8132–8138 forms; give the client a release for each paid portion on request; final unconditional releases before final client payment. |
| Arbitration | None | None | Decide with counsel; if used, B&P 7191 format and initials. |
| Spanish | English only | English only | Translate contract and notices for Spanish-negotiated sales (Civil Code 1632 / 1689.7). |
| Job-specific responsibilities (A–D: client approves design/chalking/materials; permits & engineering; client pays trenching/gas/electrical direct; homeowner maintenance) | In install message | Not in app | Keep as company terms in a "Client responsibilities" section. "B" reads as if FiveSTAR pays plumbers/electricians "direct"; reword so it is clear who hires and pays. Note: if the client hires its own electrician or plumber, that is outside the HIC price. |
| Financing | "two financing options" enclosed | None | Contract Price must include finance charges if the company arranges financing; the client applies directly (no dealer fee), so state that financing is a separate agreement between client and lender. |
| Warranty | Not in API (link likely in Jobber settings) | Completion sign-off states 90 days / 1 year | Put warranty terms in the contract itself (list of incorporated documents) so the completion form is not the first time the client sees them. |
| Completion sign-off | n/a | 4 statements (walked it; complete except punch list; punch at no cost; warranty dates) | Add: final lien releases from every sub/supplier delivered or available; reminder that the owner may record a **Notice of Completion** (Civil Code 8182); final payment due per contract; statement that signing does not waive latent-defect rights (fairness, avoids unenforceable-waiver arguments). |
| Design agreement | Two lines: hourly extra work ($150/hr, 2-hour min, payable at service) and "Rebate fee if construction agreement signed"; Design Fee line marked **taxable** | `design_contracts` | Add license #, cancellation notice + forms, scope (3 meetings), credit terms, ownership after final payment, not-stamped notice. Check with the CPA whether design services should carry sales tax (they usually do not in CA). |
| Sub contracts | **Reuse the client install message word for word** (quote 770) – client-facing HIC notices, no sub terms; sub's CCL# only in the Jobber client name | Generated from sold lines at cost; signing required before payment | Replace with a real subcontract (section (e)). |

## (d) Proposed contract template (install HIC) for the app to generate

Order follows the B&P 7159 heading order as best understood **[VERIFY order against the statute]**. Bracketed items are data
slots; **PRESCRIBED** slots are fixed text stored in a versioned `legal_texts` table (key, version, language, effective_from,
body), never edited per quote.

**Page 1**
1. Header: company legal name, DBA, address, phone, **email for cancellation notices**, **CSLB license # and classification(s)**,
   logo. Contract number, version.
2. **Date buyer signed** [signature date] and "Notice of Cancellation may be sent to: [company name, address, email]" (AB 1327).
3. Buyer name(s), mailing address, phone/email; **job site address** (or APN).
4. Salesperson: [name], **HIS registration #** [number] (or "Company officer").
5. **Approximate Start Date** [date] · **Approximate Completion Date** [date].
6. **Contract Price** [total incl. finance charges].
7. **Down Payment** [amount] + PRESCRIBED down payment notice (12-pt bold).

**Body**
8. **Schedule of Progress Payments** [milestones: phase, description of work/materials, amount] + PRESCRIBED progress
   payment notice (12-pt bold).
9. **Description of the Project and Description of the Significant Materials to be Used and Equipment to be Installed**
   [sections and lines at PRICE; options selected; exclusions line "Any of these can be added by change order"].
10. **List of Documents to be Incorporated into the Contract** [design plan + date, exclusions, warranty terms, financing
    agreement if any, HOA approval if any].
11. **Note About Extra Work and Change Orders** – PRESCRIBED.
12. **Use of Subcontractors** [x] Yes [ ] No + PRESCRIBED SB 517 disclaimer.
13. **Insurance**: PRESCRIBED CGL option filled with [insurer, phone]; PRESCRIBED workers' comp option.
14. **Client responsibilities and company terms** (company text, attorney-approved): approvals of design, chalking and
    materials; permits and HOA fees are the client's (rebilled at actual cost if advanced); trenching/gas/electrical by others
    if excluded; maintenance after install; dump fees and equipment are line items; rentals; utility locating (company/PM calls
    811); hidden conditions and how they become change orders; access, water and power; plant survival depends on watering.
15. **Warranty**: 90 days plants/softscape, 1 year hardscape, irrigation, lighting, underground; what voids it; how to request
    (portal).
16. **Payment terms**: methods, financing is between client and lender, card/financing fees, no late fees (current practice),
    lien releases provided for each paid portion on request.
17. **Dispute resolution** (optional): mediation, then arbitration only with the B&P 7191 PRESCRIBED notice and both initials.
18. **Mechanics Lien Warning** – PRESCRIBED.
19. **Information about the Contractors State License Board (CSLB)** – PRESCRIBED.
20. **Three-Day Right to Cancel** (or **Five-Day** when `client_is_65_plus`) – PRESCRIBED, with buyer acknowledgment.
21. Signatures: buyer(s) signature, printed name, date; company signature (salesperson or officer), date. Countersignature
    record.
22. **Notice of Cancellation** form – PRESCRIBED, **two copies**, pre-filled with transaction date and cancel-by date.

**Change order template:** header (company, license #, CO #, original contract # and date, job address); scope lines at price;
amount added/subtracted and new contract total; **effect on schedule of progress payments** (which milestone changes, or the new
CO payment milestones, none due before the work); effect on completion date; reason/requested by; SB 517 disclaimer; signatures
of buyer and company with dates; statement that work will not begin until signed.

**Design agreement template:** header with license #; scope (3 meetings, deliverables); fee and payment schedule; hourly extra
work (2-hour minimum); design credit; ownership after final payment; not a construction contract / not stamped by a landscape
architect; Three/Five-Day Right to Cancel + Notice of Cancellation x2; signatures.

**Completion sign-off:** existing statements plus final lien release status, Notice of Completion explanation, warranty start
dates, open punch list, final payment due.

**Implementation notes**
- Generate a PDF snapshot at signing (store in `project-files/<project>/documents/`) with the exact `legal_texts` versions
  used; keep it for at least the 10-year latent-defect period (B&P 7091 / CCP 337.15).
- Replace the honor-system checklist in `QuoteBuilder.tsx` (`CONTRACT_ITEMS`) with data checks: start/completion dates set,
  salesperson HIS valid for the company, deposit within cap, milestones sum to price and each has a description, legal text
  versions current, SB 517 answer set.
- Font sizes: render printed text at ≥ 10 pt, headings ≥ 10 pt bold, the two payment notices ≥ 12 pt bold. On the web sign page,
  use the same hierarchy and offer the PDF.

## (e) Subcontract (GC–sub) agreement notes

Subs are licensed contractors, so the HIC rules (B&P 7159) do not apply to the GC–sub contract, and **the client-facing notices
should not be on it** (today Jobber sub quotes reuse the client message). One master agreement per sub per company (their
practice), plus a short **work order** per job built from sold lines at COST (already how `sub_contracts` work). Recommended
content:

1. **Parties and licensing**: sub legal name, **CSLB license # and classification(s)** that cover the work, expiration;
   city business license; sub warrants it stays licensed for the whole job (B&P 7031: unlicensed subs cannot recover pay, and
   using one is a cause for discipline of the GC under B&P 7118). Check status at signing and at each payout.
2. **Insurance**: **workers' compensation** required (company rule: no exemptions; statute requires it for subs with employees
   now and universally from 2028); **commercial general liability** with minimum limits; GC (and ideally the owner) named
   **additional insured** with primary/non-contributory and waiver-of-subrogation endorsements; auto liability; certificates on
   file; 30-day cancellation notice. Payment blocked when expired (already in `payout_checklist`).
3. **Scope and price**: the work order lines and quantities at the agreed cost; materials supplied and delivered by the sub;
   sub receives deliveries; site protection, cleanup and haul-off; compliance with plans, codes, manufacturer specs; GC
   calls 811, sub verifies marks before digging.
4. **No client pricing**: sub sees cost only; non-solicitation of the client for the job's duration and a period after;
   sub does not accept direct payment or change orders from the client.
5. **Change orders**: only in writing, signed by the GC (PM) **before** extra work; every client CO touching the sub's scope
   needs the sub's signed CO (their rule); no payment for unapproved extras.
6. **Payment**: work-order schedule; GC pays the sub's progress payment **within 7 days after receiving the corresponding
   payment from the client**, unless otherwise agreed in writing (B&P 7108.5; 2% per month penalty for wrongful withholding;
   disputed amounts may be withheld up to 150%). Retention, if any, released within 10 days of GC receiving its retention
   (Civil Code 8814). Advances at the GC's discretion, documented and credited. Payment conditioned on a signed contract,
   current license/insurance, and **statutory conditional lien release** with each invoice and **unconditional release**
   after payment clears (Civil Code 8132–8138); **preliminary notices** from the sub's suppliers forwarded to the GC; sub
   pays its suppliers and gives supplier releases on request.
7. **Back-charges**: GC may back-charge damage the sub causes, cleanup the sub fails to do, and corrective work after written
   notice and a cure period; amounts deducted from payments with an itemized notice.
8. **Warranty back to the GC**: sub warrants its work to the GC for at least the client warranty periods (90 days softscape;
   1 year hardscape, irrigation, lighting, underground) measured from the client's completion sign-off; prompt response time;
   GC may fix and back-charge if the sub does not.
9. **Indemnity**: sub defends and indemnifies the GC and the owner for claims from the sub's work, negligence and its
   employees/lower-tier subs, to the extent allowed by Civil Code 2782 (no indemnity for the GC's sole negligence or active
   negligence; check the 2782.05 rules, which apply to some residential and private contracts) **[ask counsel]**.
10. **Independent contractor status**: own means and methods, own crew, own tools; no hours tracked; sub responsible for its
    workers' wages, taxes and safety (Cal/OSHA); W-9 on file; 1099 at year end. (Note: AB 5's construction-subcontractor
    exception, Labor Code 2781, requires a written contract, an active CSLB license, a business license, and the sub to
    control its work; the agreement should recite each element.)
11. **Schedule and performance**: start/finish dates, notice for delays, right to supplement or terminate for default after
    notice; termination for convenience with payment for work done.
12. **Permits/inspections**: who pulls (usually GC), sub attends inspections for its work, corrects failures at its cost.
13. **Spanish**: offer a Spanish version (the English version governs unless counsel advises otherwise).
14. **Signatures** via the existing sign link; an **unsigned sub contract blocks payment** (DB trigger already enforces).
15. B&P 7030 license notice and both parties' license numbers in the header.

## Sources

Primary (could not be opened from this session; cited from search results and summaries):
- B&P 7159 — [leginfo](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=BPC&sectionNum=7159),
  [california.public.law copy](https://california.public.law/codes/ca_bus_and_prof_code_section_7159),
  [lawserver copy](https://www.lawserver.com/law/state/california/codes/california_business_professions_code_7159)
- B&P 7159.5 — [Justia 2024](https://law.justia.com/codes/california/code-bpc/division-3/chapter-9/article-10/section-7159-5),
  [FindLaw](https://codes.findlaw.com/ca/business-and-professions-code/bpc-sect-7159-5/)
- B&P 7159.1 — [california.public.law](https://california.public.law/codes/ca_bus_and_prof_code_section_7159.1);
  B&P 7159.10 / 7159.14 — [Justia](https://law.justia.com/codes/california/code-bpc/division-3/chapter-9/article-10/section-7159-10)
- B&P 7164 — [Justia](https://law.justia.com/codes/california/code-bpc/division-3/chapter-9/article-10/section-7164)
- Civil Code 1689.7 — [Justia](https://law.justia.com/codes/california/code-civ/division-3/part-2/title-5/chapter-2/section-1689-7),
  [california.public.law](https://california.public.law/codes/civil_code_section_1689.7); Civil Code 1633.3 —
  [california.public.law](https://california.public.law/codes/ca_civ_code_section_1633.3)
- CSLB Home Improvement Contracts consumer guide —
  [PDF](https://www.cslb.ca.gov/resources/GuidesAndPublications/HomeImprovementContractsConsumerGuide.pdf)
- CSLB sample home improvement contract (2025) —
  [PDF](https://web.cslb.ca.gov/Resources/GuidesAndPublications/2025/SAMPLE%20HOME%20IMPROVEMENT%20CONTRACT.pdf)
- CSLB 2026 Law Book — [PDF](https://www.cslb.ca.gov/Resources/GuidesAndPublications/2026/2026_CSLB_Law_Book.pdf);
  CSLB New Laws 2026 — [PDF](https://www.cslb.ca.gov/Resources/IndustryBulletins/2026/New%20Laws.FINAL.pdf);
  CSLB New Laws 2025 — [PDF](https://www.cslb.ca.gov/Resources/IndustryBulletins/2025/New%20Laws.FINAL_links.pdf)
- AB 2622 — [CSLB release](https://www.cslb.ca.gov/Resources/PressReleases/2024/AB2622.FINAL.pdf),
  [CSLB bulletin](https://www.cslb.ca.gov/Resources/IndustryBulletins/2024/AB%202622%20Implementation.FINAL.pdf),
  [LegiScan](https://legiscan.com/CA/text/AB2622/id/3021097)
- SB 1455 — [CSLB bulletin](https://www.cslb.ca.gov/Resources/IndustryBulletins/2024/SB%201455%20changes.FINAL.pdf);
  SB 216 — [LegiScan](https://www.legiscan.com/CA/text/SB216/2021); SB 291 —
  [CSLB report](https://www.cslb.ca.gov/Resources/Reports/Senate_Bill_291_Report.pdf)
- AB 1327 — [leginfo compare](https://leginfo.legislature.ca.gov/faces/billCompareClient.xhtml?bill_id=202520260AB1327&showamends=false),
  [Senate Judiciary analysis](https://sjud.senate.ca.gov/system/files/2025-06/ab-1327-aguiar-curry-sjud-analysis.pdf),
  [LegiScan](https://legiscan.com/CA/text/AB1327/id/3201508)
- SB 517 — [leginfo](https://leginfo.legislature.ca.gov/faces/billNavClient.xhtml?bill_id=202520260SB517),
  [Senate Judiciary analysis](https://sjud.senate.ca.gov/system/files/2025-04/sb-517-niello-sjud-analysis.pdf),
  [Assembly Judiciary analysis](https://trackbill.com/s3/bills/CA/2025/SB/517/analyses/assembly-judiciary.pdf),
  [LegiScan](https://legiscan.com/CA/text/SB517/id/3227534)
- SB 189 (2010 lien-law recodification, Civil Code 8000+) —
  [chaptered PDF](https://leginfo.ca.gov/pub/09-10/bill/sen/sb_0151-0200/sb_189_bill_20100930_chaptered.pdf);
  SB 190 (2011) — [enrolled](https://www.leginfo.ca.gov/pub/11-12/bill/sen/sb_0151-0200/sb_190_bill_20110621_enrolled.html)

Secondary:
- [Green Law Group – HIC requirements](https://thegreenlawgroup.com/wp-content/uploads/2017/08/Home-Improvement-Contract-Requirements-081717.pdf)
- [Sweeney Mason – 2026 HIC changes](https://smllp.com/new-legislation-regarding-significant-changes-to-home-improvement-contract-requirements/)
- [Smith Currie – New California construction laws for 2026](https://www.smithcurrie.com/publications/california-law-notes/new-california-construction-laws-for-2026/)
- [Business Insurance – comp mandate delay](https://www.businessinsurance.com/california-governor-signs-bill-to-delay-comp-mandate-for-contractors/)
- [USD CPIL – AB 2622](https://sites.sandiego.edu/cpil-blog/?p=934)

Not verified from any source in this session and stated from general knowledge (confirm with counsel): B&P 7071.19 CGL
option wording, the workers' comp disclosure wording, B&P 7191 arbitration notice, Civil Code 1632 scope, Civil Code 1633.3
exclusions, B&P 5641 exemptions, Civil Code 2782/2782.05, Labor Code 2781, retention/NOC periods.
