# Copy proposal: access profiles and the network plan (migration 0310)

Every record below was proposed to the lead and accepted as written (all 53 records), with the two bodies the lead named reading as the lead stated them: the body of `access_profile.set_by` ends "or the admin who changed it." (as proposed), and the body of `access_profile.source_legacy` reads "every company that no partner sent" (changed from "a company that no partner sent"). The founder records are the wording of the constants Groups A and B committed (`shared/partnerIntakeGuidance.ts` at api/w3a dac04305, `shared/partnerIntakeAccessCopy.ts` at api/w3b 45d7c806, the heads the seed was built from), quoted here so the seed and the constants can be compared; the comparison, word for word, is a test (`server/__tests__/api_w3_c_seed_verify.test.ts`). Admin records: the title is the label, the body is the help or the sentence. A dash in the title column means the record has no title (a plain sentence or a state name).

Records: 53. Nothing is seeded for `state.hold_access_profile_unavailable` (lead ruling). The export column value `network_private` is a machine value in a file, not wording, and has no record.

## Founder records (drafts; the wording of Group A's and Group B's committed constants, quoted, not rewritten) (7 records)

| Key | Kind | Title | Body |
|---|---|---|---|
| `partner_intake.network.notice` | notice | Your company is on a network plan | Your company is on a network plan through {partner}. It is not yet visible to investors or the Collective. Your Dashboard, your Company page, the guidance and Messages are open, and your Rounds, Cap Table and Exit Waterfall stay readable. Registering a round, changing the cap table and being seen by investors and the Collective are available with a Capavate membership, bought directly or arranged through {partner}. |
| `partner_intake.lock.rounds` | notice | This opens with a Capavate membership | Your company is on a network plan through {partner}. On this plan you can read your rounds, cap table and exit waterfall, but registering a round, and changing a round, the cap table or the exit waterfall, are locked. They open with a Capavate membership, bought directly or arranged through {partner}. Everything already recorded stays readable. |
| `partner_intake.access.unavailable` | notice | This page could not be opened | Capavate could not read this company's plan just now. Nothing is shown and nothing was changed. Reload the page in a moment. |
| `partner_intake.access.ask_partner` | notice | Ask {partner} to arrange a membership | {partner} can include a Capavate membership for {company}. Contact {partner} the way you usually do; Capavate does not send this request for you and shares nothing new with {partner}. |
| `partner_intake.access.action.subscribe` | notice | Buy a Capavate membership | Opens the membership page, where this company can buy a Capavate membership directly. |
| `partner_intake.access.action.partner` | notice | Ask {partner} | Shows how to ask {partner} to arrange a Capavate membership for this company. |
| `partner_intake.access.locked_label` | notice | Locked on your plan | Changes on this page open with a Capavate membership. Everything already recorded stays readable. |

## Admin: the access profile panel of the Companies tab (35 records)

| Key | Kind | Title | Body |
|---|---|---|---|
| `partner_intake.admin.access_profile.panel` | help | Access profile | What this company may do on Capavate. With full access the founder can register rounds and change the cap table and the exit waterfall, and the company is seen like any other. On the network plan the founder can read everything recorded but cannot register a round or change a round, the cap table or the exit waterfall, and the company is not shown to investors or the Collective. |
| `partner_intake.admin.access_profile.open` | help | Access profile | Shows this company's access profile below the list: what it is now, where it came from and every change made to it. |
| `partner_intake.admin.access_profile.close` | help | Close | Closes the access profile. Nothing is changed. |
| `partner_intake.admin.access_profile.company` | help | Company | The company this access profile belongs to, with the partner's own reference for it. |
| `partner_intake.admin.access_profile.effective` | help | Access now | What the company can do at this moment. It is the profile on record, unless the company holds a membership it bought directly from Capavate, which gives full access for as long as it lasts. |
| `partner_intake.admin.access_profile.base` | help | Profile on record | The profile stored for the company. It is set from the partner's plan when the company is sent, and an admin can change it afterwards. |
| `partner_intake.admin.access_profile.profile_full` | help | Full access | Rounds, the cap table and the exit waterfall can be changed, and the company is seen like any other company. |
| `partner_intake.admin.access_profile.profile_network` | help | Network | Everything recorded can be read, but registering a round and changing a round, the cap table or the exit waterfall are locked, and the company is not shown to investors or the Collective. |
| `partner_intake.admin.access_profile.profile_unknown` | help | - | Not recognised |
| `partner_intake.admin.access_profile.source` | help | Where it came from | How the profile on record was last set. |
| `partner_intake.admin.access_profile.source_partner_plan` | help | The partner's plan | Set when the partner sent the company, from the plan the partner named for it. |
| `partner_intake.admin.access_profile.source_intake_default` | help | Sent without a plan | The partner sent the company without naming a plan, so it was given full access. |
| `partner_intake.admin.access_profile.source_admin` | help | Set by an admin | An admin set the profile by hand. The reason given is shown here and in the history. |
| `partner_intake.admin.access_profile.source_legacy` | help | No profile on record | No profile is stored for this company, so it has full access. This is the case for every company that no partner sent. |
| `partner_intake.admin.access_profile.source_unknown` | help | Not recognised | The server named a source this page does not know. Reload the page; if it still shows, tell the operator. |
| `partner_intake.admin.access_profile.override` | help | Direct membership | This company holds a membership it bought directly from Capavate, so it has full access while that membership lasts, whatever the profile on record says. When the membership ends, the profile on record applies again. |
| `partner_intake.admin.access_profile.version` | help | Version | Counts up by one each time the profile on record is set. A company with no profile on record has no version. |
| `partner_intake.admin.access_profile.reason` | help | Reason | The reason kept with the profile on record when it was last set. |
| `partner_intake.admin.access_profile.set_at` | help | Set on | When the profile on record was last set. |
| `partner_intake.admin.access_profile.set_by` | help | Set by | Who last set the profile on record: the partner's connection when the company was sent, or the admin who changed it. |
| `partner_intake.admin.access_profile.history` | help | History | Every time the profile on record was set, newest first. Entries are never edited or removed. |
| `partner_intake.admin.access_profile.history_empty` | help | - | No change is recorded for this company. |
| `partner_intake.admin.access_profile.history_when` | help | When | When the profile was set. |
| `partner_intake.admin.access_profile.history_change` | help | Change | The profile before and the profile after. |
| `partner_intake.admin.access_profile.history_change_value` | help | - | {from} to {to} |
| `partner_intake.admin.access_profile.history_first_value` | help | - | First set to {to} |
| `partner_intake.admin.access_profile.history_version` | help | Version | The version the profile reached with this change. |
| `partner_intake.admin.access_profile.history_source` | help | How | Whether the partner's plan, a company sent without a plan or an admin set the profile. |
| `partner_intake.admin.access_profile.history_reason` | help | Reason | The reason kept with the change. |
| `partner_intake.admin.access_profile.history_actor` | help | Who | The partner's connection or the admin that made the change. |
| `partner_intake.admin.access_profile.set` | help | Set access profile | Sets the profile on record for this company. Use it when the partner asks Capavate to move a company to full access or back to the network plan, or to correct a mistake. The founder's pages follow the new profile the next time they load. A membership the company bought directly is not affected. |
| `partner_intake.admin.access_profile.set_choice` | help | New profile | Full access opens round registration and changes to rounds, the cap table and the exit waterfall, and the company is seen like any other. Network keeps everything readable, locks those changes and keeps the company out of investor and Collective views. |
| `partner_intake.admin.access_profile.set_choose` | help | - | Choose the new profile before you save. |
| `partner_intake.admin.access_profile.set_now` | help | - | The profile on record is {profile}, version {version}. |
| `partner_intake.admin.access_profile.set_now_none` | help | - | No profile is on record for this company yet. |

