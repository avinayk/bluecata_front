# Copy proposal: sponsorship and delivery pages (migration 0308)

Every record below is proposed wording. Nothing is used until the lead accepts it. The founder records are the wording the lead approved, quoted from Group A's constants. Admin records: the title is the label, the body is the help or the sentence. A dash in the title column means the record has no title (a plain sentence or a state name).

Records: 229. This count includes the records for the stored words read out of the final heads of Group A (a7a4e19d) and Group B (368ac364): sponsorship hold reasons, Activity actions, operations, delivery failure codes and admin refusals. The lead accepted every record as proposed here.

## Founder records (drafts, wording approved by the lead) (3 records)

| Key | Kind | Title | Body |
|---|---|---|---|
| `partner_intake.consent.sponsorship` | notice | Membership included by {partner} | I accept the Capavate membership that {partner} is including for this company. It runs for {months} from today and ends on {endDate}. It does not renew automatically. After that date the membership continues only if I choose to continue it, at the regular price in force at that time. |
| `partner_intake.sponsorship.end_date` | notice | Membership included by {partner} | Your Capavate membership is included by {partner} until {endDate}. You can renew it directly with Capavate from that date. |
| `partner_intake.sponsorship.held` | notice | Your included membership is being set up | Your included membership from {partner} is being set up. Capavate is checking one detail before it starts. Nothing is needed from you. |

## Admin: Sponsorship plans tab (Fees page) (62 records)

