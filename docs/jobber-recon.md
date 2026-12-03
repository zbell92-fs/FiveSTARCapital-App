# Jobber recon for the history import

Read-only look at the Jobber account behind the Jobber MCP connector, done 2026-12-03 to plan the
one-time "bring over ALL Jobber history" import. Only search/get tools were used, and nothing was
created or changed. Client names, phones, emails and addresses are left out on purpose (clients are
"Client A", "Client B"...). Redacted raw JSON examples for each record type were saved outside the repo
(session scratchpad `jobber-samples/`). Staff and subcontractor business names are kept.

## 1. Which company this account covers

**This Jobber account is FiveSTAR Landscape only. Capital Landscape is not in it.**

Evidence:
- Every client quote message, line-item description and catalog item says "FiveSTAR" ("FiveSTAR to help
  client coordinate any necessary permits...", "FiveSTAR installs...", "FiveSTAR Magazine/Mailer Ad Discount",
  "FiveSTAR Design Refund"). Design quotes say "FiveSTAR Landscape is pleased to present you...".
- Full-text searches for "Capital", "Capital Landscape" and "Erik" (Capital's salesperson, Erik Peri) return
  **zero** quotes, jobs or clients. No user named Erik Peri appears anywhere.
- There is one client hub (`client_hubs/b2790c90-...`) and one number series per record type
  (quotes 4 to 790, jobs to 220, invoices 15xxx), so this is one Jobber account, not two.
- Jobber users seen (as salesperson, visit assignee or completer): Timothy Bell, Mark Chester, Ed Benner,
  Ron Singh, TJ Gagnier, Ryan Driffill, Zachary Bell, Taylor Tran. All of them are FiveSTAR people,
  or (Tim, Mark) people who sell for both companies.

**Next step:** ask Tim whether Capital has its own Jobber account (another login or subscription). If it does,
the MCP connector has to be pointed at that account too (one connection per Jobber account), and the import
runs twice. If Capital never used Jobber, its history lives somewhere else.

**How to tag each record with a company:** because the account is FiveSTAR-only, everything imported from it
gets `company = FiveSTAR`. If Capital records ever turn up in the same account, there is no custom field or tag
that splits them. The only signals would be the salesperson (Erik Peri = Capital), wording in the quote message
or line items, or a manual list. Clients have no custom fields, and quotes don't expose any. The only custom field
found is on properties: "Gate Code".

**History depth:** the account only goes back to **early April 2026**. The oldest request is 2026-04-02, the
oldest client 2026-03-31 and the oldest quote is #4 on 2026-04-10. Anything before that (older jobs and
commission history) is not in Jobber. Some clients were bulk-created around April 30 and May 13, which
looks like an import from an older system.

## 2. Record counts

| Type | Count | How measured | Page size / paging |
|---|---|---|---|
| Clients | **681** (includes ~15 subcontractor "clients") | no totalCount; final cursor = base64 "681" | max 100; cursor is base64 offset |
| Properties | **749** | `totalCount` | max 50 |
| Requests | **589** | `totalCount` | max 50 |
| Quotes | **682** (numbers 4 to 790; gaps = deleted) | no totalCount; final cursor = base64 "682" | max 100 |
| Jobs | **195** (numbers to 220) | `totalCount` | max 50 |
| Invoices | **610** (numbers ~15388 to 15997) | `totalCount` | max 50 |
| Visits | **257** (232 completed) | `totalCount` | max 50 |
| Products & services | **530** active | `totalCount` | max 50 |

Paging: cursors are base64-encoded integer offsets ("MTAw" = "100", "Njgy" = "682"), so you can jump straight to
an offset (for example `cursor = base64("600")`). Clients and quotes return no `totalCount`; the other types do.
Clients and quotes come back oldest first when browsed (quotes newest first by default). Line items inside a record
are paged too (`lineItems.totalCount` + pageInfo), so long quotes may need a second call.