## Admin: the Network count, the Network badge and filter, the names of the new Activity actions, and the refusals (11 records)

| Key | Kind | Title | Body |
|---|---|---|---|
| `partner_intake.admin.count.network` | help | Network | Companies on the network plan whose founder has signed in. They are not counted in the companies figure, and they are not shown to investors or the Collective. |
| `partner_intake.admin.company_list.badge_network` | help | Network | This company is on the network plan. Its founder can read everything recorded but cannot register a round or change the cap table, and the company is not shown to investors or the Collective. |
| `partner_intake.admin.company_list.filter_network` | help | - | On the network plan |
| `partner_intake.admin.company_list.network_unavailable` | help | - | Network plan details could not be read, so no Network badge is shown. Reload the page to try again. |
| `partner_intake.admin.state.action_access_profile_set` | help | - | Set access profile |
| `partner_intake.admin.state.action_access_profile_override_started` | help | - | Direct membership began: full access |
| `partner_intake.admin.state.action_access_profile_override_ended` | help | - | Direct membership ended: profile on record applies |
| `partner_intake.admin.refusal.profile_write_refused` | refusal | The access profile was not changed | This company's profile is protected from changes, or it was changed by someone else at the same moment. Reload and check the current profile before trying again. |
| `partner_intake.admin.refusal.profile_not_linked` | refusal | No access profile yet | This record has no company yet, so it has no access profile. The profile is set when the company is created. |
| `partner_intake.admin.refusal.access_profile_network` | refusal | This company is on a network plan | This company is on a network plan through its partner. Rounds, cap table and exit waterfall changes open with a Capavate membership, bought directly or arranged through its partner. |
| `partner_intake.admin.refusal.access_profile_unavailable` | refusal | The access profile could not be read | The company's access profile could not be read. Nothing was changed. Try again shortly. |

## Where each admin record is read

- `access_profile.*`: `client/src/pages/admin/partnerIntegrations/AccessProfilePanel.tsx`, opened from a row of the Companies tab. The reason field of the set dialog is the existing `common.reason` label and the existing `reason_hint` line (AM-API-25); neither is rewritten.
- `count.network`: the dashboard figures under the companies figure (beside Awaiting first sign-in and Expired) and the At a glance card of the Partner integrations section.
- `company_list.badge_network`, `company_list.filter_network`, `company_list.network_unavailable`: the admin company list, beside the Intake badge and in the Intake filter.
- `state.action_access_profile_*`: the Activity tab's name for the three stored actions `access_profile.set`, `access_profile.override_started`, `access_profile.override_ended`.
- `refusal.profile_write_refused`, `refusal.profile_not_linked`: shown by the set dialog and the panel when the server answers those codes (the panel shows `refusal.access_profile_unavailable` on a 503 with that code, and the existing `common.error` line with its Try again button on any other failed read); the words are the server's own sentence (title: its first clause; body: the rest). `refusal.access_profile_network` and `refusal.access_profile_unavailable` mirror the two AM-API-45 sentences for an admin reader; the first uses the server's own stand-in "its partner" because an admin record has no partner slot filled.

## Assumptions behind the wording

- "Full access" and "Network" are the two names an admin reads for the stored values `full` and `network` (addendum 4.7 calls the offer "a network plan"; A-API-04).
- A company sent without a plan is `full` with source `intake_default` (AM-API-42), so that source reads "Sent without a plan".
- A direct membership gives full access while it lasts and the profile on record applies again afterwards (AM-API-44, override source `canonical_paid`).
- Setting the same profile again is accepted by the server and recorded, so the dialog asks only that a profile is chosen.