| Key | Kind | Title | Body |
|---|---|---|---|
| `partner_intake.admin.plans.tab` | help | Sponsorship plans | A plan is what a partner offers a company it sends to Capavate: a membership the partner pays for, a membership at no charge to the partner, or a place in the partner's network with no membership. Choose an integration to see its plans. A partner with no plan can still send companies; they simply carry no sponsorship. |
| `partner_intake.admin.plans.integration` | help | Integration | The partner connection whose plans you want to see. Plans belong to one integration, so a partner's test and live integrations have separate plans. |
| `partner_intake.admin.plans.integration_choose` | help | - | Choose an integration |
| `partner_intake.admin.plans.integration_option` | help | - | {partner}, {mode} |
| `partner_intake.admin.plans.no_integrations` | help | - | No partner integration exists yet, so there are no plans to show. Create the partner and its integration first. |
| `partner_intake.admin.plans.open_integrations` | help | Open Partner integrations | Goes to the page where partners and their integrations are set up. |
| `partner_intake.admin.plans.price_rule` | help | The price rule | A plan can be activated only in one of these three shapes. Capavate checks the shape when you press Activate and refuses a plan that fits none of them, so decide the shape before you write the draft. |
| `partner_intake.admin.plans.rule_paid` | help | Membership the partner pays for | A term of 1 to 36 months, an amount above zero and its currency. When a founder accepts, the amount is recorded as owed by the partner. The founder never sees the amount. |
| `partner_intake.admin.plans.rule_zero` | help | Membership at no charge to the partner | A term of 1 to 36 months, an amount of zero, no currency, and a written reason for charging nothing. Nothing is recorded as owed. |
| `partner_intake.admin.plans.rule_network` | help | Network place with no membership | No term, no amount and no currency. The company joins the partner's network and gets no included membership, so nothing is owed and nothing ends. |
| `partner_intake.admin.plans.consent` | help | Founder consent wording | Before a founder accepts an included membership they must tick a consent sentence. A plan can only be activated while an approved version of that sentence exists; the version in force is stored on the plan when you activate it. |
| `partner_intake.admin.plans.consent_missing` | help | The consent wording is not approved yet | No approved founder wording exists for the membership consent. You can save a draft plan now, but activation will be refused until the wording is approved. In Guidance, look for the founder record whose key ends in consent.sponsorship. |
| `partner_intake.admin.plans.consent_open_guidance` | help | Open Guidance | Goes to the Guidance page, where the consent wording is reviewed and approved. |
| `partner_intake.admin.plans.consent_ready` | help | - | An approved consent wording exists, so plans can be activated. |
| `partner_intake.admin.plans.consent_ready_version` | help | - | Consent wording version {version} is approved, so plans can be activated. |
| `partner_intake.admin.plans.consent_unknown` | help | - | The consent wording could not be checked, so this page cannot say whether activation will be accepted. Reload the page to check again. |
| `partner_intake.admin.plans.list` | help | Plans and versions | Every version of every plan of this integration, newest first. A plan is changed by writing a new version, never by editing one in place, so earlier versions stay here as the history. |
| `partner_intake.admin.plans.empty` | help | - | This integration has no plan yet. Choose New plan to write the first draft. |
| `partner_intake.admin.plans.partial` | help | - | Only {shown} of {total} plan versions were read, so this list is incomplete. Choose a plan code to narrow it. |
| `partner_intake.admin.plans.code_filter` | help | Plan code | Shows the versions of one plan only, which is that plan's history. Choose All plans to see every plan. |
| `partner_intake.admin.plans.code_all` | help | - | All plans |
| `partner_intake.admin.plans.new` | help | New plan | Writes a draft of a plan with a new code. A draft changes nothing for the partner until you activate it. |
| `partner_intake.admin.plans.new_version` | help | New version | Writes a draft that will replace this version. Nothing changes until you activate the draft; activating it retires the version it replaces. Sponsorships already accepted keep the terms they were accepted on. |
| `partner_intake.admin.plans.plan` | help | Plan | The name founders and the partner see, with the code the partner sends to choose this plan. |
| `partner_intake.admin.plans.code` | help | Plan code | The code the partner sends with a company to choose this plan, 1 to 64 characters. It cannot be changed later; a new version keeps the same code. |
| `partner_intake.admin.plans.name` | help | Name | The plan's name as the partner and the founder read it. Do not put an amount in the name. |
| `partner_intake.admin.plans.version` | help | Version | Counts up by one each time the plan is rewritten. Only one version of a plan can be active at a time. |
| `partner_intake.admin.plans.replaces` | help | - | Replaces version {version} |
| `partner_intake.admin.plans.status` | help | Status | Draft: not in use and can still be activated. Active: the partner can choose it. Retired: no longer offered; sponsorships already accepted on it continue. |
| `partner_intake.admin.plans.shape` | help | Kind of plan | Which of the three shapes this plan has. The fields below change with your choice, and only the fields of the chosen shape are saved. |
| `partner_intake.admin.plans.shape_incomplete` | help | - | This draft fits none of the three shapes, so it cannot be activated. Write a new version in one of the shapes. |
| `partner_intake.admin.plans.term` | help | Term in months | How many months of membership the plan includes, counted in calendar months from the day the founder accepts. |
| `partner_intake.admin.plans.term_none` | help | - | No term |
| `partner_intake.admin.plans.months` | help | Term in months | A whole number from 1 to 36. The membership starts when the founder accepts and ends that many calendar months later. It does not renew by itself. |
| `partner_intake.admin.plans.price` | help | Partner price | What the partner owes Capavate for each company that accepts this plan, in the plan's own currency. The founder is never shown this amount. |
| `partner_intake.admin.plans.price_zero` | help | - | No charge to the partner |
| `partner_intake.admin.plans.price_network` | help | - | No membership, so no price |
| `partner_intake.admin.plans.amount` | help | Amount the partner pays | The amount for the whole term, typed as a number in the currency's main unit, for example 1200 or 1200.50. Use digits and a decimal point only. |
| `partner_intake.admin.plans.currency` | help | Currency | The three-letter currency code of the amount, for example USD, CAD or EUR. Amounts in different currencies are never added together anywhere. |
| `partner_intake.admin.plans.invoice_policy` | help | Invoicing | When the partner expects to be invoiced. It is a note for whoever raises the invoice; Capavate does not send the invoice. |
| `partner_intake.admin.plans.invoice_policy_none` | help | - | Not set |
| `partner_intake.admin.plans.zero_reason` | help | Reason for no charge | Why this partner is not charged for the membership. It is kept with the plan so a later reader can tell a deliberate zero from a mistake. |
| `partner_intake.admin.plans.claim_window` | help | Days to accept | How many days a founder has to accept, from 7 to 90. Leave it empty to use the integration's own number of days. |
| `partner_intake.admin.plans.claim_window_default` | help | - | The integration's own |
| `partner_intake.admin.plans.consent_version` | help | Consent version | The version of the founder consent wording stored on the plan when it was activated. A draft has none yet. |
| `partner_intake.admin.plans.effective` | help | In force | When this version came into force and, once it is retired, when it stopped. A draft is not in force. |
| `partner_intake.admin.plans.not_effective` | help | - | Not in force |
| `partner_intake.admin.plans.sponsorships` | help | Sponsorships | How many company sponsorships use this version, by state. The same companies are listed on the integration's Sponsorships tab. |
| `partner_intake.admin.plans.count_pending` | help | Waiting | Sent by the partner; the founder has not accepted yet. |
| `partner_intake.admin.plans.count_active` | help | Active | Accepted by the founder and running. |
| `partner_intake.admin.plans.count_held` | help | Held | Could not start when the founder accepted and is waiting for a decision. |
| `partner_intake.admin.plans.count_ended` | help | Ended | Ran to its end date. |
| `partner_intake.admin.plans.count_revoked` | help | Revoked | Withdrawn before it started. |
| `partner_intake.admin.plans.activate` | help | Activate | Makes this draft the plan the partner can choose. Capavate checks the price rule and the approved consent wording first and refuses if either fails. If the draft replaces an active version, that version is retired at the same moment. |
| `partner_intake.admin.plans.retire` | help | Retire | Stops offering this plan. The partner can no longer choose it for new companies. Sponsorships already accepted continue to their end date, and ones still waiting for the founder are held when the founder accepts. |
| `partner_intake.admin.plans.code_required` | help | - | Enter a plan code of 1 to 64 characters. |
| `partner_intake.admin.plans.name_required` | help | - | Enter the plan's name. |
| `partner_intake.admin.plans.months_invalid` | help | - | Enter the term as a whole number of months from 1 to 36. |
| `partner_intake.admin.plans.currency_invalid` | help | - | Enter the currency as its three-letter code, for example USD. |
| `partner_intake.admin.plans.amount_invalid` | help | - | Enter an amount above zero, as digits with no more decimal places than the currency uses. |
| `partner_intake.admin.plans.zero_reason_required` | help | - | Write the reason this partner is not charged. |
| `partner_intake.admin.plans.claim_window_invalid` | help | - | Enter the days to accept as a whole number from 7 to 90, or leave it empty. |