Rough cost of a full pull: about 7 list pages for clients and quotes, then one `get_*` per quote (682), job (195),
invoice (610) and request (589). That is about 2,100 detail calls in total. No rate limit was hit during this recon
(about 45 calls). Even so, pace the import and make it resumable.

## 3. Field shapes

General conventions:
- **IDs** are Jobber GraphQL global IDs, base64 of `gid://Jobber/<Type>/<number>`. Keep them as
  `jobber_id` on every imported row so the import can be re-run without creating duplicates.
- **Money** is a JSON number in **dollars**, often fractional (`68.13`, `32.777778`, `4.499963`).
  Convert with `round(x * 100)` to integer cents. Totals are pre-computed (`amounts.subtotal`, `discountAmount`,
  `depositAmount`, `total`), and line totals don't always equal qty × unit price exactly.
- **Dates** are ISO-8601 UTC (`2026-11-30T19:54:50Z`). Visit `completedAt` comes with a local offset
  (`-08:00`). All-day job dates are stored as `08:00Z` to `07:59:59Z` (Pacific midnight).
- **Line items** (quote/job/invoice): `name` (catalog code + name, e.g. `"20-011 Pavers – Basalite Classic (60mm)"`),
  `description`, `quantity`, `unitPrice`, `totalPrice`, `taxable`, plus on quotes `optional`, `recommended`, `textOnly`,
  `sortOrder`. **Quote, job and invoice lines carry no unit cost.** "Title" lines (`"03-000 Irrigation Title"`) are $0
  section headers. Discounts, design refunds and "Contract Increase" are ordinary negative or positive lines.

### Client (`get_client`)
`id, name, firstName, lastName, title, secondaryName, companyName, isCompany, isLead, isArchived, email, phone,
leadSource, sourceAttribution{displayLeadSource, sourceText}, createdAt, updatedAt, jobberWebUri, billingAddress{street1,
street2, city, province, postalCode, country}, emails[{address, description, primary}], phones[{number, normalizedPhoneNumber,
description, primary, smsAllowed}], tags{nodes[{label}]}, customFields[]`.
- Tags seen: "Delinquent", "Follow-Up". Lead source example: "Direct Mail Office". `customFields` was empty.
- **Subcontractors are clients** named `"<Company> - CCL#: <license>"` (for example "Robby Landscape - CCL#: 651066",
  "DSS Landscape", "Goldstar Landscape", "Marshall Landscape", "Morales Landscape", "Ortiz Landscape", "West Coast
  Pavingstone", "V & D Landscaping", "GS Landscaping", "ASL General Contractor", "Littleton Construction",
  "Pura Vida Landscapes", "AAA Construction", "ACM Construction Services", "Creative Hardscapes", "Stuart Brocksen").
  The import must route these to `subcontractors`, not `clients`. They can be recognised by the `CCL#:` suffix in the name.

### Property (`get_property`)
`id, name, createdAt, isBillingAddress, routingOrder, address{street1, street2, city, province, postalCode, country, geoStatus,
coordinates{latitude, longitude}}, client{id,name}, taxRate, customFields[{label:"Gate Code", value}]`.
Some gate codes are also typed into `street2` ("Gate Code #...").

### Request (`get_request`)
`id, title, status (new|converted|archived|upcoming|overdue|unscheduled|assessment_completed...), source ("internal"),
isScheduled, contact{...}, amounts.total, client, property, lineItems, notes, noteAttachments, assessment{title, instructions,
startAt, endAt, duration, completedAt, isComplete, clientConfirmed}, relatedWork{jobs, quotes}`.
Titles follow `IC - <City> - <initials>` (IC = initial consultation; the initials are the scheduler: BG, AJ, ST). There are also
`Warranty - ...` / `Warranty Request - ...` / `Possible Warranty` requests, which should map to warranty tasks.
`assessment.instructions` holds the lead's project interest ("patio/hardscape").

