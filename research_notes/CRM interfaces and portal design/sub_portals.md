# Subcontractor / trade-partner / vendor portals in construction software (Dec 2026)

Scope: what subs can see and do in the leading portals, how they get in, money and compliance flows, language and mobile, and what drives or kills adoption. The goal is to plan the sub portal for FiveSTAR / Capital (100% subcontracted landscape design-build, small crews, iPhone, Spanish).

Method note: about 20 searches and fetches. Vendor help-center pages were preferred over marketing pages. Many claims are vendor marketing and are flagged as such. Several products (BuildBook, Contractor Foreman, Knowify, Siteline, Levelset's e-sign specifics) had thin public documentation in what I could reach; see the Gaps sections.

## 1. Access: account vs magic link vs SMS; one login across GCs; crew members

### Takeaway
The market splits in two. The "full account" portals (Buildertrend, Procore) give each sub a login and solve "many GCs" with portal linking or one network identity. The "no login" portals (JobTread, Houzz Pro, Ressio, BuildFolio) send emailed magic links per document or job, and ask for a password only when the sub wants the mobile app or a multi-project view. Vendors marketing to small residential builders say outright that no-login links drive sub usage.

### Cited Findings
- Buildertrend: subs get an invitation email. A sub already on Buildertrend chooses "Login with existing username and password" to link portals, then switches between builders from a dropdown at the top left with no separate logins. Mobile app on the App Store and Google Play; Forgot Password for resets. — [Buildertrend Subcontractor FAQs](https://buildertrend.com/help-article/subcontractor-faqs/)
- Buildertrend's Sub Portal uses personal logins, not magic links ("each subcontractor can access the schedule with their own personal login"). — [Buildertrend subcontractor software](https://buildertrend.com/communication/subcontractor-software/)
- Buildertrend sub/vendor permissions are a fixed role-based set that builders cannot customize per field, except toggles in the Permission Wizard (for example, the full schedule versus assigned items only, or approved COs). — [Buildertrend Subcontractor Overview](https://buildertrend.com/help-article/subcontractor-overview/)
- JobTread vendor portal: "In most cases, no username or password is needed. Clicking a link in any email opens the portal." A password is needed only if the vendor adds JobTread as a mobile app. Free for vendors. Vendors switch between contractor portals by clicking the contractor logo at the top left, and a navigation panel switches projects. — [JobTread Vendor Portal help](https://jobtread.com/resources/help/vendor-portal)
- Houzz Pro Subcontractor Dashboard: pros email a personalized link, and subs "access important project info without creating an account". Access is limited to invited projects, and the link can be bookmarked on desktop or phone. An optional account adds multi-project management and Daily Logs. Houzz claims the no-login design increases usage for "hard-to-reach and non-tech savvy subs" (marketing claim, no data). — [Houzz Pro subcontractor dashboard](https://pro.houzz.com/for-pros/feature-subcontractor-dashboard)
- Ressio: the vendor receives an email with a magic link and needs no account. Compliance document uploads use the same link. — [Ressio Vendor Portal](https://go.ressiosoftware.com/features/vendor-portal)
- BuildFolio: "Each job gets its own magic link for that sub". Revoking is one click that disables the link. — [BuildFolio subcontractor portal](https://build-folio.com/subcontractor-portal/)
- Procore: a sub gets paid through Procore Pay only with its own free or paid Procore company account. The invite goes to the sub's "invoice contact", and a sub without an account is prompted to create a free Procore company account and add a bank account. Free accounts are US/Canada only. — [Procore: Set up Procore Pay as a payee](https://support.procore.com/products/online/procore-pay/tutorials/set-up-procore-pay-as-a-payee)
- Reddit (r/ConstructionManagers, Dec 2023): a sub added to a GC's Procore ended up with "several different logins now which can be annoying". Another commenter: one login works only if every GC uses the same email for the sub; different emails create duplicate logins. — [Reddit thread](https://lr.eu.psf.lt/r/ConstructionManagers/comments/18oh7v2/is_procore_reliable/kex8u08/?context=3)
- Procore itself markets against a "Login Tax" (hours lost logging in and out of dozens of Procore accounts). — [Procore webinar: connected network](https://www.procore.com/webinars/the-connected-network-and-your-unified-workspace)
- BuildBook: unlimited external users on every plan (SourceForge listing). I found no BuildBook docs on how subs sign in. — [SourceForge BuildBook](https://www.sourceforge.net/software/product/BuildBook)

### Inferences
- For two GCs with a small, fixed sub list, the best pattern is a tokenized link for each action (sign, view job, upload COI, mark done), plus an optional "my jobs" home for subs who want it. The app already has /sign/<token> and /portal/<token>, which fits.
- FiveSTAR and Capital are separate companies, but some subs probably work for both. The Buildertrend and JobTread "switch GC by logo" pattern maps to one sub identity, keyed by phone or email, that sees jobs from both companies. Data stays separate and each job is branded by its company. Duplicate identities by email (the Procore Reddit complaint) are the pitfall: key on the subcontractor record and allow several contacts.
- None of the sources I found documents SMS magic links as the primary access path. Buildertrend offers text notifications (below). SMS-first links would be a differentiator for iPhone crews, but that is my inference, not a sourced fact.

### Gaps
- Multiple crew members per sub company: Buildertrend's FAQ does not cover it. Procore uses company accounts with an "invoice contact" and "eligible signers", which implies several users per company, but I did not confirm crew-level roles. Not documented for JobTread or Houzz.
- No source on whether any vendor uses SMS one-time codes or SMS links for sub login.

## 2. Work: bids, scope at cost, contracts/POs + e-sign, CO sign-off, schedule, address, files, punch, daily logs, messaging

### Takeaway
Across the leaders, the sub's work surface is the same set of items: their purchase order or work order (their cost only), the schedule items assigned to them, the files shared with them, tasks or punch items, daily logs and photo uploads, and messages. Client pricing is hidden by design. Buildertrend shows subs approved change orders "but not pricing". Approving a PO or work order with an e-signature is the main "contract" action.

### Cited Findings
- Buildertrend, what subs see: job location, notes and PM contact. Customer contact details only if the builder allows. Schedule: only their assigned items unless the builder allows the full schedule. Files: only the folders they are granted. Daily logs: those shared with them, and they can create their own. — [Buildertrend Subcontractor Overview](https://buildertrend.com/help-article/subcontractor-overview/)
- Buildertrend change orders: active subs can view approved COs and their attachments "but do not have access to pricing information". — [Buildertrend Subcontractor Overview](https://buildertrend.com/help-article/subcontractor-overview/)
- Buildertrend bids and POs: active and inactive subs can get bid requests (inactive subs by email, active subs in the portal). Active subs can approve POs, request payment and view bill details. Builders can keep bid notes private. Subs can message internal users on their jobs and create or answer RFIs they are tagged on. — [Buildertrend Subcontractor Overview](https://buildertrend.com/help-article/subcontractor-overview/); [Buildertrend Bids overview](https://helpcenter.buildertrend.net/en/articles/9692876-bids-overview)
- Buildertrend tasks: subs can view shared tasks but cannot create, assign or complete them. Files: subs upload into "Subcontractor Uploaded Files" (photos, documents, video) or attach files to any feature. Messaging: Direct Chat, Comments or Messages. Global search covers schedule, daily logs, COs, files, messages, RFIs and bills/POs (title, description, scope of work). — [Buildertrend Subcontractor FAQs](https://buildertrend.com/help-article/subcontractor-faqs/)
- JobTread vendor portal: submit bids and discuss scope; accept purchase orders and work orders; share photos, ask questions and submit daily logs; submit bills and receipts; view and complete tasks; message the contractor; customizable notifications. — [JobTread Vendor Portal help](https://jobtread.com/resources/help/vendor-portal)
- JobTread vendor order approval: the vendor gets an email, e-signs at the bottom of the vendor order if a signature is required, and clicks the green Approve button. — [JobTread: Approve a vendor order](https://www.jobtread.com/resources/help/vendor-portal/approve-a-vendor-order); [JobTread: Submit a bid](https://www.jobtread.com/resources/help/vendor-portal/submit-a-bid)
- Houzz Pro (no login): view and download shared files (plans, drawings); upload documents and photos; view assigned tasks, mark them complete and add notes, photos or files; view assigned schedule items and mark them complete (full schedule optional). The pro is alerted when a sub uploads or completes something. — [Houzz Pro subcontractor dashboard](https://pro.houzz.com/for-pros/feature-subcontractor-dashboard)
- Raken "collaborator reports": the GC invites external subs to file their own daily reports. A "Super Daily" merges the GC's report and all sub reports for a date into one PDF, and includes only subs who submitted that day. Raken's blog ties free sub invitations to its premium plan. — [Raken collaborator reports](https://rakenapp.com/features/collaborator-reports); [Raken Super Dailies](https://help.rakenapp.com/en/articles/2786391-raken-super-dailies-overview); [Raken blog](https://www.rakenapp.com/blog/why-your-subcontractors-dont-suck)
- Fieldwire: free plan up to 3 projects, 100 sheets and 5 users, with offline plans, markups and punch lists. Tasks carry location, trade, priority and owner, with two-step verification for punch items (sub marks done, GC verifies). — [Fieldwire free software blog](https://www.fieldwire.com/blog/free-construction-management-software/); [Fieldwire App Store](https://apps.apple.com/us/app/fieldwire-construction-app/id780165517)
- Projul (vendor blog): sub portal for viewing schedules and daily logs and uploading documents; no per-user fees. — [Projul subcontractor management](https://projul.com/blog/subcontractor-management-software/)
- Knowify: focused on GC-side sub compliance and costs (stores sub documents with expiration dates, warns when a sub with missing paperwork is added to a project, logs bills against budget). I found no sub-facing portal feature list. Projul's comparison page claims Knowify has no client portal, which Knowify's features page contradicts. — [Knowify sub management](https://knowify.com/?p=29781); [Projul vs Knowify](https://projul.com/competitors/projul-vs-knowify/)
- CoConstruct: acquired by Buildertrend in Feb 2021. Competitor summaries say no new projects can start after April 1, 2027 and migration must begin by June 30, 2027 (another source says March 31, 2027). Buildertrend now says CoConstruct is "fully part of Buildertrend". I found nothing on the fate of its trade-partner features. — [Buildertrend press release](https://buildertrend.com/press-releases/coconstruct-acquisition); [Projul migration guide](https://projul.com/blog/coconstruct-shutdown-migration-guide/); [CoConstruct](https://coconstruct.com/)

### Inferences
- The FiveStarCapital design (sub contracts built from quote lines at price-book COST; get_sign_request shows subs cost only) matches industry practice. Buildertrend's rule that approved COs show to subs without pricing is the same separation.
- CLAUDE.md says every CO touching a sub's scope needs that sub's sign-off. In the products reviewed, subs see approved COs (Buildertrend) or approve POs and work orders (JobTread), but I found no product that requires a sub e-signature on a client CO. The app's "CO = new sub work order at cost, sub signs" is stricter than the norm. A JobTread-style one-tap "Approve" with typed-name e-sign is the closest pattern.
- Fieldwire's "sub marks done, GC verifies" punch pattern and Houzz's "mark complete + add photo" fit landscape punch and warranty callbacks well.
- Raken's Super Daily suggests a single per-job daily view that merges PM notes with sub-submitted photos and notes.

### Gaps
- Contractor Foreman: I found no public documentation of a sub-facing login or portal. The comparison sites describe its GC-side sub features (bids, compliance, 60-day COI expiry widget) only. — [ClickUp roundup](https://clickup.com/blog/project-management-software-for-subcontractors/)
- BuildBook: no public trade-partner portal docs found.
- Procore's sub-side project tools (scope, schedule, punch) for invited collaborators were not documented in what I reached. Only the Procore Pay flows were.

## 3. Money: invoices/pay apps vs GC-generated payments, status, lien waivers (CA), retainage, early pay, back-charges

### Takeaway
Large-GC tools (Procore Pay, Textura, GCPay, Siteline) assume the sub submits a pay application and lien waivers each cycle, and they tie waiver release to payment. Residential tools (Buildertrend, JobTread) let subs "request payment" or submit bills and show payment status. California waivers must substantially follow the four statutory forms (Civ. Code 8132/8134/8136/8138). A conditional waiver binds only on evidence of payment. Procore's "locked-until-paid" unconditional waiver is the best-documented protective pattern.

### Cited Findings
- Buildertrend: subs view payments in an Online Payment Report, receive payments on mobile, and set up ACH deposits (Sub/Vendor Setup > Payments). ACH typically takes 2–3 business days and mailed checks 3–14 days. — [Buildertrend Subcontractor FAQs](https://buildertrend.com/help-article/subcontractor-faqs/)
- JobTread: vendors submit bills and receipts "to get paid faster". — [JobTread Vendor Portal help](https://jobtread.com/resources/help/vendor-portal)
- Procore Pay, waiver protection: unconditional waivers are "locked-until-paid". If a payment fails, the waiver stays locked. GCs cannot grant themselves permission to unlock signed waivers; only the sub's invoice contact can. Sources differ on whether release happens when payment is initiated or when it reaches the bank. For payments made outside Procore Pay, an eligible signer at the sub releases the waiver manually. — [Procore: Payment and Lien Waiver Protection](https://v2.support.procore.com/process-guides/payee-user-guide/payment-and-waiver-protection)
- Procore Pay, payment requirements: payors set requirements that warn users and block sending payment. A checklist ticks off items until all are met. Manual holds can be placed on invoices. Sub-tier waivers have statuses (Not Submitted, Requested, Review Pending, Revise and Resubmit, Approved) and can be marked Not Required. — [Procore: Configure payment requirements](https://v2.support.procore.com/en-au/product-manuals/procore-pay/tutorials/configure-payment-requirements-as-a-payor); [Procore: Sub-tier waiver statuses](https://support.procore.com/products/online/user-guide/company-level/payments/faq/what-are-the-sub-tier-lien-waiver-statuses-on-a-subcontractor-invoice-with-procore-pay); [Procore: automate trailing unconditional waivers](https://www.procore.com/whats-new/automate-trailing-unconditional-waiver-compliance)
- California: waivers must substantially follow the four statutory forms. Conditional Progress (8132) is used before a progress payment and is effective only if the claimant is actually paid. Unconditional Progress (8134) is signed once the payment has been received. Conditional Final (8136). Unconditional Final (8138). A conditional release binds only with evidence of payment (a paid check endorsement or written acknowledgment). A release is not binding until the claimant signs and delivers it. — [CSLB waiver and release forms](https://www.cslb.ca.gov/consumers/legal%5Fissues%5Ffor%5Fconsumers/mechanics%5Flien/Conditional_And_Unconditional_Waiver_Release_Form.aspx)
- Levelset: using a non-statutory or wrong form makes the waiver invalid (§ 8122 voids non-statutory waivers). Notarization is not required in CA and "could also potentially invalidate" the waiver (vendor content). — [Levelset CA lien waiver guide](https://www.levelset.com/blog/california-lien-waiver-forms-guide/); [Levelset: notary](https://www.levelset.com/blog/california-lien-waiver-notary/)
- Textura sub fees: 0.22% of contract value, capped at $5,000 for projects created after Jan 19, 2023 ($3,750 before); a $50k contract costs $110; sub-tier contracts cost a flat $100 (NA). — [Oracle: How the contract usage fee is calculated](https://docs.oracle.com/cd/E97085_01/TPMhelp/en/North_America/10316948.htm); [Oracle: Textura usage fees](https://docs.oracle.com/cd/E97085_01/TPMhelp/en/North_America/10323283.htm)
- Textura criticism: an ASA attorneys' council analysis (via Levelset) found the contract does not specify what the fees amount to, and subs bid without knowing the costs they will incur. — [Levelset: Textura CPM for subcontractors](https://www.levelset.com/blog/textura-cpm-subcontractor/)
- GCPay: Capterra ~4.7 (~480–490 reviews), G2 ~4.6 (421). Subs praise ease of use ("easiest pay app portal"). Reviewers want built-in e-sign and online notarization (one said Textura has it). G2's summary mentions some complaints about extra fees. — [Capterra GCPay reviews](https://www.capterra.com/p/182990/GCPAY/reviews/); [G2 GCPay](https://www.g2.com/products/gcpay/reviews_and_filters)
- Billd (sub material financing): the sub uploads a material quote, Billd pays the supplier, and the sub repays within up to 120 days or when the GC pays, whichever is sooner. Interest rate not published. Billd reports on-time payments to credit bureaus. — [Billd FAQs](https://billd.com/faqs/); [Billd material financing](https://billd.com/contractor-materials-financing/); [Construction Dive](https://www.constructiondive.com/news/payments-firm-billd-100m-debt-construction-subcontractors/636652/)

### Inferences
- Pay applications (AIA G702/G703-style) suit commercial work, not small landscape crews paid by milestone. The app's GC-generated payout (on_client_payment queues the sub payout) is the right model. The sub portal should show status (queued > PM okayed > approved > paid, with ACH/check and date) more than offer an invoice-submission form. An optional "request payment / upload bill" for extras would match Buildertrend and JobTread.
- Lien waivers: generate the CA statutory form text verbatim (never paraphrase). Have the sub sign a Conditional Progress/Final waiver before release, and auto-produce the Unconditional waiver for signature when the payment clears. Copy Procore's locked-until-paid idea: an unconditional waiver signed in advance only "releases" once the app records the payout as paid. That lines up with companies.require_lien_waivers already in the schema.
- Back-charges and advances: none of the sources showed sub-facing back-charge displays. Showing gross, recovered (back-charge or advance) and net on the sub's payment line, with the note, would prevent disputes. That is an inference.
- Retainage: standard in commercial pay-app tools, rarely relevant to small residential landscape jobs. Not found in the residential portals' docs.
- Early pay: Billd is the third-party option for sub cash flow. CLAUDE.md says subs may get money up front at the company's discretion, which is already covered by advances.

### Gaps
- Whether e-signatures are valid on CA statutory waivers: no source found in this pass. Needs legal check (CA UETA, Civ. Code 1633.x).
- Levelset product specifics (current Procore-owned product UI for subs) were not fetched. Levelset was acquired by Procore (my knowledge; not re-verified here).
- Siteline sub-side pricing and features: not found beyond a blog listing. — [Siteline blog](https://www.siteline.com/blog/the-top-construction-payment-application-software-for-accounting-teams)
- No residential portal doc showing back-charge or retainage display to subs.

## 4. Compliance: COI (GL, WC), license, W-9, expirations, reminders, payment blocking

### Takeaway
Dedicated COI services (myCOI) chase the sub's insurance agent first, starting 30 days before expiry, then the sub, then escalate to "non-compliant". Builder platforms let subs upload certificates (Buildertrend Settings > Certificates) and warn the GC about expirations (Contractor Foreman 60-day widget, Knowify warnings). Procore Pay blocks payment via configurable requirements. Nobody in the residential set documents a hard "expired WC blocks payment" rule as clearly as the app already does.

### Cited Findings
- Buildertrend: subs upload certificates under Settings > Certificates. — [Buildertrend Subcontractor FAQs](https://buildertrend.com/help-article/subcontractor-faqs/)
- myCOI: once the vendor registers, their insurance agent is asked to upload the COI. Outreach to the agent starts 30 days before policy expiry and continues to and past expiry. The vendor is notified if the agent doesn't respond. Non-responders end in "Finalized Non-Compliant". Onboarding invites are followed by reminders at days 7, 14 and 30, then the vendor shows in Action Items on day 31. Endorsement tracking covers additional insured and waiver of subrogation. — [myCOI help center](https://mycoitracking.zendesk.com/hc/en-us/articles/45569866502285); [myCOI](https://mycoitracking.com/home)
- Contractor Foreman: a 60-day certificate expiry widget in the Directory (third-party roundup). — [ClickUp roundup](https://clickup.com/blog/project-management-software-for-subcontractors/)
- Knowify: stores sub docs with expiration dates, reports status, and warns when a sub with missing paperwork is added to a project. — [Knowify sub management](https://knowify.com/?p=29781)
- Ressio: compliance document upload via the vendor's magic link. — [Ressio Vendor Portal](https://go.ressiosoftware.com/features/vendor-portal)
- Procore Pay: payment requirements can block payment until met (see section 3). — [Procore: Configure payment requirements](https://v2.support.procore.com/en-au/product-manuals/procore-pay/tutorials/configure-payment-requirements-as-a-payor)

### Inferences
- "Agent-first" chasing (email the insurance agent directly for a renewed COI) is a cheap, high-value addition: store each sub's agent email and send a request link at 30 days out. The sub does nothing, and the agent uploads to a tokenized page.
- The sub portal's home should show a compliance banner ("Workers' comp expires in 12 days — payments will stop", in Spanish too) with a one-tap upload (camera photo of the certificate). That works with the existing payout_checklist blocking.

### Gaps
- No source found describing W-9 collection inside the residential portals (Procore Pay's payee setup covers bank info; tax forms not confirmed).
- myCOI's handling of workers' comp versus GL specifically was not documented.

## 5. Spanish / multilingual, mobile-first, SMS notifications

### Takeaway
Spanish is uneven. Raken lists Spanish in the App Store. Projul offers per-user Spanish UI at no cost. eSUB added Spanish to its mobile apps in 2023. FieldSub offers real-time EN/ES translation. Buildertrend has a Spanish help article for subs. I found no confirmation that Fieldwire's app UI is in Spanish. Buildertrend explicitly supports Text (SMS) and push alerts per user.

### Cited Findings
- Buildertrend notifications: Settings > Notifications lets users add or remove alerts for Email, Text or Push. A Spanish version of the Subcontractor Overview article exists. — [Buildertrend Subcontractor FAQs](https://buildertrend.com/help-article/subcontractor-faqs/)
- Raken: the App Store lists English and Spanish, and the help center has Spanish translations of key tutorials. — [Raken App Store](https://apps.apple.com/us/app/id747582049)
- Projul: Spanish UI set per user, no extra cost (vendor claim). — [Projul en Español](https://projul.com/features/projul-en-espanol/)
- eSUB: added Spanish to its iOS and Android apps in 2023, aimed at the Hispanic construction workforce. — [PR Newswire, eSUB Spanish](https://prnewswire.com/news-releases/esub-construction-software-launches-spanish-option-301864674.html)
- FieldSub: work in a preferred language with real-time EN/ES translation (Play Store listing). — [FieldSub on Google Play](https://play.google.com/store/apps/details?id=com.fieldsub.app)
- Fieldwire: has a Spanish marketing site, but I found no evidence the app UI is in Spanish. — [Fieldwire ES](https://www.fieldwire.com/es/start-free/)
- Procore Pay payee docs exist in Spanish (es-419 help pages). — [Procore es-419](https://v2.support.procore.com/es-419/process-guides/payee-user-guide/payment-and-waiver-protection)

### Inferences
- The app already has a Spanish toggle on /sign (?lang=es). Extending a per-sub preferred language (stored on the subcontractor contact) to every link, SMS and email is a clear differentiator. Few residential competitors do it well.
- Auto-translating free-text messages (FieldSub-style) between a Spanish-speaking sub and an English-speaking PM would help, but legal text (contracts, waivers) must stay English-controlling with a translated courtesy copy, as /sign already does.

### Gaps
- No usage data on how many subs actually use Spanish modes.
- SMS-based access (as opposed to SMS notification) is not documented by any vendor found.

## 6. Complaints and adoption drivers

### Takeaway
The biggest sub complaints are login sprawl ("Login Tax", one login per GC portal), fees the sub pays (Textura's 0.22% up to $5,000, opaque terms), losing project history when the GC closes the project, and tools built for GCs rather than trades. Adoption drivers cited by vendors: no-login links, getting paid faster or with visibility, free access, and a simple phone flow.

### Cited Findings
- CMiC: a single sub may keep logins across "a dozen or more" GC portals, each with its own templates, submission windows and rejection rules. — [CMiC: The vendor portal problem](https://cmicglobal.com/resources/article/The-Vendor-Portal-Problem-Draining-Construction-Productivity)
- Procore "Login Tax" framing. — [Procore webinar](https://www.procore.com/webinars/the-connected-network-and-your-unified-workspace)
- Subs lose access to project history when the GC closes the project. — [Procore blog: what subs lose](https://www.procore.com/blog/what-subs-lose-when-gc-closes-project)
- eSUB: tools built for GCs leave trades behind. — [eSUB blog: subcontractor tech gap](https://esub.com/blog/the-subcontractor-tech-gap-why-tools-built-for-gcs-keep-trades-behind)
- Textura fees and opacity criticism. — [Oracle fee doc](https://docs.oracle.com/cd/E97085_01/TPMhelp/en/North_America/10316948.htm); [Levelset](https://www.levelset.com/blog/textura-cpm-subcontractor/)
- Houzz: logins cause subs to tune out, and no-login links reduce calls and texts (marketing). JobTread: free portal, no password in most cases. Projul: "simple portal ... so adoption is easy" (marketing). — [Houzz](https://pro.houzz.com/for-pros/feature-subcontractor-dashboard); [JobTread](https://jobtread.com/resources/help/vendor-portal); [Projul](https://projul.com/blog/subcontractor-management-software/)
- GCPay subs praise ease of use, and one reviewer switched off Textura because the GC preferred GCPay (subs follow the GC's choice). — [Capterra GCPay reviews](https://www.capterra.com/p/182990/GCPAY/reviews/)
- A Buildertrend customer story (Scroggs Construction) markets simpler sub-to-builder communication. — [Buildertrend case study](https://buildertrend.com/?p=30974)

### Inferences (for the FiveStarCapital sub portal)
- Must-haves, in order: (1) an SMS or email link that opens straight to the action, with no password; (2) "My jobs" showing address with a maps link, dates, scope at cost, plus sign and approve; (3) payment status with dates and net after back-charges; (4) compliance banner and photo upload of COI or license; (5) punch and warranty items assigned to them with a photo-to-close; (6) Spanish per sub.
- Make the sub's history portable: a PDF of each signed contract or CO and a payment history they can download, which answers the "lose history" complaint.
- Never charge subs, and never require an app download. An optional "Add to Home Screen" PWA is enough for iPhone users.
- Pitfalls to avoid: duplicate identities per email; leaking client price or client contact info (Buildertrend gates customer contact behind a builder setting); unsigned-sub-equals-no-payment confusion, so show the reason why a payment is held; non-statutory waiver wording.

### Gaps
- No quantitative adoption data (percent of subs active) for any residential sub portal. All adoption claims are vendor marketing.
- No Reddit or forum threads found specifically from small residential/landscape subs about Buildertrend or JobTread portals.
- G2/Capterra sub-perspective reviews of the Buildertrend Sub Portal were not reached.
