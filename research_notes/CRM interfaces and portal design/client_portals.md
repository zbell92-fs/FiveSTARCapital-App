# Homeowner / client portals in contractor and home-improvement software (Dec 2026)

Scope: Buildertrend (+ CoConstruct history), JobTread, Houzz Pro, Jobber Client Hub, Procore, Projul, BuildBook, Builder Prime,
Contractor Foreman, ServiceTitan, Knowify, and landscape tools (Aspire, LMN, SingleOps). Most evidence is from vendor help centers
(the most concrete source on screens and settings) and vendor marketing pages. Independent homeowner reviews were thin; most "complaint"
material comes from competing vendors and is flagged as such. Reddit threads could not be reached directly.

## 1. Access: login vs tokenised link vs app; multiple people, expiry, security, re-sending

### Takeaway
The market splits three ways. Jobber, JobTread and Knowify use a link with no password. Buildertrend, LMN and Projul use invited accounts with a password.
ServiceTitan mixes the two: a document link works with no login, and a full account is optional. The link-based tools ask for a password, or ask the client
to re-verify, only for sensitive actions such as saving a bank account, or after a long gap. Few tools handle a second person on the account well.

### Cited Findings
- **Jobber Client Hub:** login has no password. Clients reach it from links in quote, invoice, booking, reminder and login emails, or by text, or from a "Client hub login" button the company puts on its website (Settings > Client hub). — [Jobber: What do your clients see in Client Hub](https://help.getjobber.com/en/articles/what-do-your-clients-see-in-client-hub/)
- **Jobber:** staff send a login email from the client profile (More Actions > Send Login Email). That email cannot be customised and cannot go by text. — [Jobber help](https://help.getjobber.com/en/articles/what-do-your-clients-see-in-client-hub/)
- **Jobber:** if the client has had no link from the company for 14 days, they may have to re-verify with their email or the last 4 digits of their phone. Client Hub links "can't be deactivated or reset, even by Jobber Support". Access is controlled through settings instead. — [Jobber help](https://help.getjobber.com/en/articles/what-do-your-clients-see-in-client-hub/)
- **Jobber, more than one person:** "anyone with a link sees the same information as the client", including people CC'd on an invoice email. To keep tenants or site contacts out, Jobber says to remove Client Hub links from appointment messages. — [Jobber help](https://help.getjobber.com/en/articles/what-do-your-clients-see-in-client-hub/)
- **Jobber "Log in as client" / "Preview as client":** staff can view the hub as the client. They can't pay or submit requests in that view. — [Jobber help](https://help.getjobber.com/en/articles/what-do-your-clients-see-in-client-hub/)
- **Magic-link flow, unconfirmed source:** a Help Scout-hosted page, not clearly Jobber's own domain, describes a magic link that expires in 10 minutes, works once, and allows 1 request per minute per email or IP, with "Log in with a Password" as a fallback. Treat as unverified. — [client-hub.helpscoutdocs.com](https://client-hub.helpscoutdocs.com/article/247-logging-in-with-a-magic-link-passwordless-login)
- **JobTread:** "you can simply click the link in any of your emails and the portal automatically opens". A password is needed only to add the portal as a mobile app or to make payments. Clients with several projects or contractors switch between them in a navigation panel or by clicking the contractor logo. — [JobTread help: Customer portal](https://jobtread.com/resources/help/customer-portal)
- **JobTread:** ACH needs a password, which JobTread presents as added security. The client gets an emailed verification code, then sets a password on their Profile. JobTread warns "don't forward the invoice email, since its link is personal to you". — [JobTread help: Pay an invoice](https://www.jobtread.com/resources/help/customer-portal/pay-an-invoice)
- **JobTread roles:** contractors can assign roles to customers so each one sees the details most relevant to them. — [JobTread customer portals page](https://www.jobtread.com/customer-portals)
- **Buildertrend:** adding a client to a job only stores their contact details. Staff click **Send Invite** on the client card, and the client gets an email to set up a login. Buildertrend tells staff to check permissions first and to use "Edit from Client Portal" to preview. — [Buildertrend: Client Contacts Overview](https://buildertrend.com/help-article/client-contacts-overview/)
- **Buildertrend:** clients use a username and password on the web, or the Buildertrend iOS/Android app. The builder can link several jobs to one login, and the client switches jobs from a dropdown under their name. — [Buildertrend: Client Portal FAQs](https://buildertrend.com/help-article/client-portal-faqs/)
- **Buildertrend card payments:** 3DS verification sends a one-time code by text or email. — [Buildertrend: Client Portal FAQs](https://buildertrend.com/help-article/client-portal-faqs/)
- **LMN (landscape):** the invite email carries a registration link that "will expire in 5 days, due to security purposes". The portal email and password are separate from LMN staff logins. The company invites the main contact, and that person can add "colleagues, family, or friends" from inside the portal and set their permission levels. Staff can turn on a customer's portal and attach a payment method before the customer ever logs in. — [LMN Customer Portal: Admin/Contractor Guide](https://intercom.help/lmn/en/articles/15939697-lmn-customer-portal-admin-contractor-guide)
- **Knowify:** "your client never needs to go through a login page or sign up". Access is by a unique secure link. — [Knowify client portal](https://knowify.com/client-portal/)
- **ServiceTitan "New Customer Portal":** a one-click email invite from the customer record, or self-registration from a shared portal link. Invoice and estimate pages carry an "Access our customer portal here" link, but customers "can still pay the invoice or accept the estimate without signing in". Which invoices a user sees depends on which Bill-To customers their email has billing access to, so access is set per email address. — [ServiceTitan: New Customer Portal end-user experience](https://help.servicetitan.com/docs/the-new-customer-portal-end-user-experience)
- **Projul:** staff click "Add Client Portal Login" on the client, which sends a templated email with the portal link and login instructions. Staff can review the email first if "Send Email Behavior" is set to "View templated email". — [Projul knowledge base](https://knowledge.projul.com/how-do-i-set-up-the-client-portal-and-what-will-my-customer-see)
- **Contractor Foreman:** portal access is turned on per project. Staff can add more client contacts and give each one full access or read-only access. — [Contractor Foreman: Client Portal](https://contractorforeman.com/features/project-management/client-portal/)
- **Houzz Pro:** clients get the dashboard by email or by a unique link, and the pro can stop sharing at any time. — [Houzz Pro client dashboard](https://pro.houzz.com/for-pros/feature-client-dashboards)
- **Procore:** I found no homeowner-facing portal. Free Procore accounts are company accounts, in the US and Canada only. Owner features such as the Owner Hub and portfolio tools are aimed at commercial owners. — [Procore free account](https://support.procore.com/products/free-procore-account); [Procore owners portfolio](https://www.procore.com/whats-new/owners-portfolio-management-is-now-available)

### Inferences
- The best fit for low-tech homeowners on iPhones is a no-password link, with a re-verify step (email or last 4 phone digits) after a period of no contact.
  Jobber and JobTread both work this way, and ServiceTitan lets clients sign or pay with no login. The app's /portal/<token> link, which expires after 2 years, matches that pattern.
  A re-verify step on new devices or after N days of inactivity would close the "forwarded link" risk that Jobber accepts.
- Jobber's links can't be revoked. The app's revoke_portal_links is ahead of Jobber here, so keep it.
- Spouses are best handled LMN-style or Contractor Foreman-style, with a separate link or contact per person and full or read-only access. Jobber treats anyone holding the link as the client.
- Ask for a stronger step only for bank or ACH payment details, as JobTread does.

### Gaps
- Exact link expiry for Jobber, JobTread and Knowify was not published, apart from Jobber's 14-day re-verify and the unverified 10-minute magic link.
- Buildertrend's help does not say whether two spouses on one job can have different permissions, or how invites are re-sent.
- BuildBook's login method could not be confirmed.
- Builder Prime sources conflict on whether it has a portal at all ("Client Console" per directory listings vs "No dedicated customer portal" per [Slabwise 2026 review](https://slabwise.com/reviews/builder-prime-review); [SourceForge listing](https://sourceforge.net/software/product/Builder-Prime/)).

## 2. Content: what portals show and let homeowners do (screen descriptions)

### Takeaway
The common core across these portals is quotes or proposals with approve/e-sign, invoices with online pay, documents and photos, messages, and the schedule.
The construction-grade portals (Buildertrend, Houzz Pro, JobTread) add change orders, selections, daily logs, warranty claims and a financial summary.
The field-service tools (Jobber, ServiceTitan, LMN) add work requests, a card wallet, tips and referrals.

### Cited Findings
**Jobber Client Hub, left sidebar (very concrete)** — [Jobber help](https://help.getjobber.com/en/articles/what-do-your-clients-see-in-client-hub/)
- **Requests:** a simple request form, shown only if it is turned on. It can save a credit card to the Wallet. Requests staff create internally are hidden.
- **Quotes:** listed as "Awaiting Response" or "Approved". The client can approve or request changes. On the Grow plan they can pick optional line items and see line-item images. They can pay a required deposit and download a PDF. Quotes "don't expire in client hub".
- **Appointments:** all past visits and the next 5 upcoming ones. Each card shows the date, time or arrival window, address, and the assigned team members' first names and photos or initials. A setting can show dates only.
- **Invoices:** Awaiting Payment, Paid and Past Due. Clients can pay, tip and choose a method, and the total shows on a green Pay button. "Pay in full" or "Other amount" appears when partial payments are on. PDF receipts are available. On mobile the payment form shows first, with "View invoice" below it.
- **Wallet:** saved cards, with a default card marked by a star.
- **Contact Us:** company phone, website, hours and social links.
- **Refer a Friend:** appears only on plans that include referrals.
- **Hidden:** draft and archived quotes, and draft and bad-debt invoices.
- **Jobber quote signature with deposit:** "If a client pays a quote deposit and a signature is required, they will also be prompted to sign the quote before clicking Pay". — [Jobber help](https://help.getjobber.com/hc/en-us/articles/1500004781762)

**Buildertrend** — [Client Portal FAQs](https://buildertrend.com/help-article/client-portal-faqs/); [Client Contacts Overview](https://buildertrend.com/help-article/client-contacts-overview/)
- Global search covers Schedule, Daily Logs, Change Orders, Selections, Allowances, Warranty, Files/Media, Messaging, Bills/POs and Client Invoices.
- Messaging comes three ways: Direct Chat (chat icon at top right), Comments and Messages.
- **Warranty:** the client submits a claim with a title, description and attachments, if the builder accepts claims and the claim is within the deadline. The client can approve, decline or comment on proposed inspection appointments.
- Clients can upload their own files to "Client Uploaded Files".
- **Financial summary:** "Original Client Price", "Revised Client Price", "Amount Invoiced", "Remaining to Invoice" and "% Invoiced of Client Price". Line detail shows only if the builder shares Related Items.
- **Permission toggles:** the PM's phone number, locked selections, schedule visibility (phases only or all items, plus a time window), whether the client can submit change orders, warranty claims, the job price summary, POs and bills, invoices, and budget columns.

**JobTread** — [Customer portal help](https://jobtread.com/resources/help/customer-portal); [Pay an invoice](https://www.jobtread.com/resources/help/customer-portal/pay-an-invoice); [Customer portals](https://www.jobtread.com/customer-portals)
- Clients see the status and change history of shared documents (estimates, change orders, invoices), and can review and sign proposals and pay invoices.
- A Selections tab appears only when the contractor asks for selections.
- The schedule can show phases or tasks, and tasks assigned to the customer appear in the portal. A financial summary can be shown.
- Every document carries a comment thread where the client can attach files, photos or videos. "All participants are notified."

**Houzz Pro client dashboard** — [How to customize the client dashboard](https://pro.houzz.com/pro-help/r/how-to-customize-the-client-dashboard)
- The header shows the business name, contact details, logo and an optional cover image. An eye icon hides fields such as the address.
- Left-menu sections, each toggled with Customize: Messages, Project Updates, Claims, Contracts, Financials, Budget, Online Payment Records, Selection Boards, Mood Boards, 3D Floor Plans, Tasks & Punchlist, Schedule, Files & Photos and Daily Logs.
- Widgets at the top of the main area: Video (select packages only), Text Block and Weather (from the project zip code). A Preview button shows the client's view.
- Daily logs are used to send updates and site photos and to "remind clients of approvals and payments due". Online card payments sync to QuickBooks Online. — [Houzz Pro feature page](https://pro.houzz.com/for-pros/feature-client-dashboards)

**Knowify** — [Knowify client portal](https://knowify.com/client-portal/)
- Screens: Summary (logo, location, status), Contract (shows "Approved" vs "Pending approval" change-order amounts), Progress by phase, Invoices (contract total, invoiced, paid, PDF), Documents and Logs, plus a support phone number.
- Knowify's page does not say clients can pay or approve COs in the portal.

**ServiceTitan** — [New Customer Portal end-user experience](https://help.servicetitan.com/docs/the-new-customer-portal-end-user-experience)
- Invoices tab with a **Pay Balance** button, and partial amounts if enabled.
- Proposals with **Sign & Accept**. The client "can accept as many estimate options as are included in the proposal". **Pay Deposit** can be done later from the accepted estimate.

**Landscape tools**
- **LMN:** Estimates (status, dates, version number). To approve, the client types their name and signs digitally, the date is stamped, and the contractor is emailed the proposal. Reject requires a reason. "Request Change" adds a note. Invoices can be paid with a card on file, and autopay is available for recurring invoices. Requests can be marked urgent, tied to a jobsite and given photos. Attachments and photos are shown, and jobsite activity follows the contractor's settings. — [LMN admin guide](https://intercom.help/lmn/en/articles/15939697-lmn-customer-portal-admin-contractor-guide)
- **Aspire:** proposals, invoices and "issues" online, company branding, e-signing of proposals and contracts, and clients updating their payment method and paying invoices. — [Aspire customer portal docs](https://youraspire.document360.io/docs/en/customer-portal); [Aspire guide](https://guide.youraspire.com/docs/using-the-customer-portal-20)
- **SingleOps:** clients book new services, view and approve proposals and pay. Actions sync back in real time. Contractors not using SingleOps payments can send PDF links and collect payment elsewhere. — [SingleOps client portal help](https://intercom.help/singleops-49bd59/en/articles/15938462-client-portal)

**Others**
- **Contractor Foreman:** clients approve estimates, change orders, RFIs and submittals in the portal. — [Contractor Foreman](https://contractorforeman.com/features/project-management/client-portal/)
- **Projul:** project timeline (Timeline, Gantt and Month views), a "Messages to Client" channel for messages, updates and photos, and a schedule calendar. — [Projul KB](https://knowledge.projul.com/how-do-i-set-up-the-client-portal-and-what-will-my-customer-see)
- **BuildBook:** marketed as a portal where you "control exactly what clients can see", covering selections, approvals and progress updates. — [Digital Project Manager roundup](https://thedigitalprojectmanager.com/tools/best-buildertrend-alternative/)

**Payments and fees**
- **Jobber:** ACH costs 1% on all plans. Card and ACH are both on by default per quote or invoice. A dollar threshold can switch off card payments above a set amount for deposits and invoices. Only the client can add bank details. — [Jobber: Bank payments (ACH)](https://help.getjobber.com/en/articles/bank-payments-ach/); [Manage Jobber Payments settings](https://help.getjobber.com/en/articles/manage-your-jobber-payments-settings/)
- **Jobber surcharging:** one community user says Jobber "doesn't let you pass the fee on to the client" and worked around it with a 3% "tax" labelled as a card fee. This is anecdotal. — [Jobber community](https://community.getjobber.com/discussions/finances-forum/what--of-your-clients-are-still-on-credit-cards-and-what%E2%80%99s-your-ach-conversion-p/8765/replies/8906)

### Inferences
- For a design-build landscape GC with large tickets, Jobber's "turn off cards above $X" setting is the pattern to copy. ACH for progress payments, card only for small amounts or deposits, keeps fees down. CLAUDE.md says commission is figured before card or financing fees.
- Screens worth copying:
  - Jobber's mobile-first invoice (pay form first, total on the button, Pay in full / Other amount).
  - Buildertrend's five-number financial strip (original price, revised price, invoiced, remaining, % invoiced). Clients see the effect of change orders without seeing cost.
  - Knowify's Approved vs Pending CO amounts.
  - LMN's Approve / Reject-with-reason / Request-change trio for quotes.
  - ServiceTitan's multi-option accept, which fits good/better/best landscape options.
- Warranty requests with photos (Buildertrend, LMN) and a "Request work / Refer a friend" entry (Jobber) suit landscaping's repeat and referral business.

### Gaps
- Few sources give concrete daily-log screen detail for clients beyond "updates and photos".
- Card fee percentages for JobTread, Buildertrend and Houzz Pro were not found.
- Whether Knowify clients can pay or sign in the portal is not stated.

## 3. Notifications (email/SMS triggers, cadence, digests)

### Takeaway
Most notifications are event-driven emails. Buildertrend also lets the client choose their own email, text and push channels. I found no public evidence of homeowner digest emails in these products.

### Cited Findings
- **Buildertrend:** clients turn Email, Text and Push (mobile app) on or off in Settings, opened from the user icon. — [Buildertrend Client Portal FAQs](https://buildertrend.com/help-article/client-portal-faqs/)
- **JobTread:** clients have a "Customize Notifications" page. When the customer comments and the contractor replies, all participants are notified. — [JobTread help](https://jobtread.com/resources/help/customer-portal)
- **Jobber:** links go out in quote, invoice, booking-confirmation and reminder emails and texts. Including hub links in appointment messages is a setting. — [Jobber help](https://help.getjobber.com/en/articles/what-do-your-clients-see-in-client-hub/)
- **LMN:** the contractor gets an email when an estimate is approved. Work requests land in the To-Dos tab. — [LMN admin guide](https://intercom.help/lmn/en/articles/15939697-lmn-customer-portal-admin-contractor-guide)
- **Projul:** clients with the mobile app get a push when a message is posted to "Messages to Client". — [Projul KB](https://knowledge.projul.com/how-do-i-set-up-the-client-portal-and-what-will-my-customer-see)
- **Houzz Pro:** daily logs double as reminders of approvals and payments due. — [Houzz Pro](https://pro.houzz.com/for-pros/feature-client-dashboards)

### Inferences
- Because the portal link lives in every email, each notification is also the way into the portal. A weekly "here's what happened" email, sent only when something changed, would be new to this market and cheap to build once Resend is connected.

### Gaps
- No vendor documented the cadence of payment reminders sent to homeowners, or any digest emails.

## 4. What contractors hide from clients and how it's controlled

### Takeaway
Hiding is done three ways: section-level toggles with a company default and per-job overrides, per-item "share" flags, and data that simply never reaches the portal (cost and budget).
Nearly every tool offers "preview as client".

### Cited Findings
- **Buildertrend:** Default Job Permissions are set in Company Settings, can be applied to existing jobs, and can be overridden per job. Settings include schedule visibility as phases only, a time window, and whether budget columns and related items show. — [Buildertrend Client Contacts](https://buildertrend.com/help-article/client-contacts-overview/)
- **Houzz Pro:** turning off a section hides it even if items in it were shared. The eye icon hides header fields. — [Houzz Pro help](https://pro.houzz.com/pro-help/r/how-to-customize-the-client-dashboard)
- **Knowify:** sections are toggled, individual documents and phases are hidden, and logs are chosen one by one. Budget and expense tracking "can't be shared". — [Knowify](https://knowify.com/client-portal/)
- **LMN:** portal settings hide scheduled vs actual dates, GPS, crew, weather and equipment notes, punch-in time, services completed, and timesheet photos and comments. — [LMN admin guide](https://intercom.help/lmn/en/articles/15939697-lmn-customer-portal-admin-contractor-guide)
- **Jobber:** appointments can show dates only, without times. Appointment cards show first names and photos of the assigned team. Drafts are hidden. — [Jobber help](https://help.getjobber.com/en/articles/what-do-your-clients-see-in-client-hub/)
- **Projul:** the client-facing "Messages to Client" channel is separate from the internal "Client" notes channel. — [Projul KB](https://knowledge.projul.com/how-do-i-set-up-the-client-portal-and-what-will-my-customer-see)

### Inferences
- Jobber shows crew names and photos on appointment cards. The companies here subcontract all field work and keep subs out of client view, so Jobber's appointment card must not be copied as-is.
  The portal already shows the schedule without sub names. Show "Crew: [company] install team" or the PM's name instead.
- The internal/client message split (Projul) and phase-only scheduling (Buildertrend) are the two hiding patterns that matter most here.

### Gaps
- No documented setting in any of these tools specifically hides subcontractor names from homeowners.

## 5. Branding, Spanish, mobile

### Takeaway
Logo and contact branding is standard, but full colour theming is rare. Spanish homeowner portals were not documented by any vendor I checked. Mobile means either a native app with a login (Buildertrend, JobTread, Projul) or a responsive link page (Jobber, Knowify).

### Cited Findings
- **Buildertrend:** custom branding and logo, so the portal "will look like your own and not a third-party platform". A 2025 IBS flyer lists a "modernized portal experience". — [Buildertrend client portal page](https://buildertrend.com/communication/construction-client-portal/); [IBS 2025 flyer](https://www.buildersshow.com/assets/docs/ibs/logos/ExhibitorProductLit_100369_EV41752025IBSSalesFlipbook_digital.pdf)
- **Houzz Pro:** logo, business info, and a cover image on some packages. — [Houzz Pro help](https://pro.houzz.com/pro-help/r/how-to-customize-the-client-dashboard)
- **JobTread:** a client using several contractors switches between them by contractor logo. — [JobTread help](https://jobtread.com/resources/help/customer-portal)
- **Aspire:** company branding on the portal. — [Aspire docs](https://youraspire.document360.io/docs/en/customer-portal)
- **Jobber:** on mobile the invoice payment form shows first. — [Jobber help](https://help.getjobber.com/en/articles/what-do-your-clients-see-in-client-hub/)
- **Spanish:** no Buildertrend source mentions a Spanish client portal (search found none).

### Inferences
- Per-company theming (FiveSTAR "garden" vs Capital "ledger") plus a Spanish toggle, as already built on /sign, would go beyond what these vendors document.

### Gaps
- Spanish support could not be confirmed for any vendor's homeowner portal. The Jobber help center has /es/ URLs, which suggests a Spanish UI for staff, but I did not confirm a client-side Spanish view.

## 6. Pain points and what drives (or kills) client adoption

### Takeaway
Independent homeowner feedback is scarce. Contractor reviews praise one place for everything. The complaints are about the portal growing convoluted, multi-step selections that confuse clients, and the friction of passwords and apps.
The CoConstruct to Buildertrend migration is a live example of portal churn confusing homeowners.

### Cited Findings
- Capterra reviewers of Buildertrend say "clients have had no problem picking it up quickly" and that it organises the portal "to mirror a construction project from lead to completion". Other reviewers call selections "a multiple step process" that is "non-intuitive" and say the portal gets "more convoluted" as features are added. These quotes were reported via search summaries, not read in full. — [Capterra Buildertrend reviews](https://www.capterra.com/p/70092/Buildertrend/reviews/)
- **Secondhand Reddit tally:** in two r/Contractor-type threads, JobTread was named about 7 times and Buildertrend about 5, with Buildertrend called "the cautionary tale". The source is a vendor-adjacent blog. — [Pavado blog](https://www.pavadotech.com/blog/client-portal-software-for-contractors)
- **CoConstruct history:** Buildertrend acquired CoConstruct, announced Feb 24, 2021 with Bain Capital backing. At the time it said "no plans to shut down either product". — [CoConstruct announcement](https://www.coconstruct.com/updates/coconstruct-has-joined-the-buildertrend-family); [Buildertrend press release](https://buildertrend.com/press-releases/coconstruct-acquisition)
- **CoConstruct phase-out:** new CoConstruct projects end around March 31 / April 1, 2027, and migrations must start by June 30, 2027. These dates come from competitors, and sources differ by a day. — [Projul migration guide](https://projul.com/blog/coconstruct-shutdown-migration-guide/); [JobTread press release](https://www.jobtread.com/news/jobtread-opens-a-migration-path-for-builders-facing-the-coconstruct-phase-out); [coconstruct.com/migration](https://coconstruct.com/migration)
- Projul, a competitor, says contractors reported "client portal changes that confused homeowners" after the merger. — [Projul](https://projul.com/blog/best-coconstruct-alternatives/)
- JobTread designed around adoption friction: no password needed unless the client wants the app or ACH. — [JobTread help](https://jobtread.com/resources/help/customer-portal)
- Jobber says its portal lets customers request work, approve quotes, see scheduled jobs, pay, and refer friends. These are action-driven reasons for a client to open it. — [Jobber Client Hub page](https://getjobber.com/features/client-hub/)

### Inferences
- Clients adopt a portal when every email carries a one-tap link that lands on an action: sign, pay, or choose an option. They ignore portals that need an account and offer only passive status.
  Keep the portal small, with a "what's next / your turn" block at the top that mirrors the app's nextStep().
- Selections and options should be a single tap, which avoids the multi-step complaint about Buildertrend.

### Gaps
- No independent homeowner surveys or Reddit threads were retrieved directly. No adoption-rate statistics, such as the share of clients who log in, were found from any vendor.