## Admin: Sponsorships and Receivables tabs (44 records)

| Key | Kind | Title | Body |
|---|---|---|---|
| `partner_intake.admin.sponsorships.tab` | help | Sponsorships | Memberships this partner includes for its companies. |
| `partner_intake.admin.sponsorships.list` | help | Sponsorships | Each membership this partner has included for a company, newest first. A sponsorship starts when the founder accepts it at first sign-in and ends on its end date; it does not renew by itself. |
| `partner_intake.admin.sponsorships.empty` | help | - | This partner has not included a membership for any company. |
| `partner_intake.admin.sponsorships.empty_state` | help | - | No sponsorship is in this state. |
| `partner_intake.admin.sponsorships.state_filter` | help | State | Shows sponsorships in one state only. Choose All states to see every one. |
| `partner_intake.admin.sponsorships.state_all` | help | - | All states |
| `partner_intake.admin.sponsorships.partial` | help | - | Only the newest {shown} of {total} sponsorships are shown, so this list is incomplete. Choose a state to narrow it. |
| `partner_intake.admin.sponsorships.company` | help | Company | The company the membership is for: its name and the partner's own id for it where Capavate keeps them, and its Capavate id. |
| `partner_intake.admin.sponsorships.plan` | help | Plan | The plan and the version of it the sponsorship was created on. Later versions of the plan do not change it. |
| `partner_intake.admin.sponsorships.state` | help | State | Waiting for the founder: not accepted yet. Active: accepted and running. Held: accepted, but it could not start. Ended: ran to its end date. Revoked: withdrawn before it started. |
| `partner_intake.admin.sponsorships.why` | help | Why held | The reason a held sponsorship could not start. The founder's sign-in still succeeded; only the included membership is waiting. |
| `partner_intake.admin.sponsorships.starts` | help | Started | When the founder accepted and the membership began. |
| `partner_intake.admin.sponsorships.ends` | help | Ends | The stored end date of the membership. The founder is shown this same date. |
| `partner_intake.admin.sponsorships.not_started` | help | - | Not started |
| `partner_intake.admin.sponsorships.amount` | help | Partner price | What the partner owes for this sponsorship, in its own currency, fixed when the partner sent the company. |
| `partner_intake.admin.sponsorships.amount_zero` | help | - | No charge |
| `partner_intake.admin.sponsorships.revoked` | help | Revoked | When a sponsorship was withdrawn, and the reason given. |
| `partner_intake.admin.sponsorships.revoke` | help | Revoke | Withdraws a sponsorship that is waiting for the founder or is held. The company keeps its account and gets no included membership; the founder can buy a membership directly. A sponsorship that is active or ended cannot be revoked here. |
| `partner_intake.admin.receivables.tab` | help | Receivables | What this partner owes for the memberships it includes. |
| `partner_intake.admin.receivables.list` | help | Receivables | An amount is recorded as owed by the partner each time a founder accepts a paid plan. This page records what happens to each amount outside Capavate: invoiced, paid or written off. Capavate does not send the invoice or collect the payment. |
| `partner_intake.admin.receivables.no_combined` | help | - | Amounts are grouped by currency. Each currency has its own counts and totals, and amounts in different currencies are never added together. |
| `partner_intake.admin.receivables.empty` | help | - | Nothing is owed. An amount appears here when a founder accepts a plan the partner pays for. |
| `partner_intake.admin.receivables.empty_currency` | help | - | No amount is recorded in this currency. |
| `partner_intake.admin.receivables.csv` | help | Download CSV | Downloads every amount of this integration as one file, sorted by currency and then by date, with the same facts as this page. |
| `partner_intake.admin.receivables.csv_failed` | help | - | The file could not be downloaded. Nothing was changed. Try again. |
| `partner_intake.admin.receivables.currency_group` | help | Amounts in {currency} | Every amount this partner owes in this currency, with the counts and totals for this currency only. |
| `partner_intake.admin.receivables.summary_state` | help | State | Pending: owed and not yet invoiced. Invoiced: an invoice was sent. Paid: the payment arrived. Written off: it will not be collected. |
| `partner_intake.admin.receivables.summary_count` | help | Count | How many amounts are in this state, in this currency. |
| `partner_intake.admin.receivables.summary_total` | help | Total | The sum of the amounts in this state, in this currency only. |
| `partner_intake.admin.receivables.company` | help | Company | The company whose membership the amount is for. |
| `partner_intake.admin.receivables.plan` | help | Plan | The plan the founder accepted. |
| `partner_intake.admin.receivables.amount` | help | Amount | The amount owed, in its own currency. |
| `partner_intake.admin.receivables.state` | help | State | Where this amount stands: pending, invoiced, paid or written off. |
| `partner_intake.admin.receivables.service` | help | Membership period | The first and last day of the membership the amount pays for. |
| `partner_intake.admin.receivables.recorded` | help | Recorded | When the amount was recorded, which is when the founder accepted. |
| `partner_intake.admin.receivables.invoice` | help | Invoice | The invoice reference you recorded, and when. |
| `partner_intake.admin.receivables.payment` | help | Payment | The payment reference you recorded, and when. |
| `partner_intake.admin.receivables.written_off` | help | Written off | Why the amount was written off, and when. |
| `partner_intake.admin.receivables.mark_invoiced` | help | Mark invoiced | Records that an invoice for this amount was sent to the partner. Enter the invoice reference. No invoice is sent by Capavate. |
| `partner_intake.admin.receivables.mark_paid` | help | Mark paid | Records that the partner's payment for this amount arrived. Enter the payment reference. No money is moved by Capavate. |
| `partner_intake.admin.receivables.write_off` | help | Write off | Records that this amount will not be collected. This cannot be undone, so give the reason clearly. |
| `partner_intake.admin.receivables.invoice_reference` | help | Invoice reference | The number or reference of the invoice sent to the partner, as it appears on the invoice. |
| `partner_intake.admin.receivables.paid_reference` | help | Payment reference | The bank or payment reference of the money received, so the payment can be found again. |
| `partner_intake.admin.receivables.reference_required` | help | - | Enter the reference before you save. |