### Quote (`get_quote`)
`id, quoteNumber (string), title, status (draft|awaiting_response|approved|changes_requested|converted|archived), createdAt,
updatedAt, sentAt, transitionedAt, clientHubViewedAt, jobberWebUri, clientHubUri, message, amounts{subtotal, taxAmount,
discountAmount, depositAmount, outstandingDepositAmount, total}, lastTransitioned{approvedAt, changesRequestedAt, convertedAt},
salesperson{id, name}, request{id}, convertedJobIds[], lineItems[...], internalNotes[{message, createdAt, pinned}]`.
- `message` is the client-facing contract text (section 4).
- `salesperson` is a single Jobber user. On change-order and sub quotes it holds the **PM** (Ryan Driffill), not the
  original salesperson.
- Kinds of quote, which can only be told apart by **title convention**:
  - Install quotes: `"<Client> - <Area> - Quote"` / `"- Estimate"`.
  - Design contracts: `"... - Design"`, $1,000 to $2,000 "Design Fee" line, 10% deposit.
  - Change orders: `"... - Change Order N"`, `"C/O"`, `"CO"`.
  - **Subcontractor contracts and sub COs**: quotes to a sub "client", titled `"<Sub> - <Client> - <Area> - Quote"`.
  - Warranty: `"... - Warranty"`.
  - Template leftovers: `"Client's Name - Location of Work - Change Order {...}"`.
- Client COs and sub COs come in pairs (for example quote 787 to the client for $12,000 and quote 788 to the sub for $6,000).
- **Sub contract pricing**: some sub quotes use real sub prices per line (quote 700: sod $1.22/sf against client $3.25).
  Others reuse the client price-book lines and subtract a quote-level discount down to the sub's number
  (quote 788: subtotal $12,793.75, discount $6,793.75, total $6,000). Line-level cost is therefore not reliable; take the
  sub quote **total** as the sub contract amount.
- Signed contracts: approval adds an internal note "Signed copy of quote #N". Notes like "<Client> Landscape Contract -
  signed by client & sales" mean a separate signed contract PDF exists. **Note attachments on quotes are not exposed by
  this API.** PDFs would have to come from a Jobber data export or be downloaded by hand.

### Job (`get_job`)
`id, jobNumber, title, status (action_required|late|unscheduled|upcoming|archived...), type (ONE_OFF), billingType (FIXED_PRICE),
instructions, createdAt, startAt, endAt, completedAt, client, property, relatedWork{quote{id}, request{id}}, amounts{total,
invoicedTotal, uninvoicedTotal, jobBalanceTotal, jobBalanceOutstanding}, lineItems, visitsInfo, visitSchedule`.
- The title suffix is the **PM or designer's initials**: `- RD` (Ryan Driffill), `- ZB` (Zachary Bell), `- SA` (likely
  Scott Armstrong), `- LB`, `- SP`, `- PL`, `- MR` (design jobs). There is no PM field. Parse the suffix and confirm the
  initials with Tim.
- Each approved CO is converted into its **own job**, so jobs need to be grouped by client and property into one project.
- Design contracts become their own job (`"... - Design - SP"`).

### Invoice (`get_invoice`)
`id, invoiceNumber, subject, status (draft|awaiting_payment|sent_not_due|past_due|paid|bad_debt|voided), createdAt, issuedDate,
dueDate, receivedDate, clientHubUri, dateViewedInClientHub, paymentTerms{net,label}, amounts{subtotal, taxAmount, discountAmount,
depositAmount, tipsTotal, paymentsTotal, invoiceBalance, nonTaxAmount, total}, billingAddress, client, lineItems{... date, category
PRODUCT|SERVICE}, payments{nodes[{amount, entryDate, adjustmentType, tipAmount, jobberPaymentPaymentMethod, jobberPaymentLast4,
jobberPaymentTransactionStatus}]}, relatedWork{jobs[{jobNumber}], visits}`.
- **Each invoice is one milestone of the payment schedule.** PMs create the whole schedule up front as drafts
  ("Deposit", "Site Prep/Material Order", "Concrete Pour", "Plant Delivery", "Completion of Landscape"...). Every milestone
  invoice re-lists all job lines with **fractional quantities** (for example 0.36 of each line for a $12,500 slice of a
  $35,000 job). Import the invoice as a milestone (subject + total + status + dates) and don't copy its lines.