## Admin: Webhooks and Deliveries tabs (41 records)

| Key | Kind | Title | Body |
|---|---|---|---|
| `partner_intake.admin.webhooks.tab` | help | Webhooks | Where Capavate sends this partner its event notices. |
| `partner_intake.admin.webhooks.list` | help | Webhook destinations | The addresses this partner registered to be told when something happens to its companies. A new or changed destination waits for your approval before anything is sent to it. The partner supplies the signing secret itself; it is never shown here. |
| `partner_intake.admin.webhooks.address_rules` | help | - | When you activate a destination, Capavate looks up its host name once and refuses it if any address it finds is not a public one: a private network, the local machine, a link-local or cloud metadata address, an unspecified, multicast, shared carrier or reserved address, or a host name that cannot be found. A destination whose address was changed after it was registered is refused too. The refusal names the kind of address, never the address itself. |
| `partner_intake.admin.webhooks.register_note` | help | - | A partner registers its own destinations and signing secrets through the API. Capavate staff do not enter a partner's secret here. |
| `partner_intake.admin.webhooks.empty` | help | - | This partner has not registered a webhook destination. |
| `partner_intake.admin.webhooks.partial` | help | - | Only {shown} of {total} destinations were read, so this list is incomplete. Reload the page. |
| `partner_intake.admin.webhooks.address` | help | Address | The https address events are sent to, with the destination's id. |
| `partner_intake.admin.webhooks.status` | help | Status | Waiting for approval: nothing is sent yet. Active: events are sent. Disabled: nothing is sent, and events waiting for it are stopped. |
| `partner_intake.admin.webhooks.events` | help | Events | The events this destination asked to receive. Other events are not sent to it. |
| `partner_intake.admin.webhooks.signing` | help | Signing versions | The version of the partner's signing secret in use, and a newer one waiting for approval when the partner has changed its secret or address. |
| `partner_intake.admin.webhooks.active_version` | help | In use | The secret version deliveries are signed with now. |
| `partner_intake.admin.webhooks.pending_version` | help | Waiting | A secret version that takes over when you activate the destination. |
| `partner_intake.admin.webhooks.approved` | help | Approved | When an administrator last activated this destination after its address passed the check. |
| `partner_intake.admin.webhooks.not_approved` | help | - | Not approved yet |
| `partner_intake.admin.webhooks.deliveries` | help | Deliveries | How many deliveries to this destination are in each state. Open the Deliveries tab to see them. |
| `partner_intake.admin.webhooks.count_queued` | help | Waiting | Not sent yet, or waiting to be tried again. |
| `partner_intake.admin.webhooks.count_delivering` | help | Sending | Being sent now. |
| `partner_intake.admin.webhooks.count_delivered` | help | Delivered | Accepted by the partner's server. |
| `partner_intake.admin.webhooks.count_dead_letter` | help | Stopped | Given up on after the last try, or refused outright. |
| `partner_intake.admin.webhooks.activate` | help | Activate | Approves this destination. Capavate checks where the address points first and refuses it if it is not a public address. Once active, events are sent and signed with the waiting secret version. |
| `partner_intake.admin.webhooks.disable` | help | Disable | Stops sending to this destination. Deliveries still waiting for it are stopped and are not sent later. You can activate it again. |
| `partner_intake.admin.deliveries.tab` | help | Deliveries | Each event notice sent to this partner, and what happened to it. |
| `partner_intake.admin.deliveries.list` | help | Deliveries | Each attempt to tell this partner about an event, newest first. A delivery that fails is tried again with a growing wait until the limit of tries, then it stops. The partner may receive the same event more than once and matches repeats by the event id. |
| `partner_intake.admin.deliveries.empty` | help | - | Nothing has been sent to this partner yet. |
| `partner_intake.admin.deliveries.empty_filter` | help | - | No delivery matches this state and destination. |
| `partner_intake.admin.deliveries.state_filter` | help | State | Shows deliveries in one state only. Choose All states to see every one. |
| `partner_intake.admin.deliveries.state_all` | help | - | All states |
| `partner_intake.admin.deliveries.endpoint_filter` | help | Destination | Shows deliveries to one destination only. Choose All destinations to see every one. |
| `partner_intake.admin.deliveries.endpoint_all` | help | - | All destinations |
| `partner_intake.admin.deliveries.partial` | help | - | Only the newest {shown} of {total} deliveries are shown, so this list is incomplete. Choose a state or a destination to narrow it. |
| `partner_intake.admin.deliveries.event` | help | Event | What happened, with the event id the partner uses to recognise a repeat. |
| `partner_intake.admin.deliveries.replay_of` | help | - | Sent again from |
| `partner_intake.admin.deliveries.endpoint` | help | Destination | The address the delivery goes to, with the destination's id. |
| `partner_intake.admin.deliveries.state` | help | State | Waiting: not sent yet, or due to be tried again. Sending: being sent now. Delivered: the partner's server accepted it. Stopped: no further tries will be made. |
| `partner_intake.admin.deliveries.attempts` | help | Tries | How many times this delivery has been sent. |
| `partner_intake.admin.deliveries.next_retry` | help | Next try | When a waiting delivery is sent next. |
| `partner_intake.admin.deliveries.answer` | help | Last answer | The status code the partner's server last answered with. Any answer from 200 to 299 counts as delivered. |
| `partner_intake.admin.deliveries.error` | help | Why it failed | The reason for the last failed try, in plain words. |
| `partner_intake.admin.deliveries.delivered` | help | Delivered | When the partner's server accepted the delivery. |
| `partner_intake.admin.deliveries.not_delivered` | help | - | Not delivered |
| `partner_intake.admin.deliveries.replay` | help | Send again | Sends the same event to the same destination as a new delivery, signed with the secret version now in use. Only a delivered or stopped delivery can be sent again. The partner receives the same event id and should treat it as a repeat. |