- Many drafts exist (the future schedule). Map `draft` to an unbilled milestone and `paid` to paid.

### Visit (`search_visits` / `get_visit`)
`id, title, allDay, startAt, endAt, duration, status, isComplete, completedAt, completedBy (name), createdAt, instructions,
clientConfirmed, arrivalWindow, assignedUsers[{id,name}], job{id}`.
Visits are PM "Job Check", "Job Walk" and install days. Assignees are staff only; subs never appear.

### Product / service (`search_products_and_services`)
`id, name, description, category (product|service), defaultPrice, internalCost, taxable, markup (%), expectedDurationMinutes, active`.
- **This is the only place Jobber holds cost.** Markups run 110% to 160% (cost ≈ 40 to 48% of price). Only active items are returned.
- Two catalog generations coexist with the same codes (older "product" ids ~4779xxxx and newer "service" ids ~5531xxxx, wording
  differs), along with helper items ("Discount", "Contract Increase", "Scope of Work", "99-000 Exclusions", "Permit Fees",
  "Client Information"). Clean these up before seeding the price book.

## 4. Warranty link and contract text

**Warranty link: not found through the API.** None of the 15 quotes opened (install quotes from Ed Benner, Ron Singh, TJ Gagnier,
Timothy Bell and Ryan Driffill; design quotes from Mark Chester; COs; sub contracts) contains a URL in `message`, line items or
notes. Searches for "warranty", "guarantee", "softscape" and "http" found only quote titles. The link Tim describes is most likely
in Jobber's account-level **Settings → Quotes → "Contract / Disclaimer"** text (or the quote PDF footer). That text prints on every
quote and in the client hub, but this API doesn't return it. **Ask Tim to copy the warranty link(s) and the disclaimer text from
Jobber settings**, or open one quote in the client hub and copy it from there. Capital's link would be in Capital's own account.

**Contract text that does come through** (`quote.message`) is quoted verbatim below.

### A. Install quote message (current version, every salesperson's install quotes, e.g. quotes 462, 700, 776, 784)

> The schedule of progress payments must clearly outline each phase of work, detailing the type and amount of work or services to be provided in each phase, as well as the corresponding amount for each proposed progress payment. It is important to note that it is unlawful for a contractor to collect payment for work that has not yet been completed or for materials that have not yet been delivered. However, a contractor may request a down payment.
>
> Enclosed with this quote are two financing options available to you. Should you have any questions or require assistance, please do not hesitate to contact your salesperson.
>
> A. Client to approve Landscape design, job chalking and all job materials.
> B. FiveSTAR to help client coordinate any necessary permits and engineering costs direct to a licensed plumber and/or electrician
> C. Client to pay all necessary trenching, gas and electrical work, client to pay cost direct.
> D. Homeowner is responsible for all weed control, sprinkler adjustments, fertilizing and maintenance.

The older version (quotes 56 and 106, May to June 2026) has only the first two paragraphs, without items A to D. Sub contract quotes
(for example 700) reuse version A word for word.

### B. Design contract message (quote 761, Mark Chester)

> \*Additional design modifications, site visits and/or consultation with client or client's contractor available at $150.00 per hour (two hour minimum). Payable at time of service.
>
> \*Rebate fee if construction agreement signed.

Design Fee line description (verbatim):

> FiveSTAR Landscape is pleased to present you, our esteemed client, with a FiveSTAR design meticulously crafted by our team of experienced designers. This design will serve as a visual representation of your ideal backyard. Our designers possess extensive knowledge of the plants that flourish in the Sacramento area. Custom to scale landscape design provided showing all hardscape, landscape, plant material with color pictures all done to client satisfaction.

### C. Change orders and sub change orders
`message` is null. No terms text.

### Deposit wording and amounts
There is no deposit sentence in the message. The deposit is a quote field: `depositAmount: 1000` on install quotes (matches the
CSLB 10% / max $1,000 rule) and `150` (10%) on a $1,500 design. It is collected through Jobber Payments, then shows up on the first
"Deposit" invoice as `adjustmentType: "DEPOSIT"` with `depositAmount` set.

Other recurring line-item terms worth keeping as price-book text: "Planting Plan" (conceptual, not to scale, California natives),
"99-000 Exclusions: Any of these can be added by change order", "Permit Fees: Billed at the actual cost charged by the issuing agency",
"Discount: including $X design reimbursement" (100% of the design fee credited toward the install).

## 5. Payments, deposits and cost

- Payments only appear inside `get_invoice → payments.nodes`. There is no standalone payment search, so payments have to be read
  invoice by invoice (610 calls).
- Each payment record has `amount`, `entryDate`, `adjustmentType` (`PAYMENT`, `DEPOSIT`; refunds and adjustments probably use
  other values), `jobberPaymentPaymentMethod` (`CREDIT_CARD`, `BANK_ACCOUNT`; checks or cash recorded by hand would show other
  values) and the last 4 digits. Tips are a separate field.
- Some invoices are `paid` with `paymentsTotal: 0` and `invoiceBalance: 0`. These are deposit invoices settled by the quote deposit,
  or CO invoices settled another way. One shows `balance: -40` (overpaid). Import `amounts` as given and reconcile against
  `jobs.amounts.jobBalanceOutstanding`.
- **Line items carry no cost.** Cost exists only on the product catalog (`internalCost`) and, for subs, as the sub quote total.
  To rebuild historic job cost: (a) use sub quote totals per project (the best source), or (b) match line names to the catalog and
  use `internalCost` (approximate, because catalog costs have changed since).
- Commissions and payouts are not in Jobber. They live in the trackers and in Shamarie's records.

## 6. What makes the import tricky

1. **Capital isn't here.** Confirm whether a second Jobber account exists before designing company assignment.
2. **Only 8 months of history** (April to December 2026). Older history needs another source.
3. **Subs are stored as clients, and sub contracts as quotes.** Detect them by the `CCL#:` client name. Pair sub quotes with
   client quotes and jobs by the client name in the title ("<Sub> - <Client> - ..."). Titles are free text, so expect misses
   and plan a manual review list.
4. **One project = many jobs**: the main job, one job per approved CO, and a design job. Group by client + property and order
   by date.
5. **PM is only in the job title suffix** (RD/ZB/SA/...). The salesperson on CO and sub quotes is the PM, so take the
   salesperson for commission from the original install quote.
6. **Invoices are milestones with fractional line copies.** Import header totals only.
7. **No cost on transactions.** See section 5.
8. **Signed PDFs and attachments are not reachable** through this API (quote notes only carry text; requests expose
   `noteAttachments`, which were empty in the sample). A Jobber CSV/PDF export or manual download is needed for signed
   contracts and photos.
9. **Archived records** are included in searches (status `archived` on quotes, jobs and requests; `isArchived` on clients).
   Archived quotes are mostly dead or replaced bids (90-day rule) and sub copies. Import them with their status rather than
   dropping them.
10. **Data quality**: template titles left unchanged ("Client's Name - Location of Work..."), null titles, typos in names,
    gate codes in `street2`, two catalog generations, a test request ("tEST"), and "Tim Bell" as a client.
11. **Money precision**: unit prices with 6 decimals. Convert totals to cents and store line totals as given (don't
    recompute qty × price).
12. **Rate limits**: none hit at about 45 calls. Throttle anyway and checkpoint by `jobber_id`.

## Suggested import order
1. Users → profiles (match by name).
2. Products/services → price book (dedupe the two generations, keep `internalCost`).
3. Clients → split into clients and subcontractors (`CCL#:`).
4. Properties.
5. Requests → leads (+ assessment as a consultation).
6. Quotes → quotes / change orders / design contracts / sub contracts (classified by title and recipient).
7. Jobs → grouped into projects.
8. Invoices → milestones, and payments → `client_payments` (insert with automatic payout queuing disabled, so history
   doesn't create new payouts).
9. Visits → schedule history.