## Admin: state names and refusals (79 records)

| Key | Kind | Title | Body |
|---|---|---|---|
| `partner_intake.admin.state.plan_draft` | help | - | Draft |
| `partner_intake.admin.state.plan_active` | help | - | Active |
| `partner_intake.admin.state.plan_retired` | help | - | Retired |
| `partner_intake.admin.state.invoice_monthly_arrears` | help | - | Invoiced monthly, after the month |
| `partner_intake.admin.state.invoice_annual_advance` | help | - | Invoiced once a year, in advance |
| `partner_intake.admin.state.sponsorship_pending_acceptance` | help | - | Waiting for the founder |
| `partner_intake.admin.state.sponsorship_active` | help | - | Active |
| `partner_intake.admin.state.sponsorship_held` | help | - | Held |
| `partner_intake.admin.state.sponsorship_ended` | help | - | Ended |
| `partner_intake.admin.state.sponsorship_revoked` | help | - | Revoked |
| `partner_intake.admin.state.obligation_pending` | help | - | Pending |
| `partner_intake.admin.state.obligation_invoiced` | help | - | Invoiced |
| `partner_intake.admin.state.obligation_paid` | help | - | Paid |
| `partner_intake.admin.state.obligation_written_off` | help | - | Written off |
| `partner_intake.admin.state.webhook_pending` | help | - | Waiting for approval |
| `partner_intake.admin.state.webhook_active` | help | - | Active |
| `partner_intake.admin.state.webhook_disabled` | help | - | Disabled |
| `partner_intake.admin.state.delivery_queued` | help | - | Waiting |
| `partner_intake.admin.state.delivery_delivering` | help | - | Sending |
| `partner_intake.admin.state.delivery_delivered` | help | - | Delivered |
| `partner_intake.admin.state.delivery_dead_letter` | help | - | Stopped |
| `partner_intake.admin.state.event_founder_invitation_accepted` | help | - | Founder accepted the invitation |
| `partner_intake.admin.state.event_founder_invitation_declined` | help | - | Founder declined the invitation |
| `partner_intake.admin.state.event_company_expired` | help | - | Invitation expired |
| `partner_intake.admin.state.event_sponsorship_activated` | help | - | Included membership started |
| `partner_intake.admin.state.event_membership_ending` | help | - | Included membership ends soon |
| `partner_intake.admin.state.event_membership_ended` | help | - | Included membership ended |
| `partner_intake.admin.state.delivery_error_http_5xx` | help | - | The partner's server answered with a server error |
| `partner_intake.admin.state.delivery_error_http_429` | help | - | The partner's server asked Capavate to slow down |
| `partner_intake.admin.state.delivery_error_http_4xx` | help | - | The partner's server refused the delivery |
| `partner_intake.admin.state.delivery_error_timeout` | help | - | The partner's server did not answer in time |
| `partner_intake.admin.state.delivery_error_connect_failed` | help | - | The partner's server could not be reached |
| `partner_intake.admin.state.delivery_error_tls_failed` | help | - | A secure connection to the partner's server could not be made |
| `partner_intake.admin.state.delivery_error_address_refused` | help | - | The address no longer points to a public address |
| `partner_intake.admin.state.delivery_error_config_missing` | help | - | A delivery setting is missing or out of range on this server |
| `partner_intake.admin.state.delivery_error_recheck_failed` | help | - | The partner, the destination or the founder's consent no longer allows this delivery |
| `partner_intake.admin.state.delivery_error_endpoint_disabled` | help | - | The destination was disabled |
| `partner_intake.admin.state.delivery_error_secret_unavailable` | help | - | The signing secret could not be read |
| `partner_intake.admin.refusal.plan_price_rule` | refusal | The plan does not fit the price rule | A plan must be a paid term with an amount and a currency, a term at no charge with a reason and no currency, or a network place with no term and no amount. Write a new version in one of these shapes, then activate it. |
| `partner_intake.admin.refusal.plan_consent_required` | refusal | The consent wording is not approved | No approved founder wording exists for the membership consent, so the plan cannot be activated. Approve the wording in Guidance, then activate the plan. |
| `partner_intake.admin.refusal.plan_not_draft` | refusal | This plan cannot be activated | Only a draft can be activated, and only one version of a plan can be active at a time. Reload the page to see the plan's current status. |
| `partner_intake.admin.refusal.plan_not_active` | refusal | This plan is not active | Only an active plan can be retired. Reload the page to see the plan's current status. |
| `partner_intake.admin.refusal.sponsorship_not_revocable` | refusal | This sponsorship cannot be revoked | Only a sponsorship that is waiting for the founder or is held can be revoked. Reload the page to see its current state. |
| `partner_intake.admin.refusal.obligation_state` | refusal | This amount cannot move to that state | An amount goes from pending to invoiced or written off, and from invoiced to paid or written off. Reload the page to see where it stands now. |
| `partner_intake.admin.refusal.reference_required` | refusal | A reference is needed | Enter the invoice or payment reference, then save again. |
| `partner_intake.admin.refusal.webhook_not_pending` | refusal | This destination cannot be activated | Only a destination that is waiting for approval or is disabled can be activated. Reload the page to see its current status. |
| `partner_intake.admin.refusal.webhook_address_refused` | refusal | The address did not pass the check | The destination was not activated because of where its host name points. The kind of address is named below. Ask the partner to register a public address, then activate it again. |
| `partner_intake.admin.refusal.delivery_not_replayable` | refusal | This delivery cannot be sent again | Only a delivery that was delivered or has stopped can be sent again. Reload the page to see its current state. |
| `partner_intake.admin.state.sponsorship_hold_existing_paid_standing` | help | - | The company already pays for a membership |
| `partner_intake.admin.state.sponsorship_hold_existing_grant` | help | - | The company already has a membership granted by Capavate |
| `partner_intake.admin.state.sponsorship_hold_another_sponsorship` | help | - | The company already has another sponsorship |
| `partner_intake.admin.state.sponsorship_hold_plan_inactive` | help | - | The plan was retired before the founder accepted |
| `partner_intake.admin.state.sponsorship_hold_configuration_unreadable` | help | - | The consent wording or a Capavate setting could not be read |
| `partner_intake.admin.state.sponsorship_revoke_superseded_by_partner` | help | - | The partner replaced it with another plan |
| `partner_intake.admin.state.sponsorship_revoke_unclaimed_expired` | help | - | The founder did not accept in time |
| `partner_intake.admin.state.sponsorship_revoke_founder_declined` | help | - | The founder declined the invitation |
| `partner_intake.admin.state.action_admin_plan_draft` | help | - | Save plan draft |
| `partner_intake.admin.state.action_admin_plan_activate` | help | - | Activate plan |
| `partner_intake.admin.state.action_admin_plan_retire` | help | - | Retire plan |
| `partner_intake.admin.state.action_admin_sponsorship_revoke` | help | - | Revoke sponsorship |
| `partner_intake.admin.state.action_admin_receivable_invoiced` | help | - | Mark amount owed as invoiced |
| `partner_intake.admin.state.action_admin_receivable_paid` | help | - | Mark amount owed as paid |
| `partner_intake.admin.state.action_admin_receivable_written_off` | help | - | Write off amount owed |
| `partner_intake.admin.state.action_sponsorship_change` | help | - | Change sponsorship plan |
| `partner_intake.admin.state.action_sponsorship_cancel` | help | - | Cancel sponsorship |
| `partner_intake.admin.state.action_sponsorship_activate` | help | - | Sponsorship started |
| `partner_intake.admin.state.action_sponsorship_hold` | help | - | Sponsorship held |
| `partner_intake.admin.state.action_sponsorship_end` | help | - | Sponsorship ended |
| `partner_intake.admin.state.action_event_not_queued` | help | - | Event notice not queued |
| `partner_intake.admin.state.action_webhook_register` | help | - | Register webhook destination |
| `partner_intake.admin.state.action_webhook_change` | help | - | Change webhook destination |
| `partner_intake.admin.state.action_webhook_activate` | help | - | Activate webhook destination |
| `partner_intake.admin.state.action_webhook_disable` | help | - | Disable webhook destination |
| `partner_intake.admin.state.action_delivery_replay` | help | - | Send delivery again |
| `partner_intake.admin.state.action_patch_request` | help | - | Change request |
| `partner_intake.admin.state.operation_patch_companies_id_sponsorship` | help | - | Change or cancel a sponsorship |
| `partner_intake.admin.state.operation_post_webhook_endpoints` | help | - | Register a webhook destination |
| `partner_intake.admin.state.operation_patch_webhook_endpoints_id` | help | - | Change a webhook destination |
| `partner_intake.admin.state.delivery_error_http_3xx` | help | - | The partner's server answered with a redirect |
