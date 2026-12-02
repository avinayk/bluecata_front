# Part 6 (commits a3b3e7cd, 6e2c5577, 29959534): the builder's stated differences, assumptions and guard lines

Copied by the lead from the builder's closing message, for the reviewers.

## Guard lines naming the builder's files
Floor comparison: 23 lines name the builder's files; none names PartnerClientDetail.tsx, MfcrmCapabilityPanel.tsx, PartnerLifecyclePanel.tsx or queryClient.ts.
- FILE-COUNT-FELL client/src/pages/founder/Dashboard.tsx copy: 71 -> 70 [15.10]
- FILE-COUNT-FELL client/src/pages/partner/PartnerManagedFounders.tsx copy: 70 -> 52 [15.9.1, 15.16]
- GONE copy Dashboard.tsx | text | "Your Consortium Partner has asked to change how it works with your company. Nothing changes until you confirm; the partner cannot confirm its own request." [15.10]
- GONE copy PartnerManagedFounders.tsx, each with its row of the table in 15.9.1: the empty-list description and title [row 6]; placeholder "co_..." [row 3]; "Only registered companies are suggested..." [row 3a]; "Authority artifact reference" and with asterisk [row 4]; two placeholders [row 4a]; "Mode A starts a 90-day trial..." [row 4c]; the three mode help sentences [row 2]; the two mode labels [row 2a]; "Change how this engagement is held" [row 5]; the two long mode-change help texts [row 5a]; "Hand-overs awaiting confirmation" [row 5d].
- GONE events PartnerManagedFounders.tsx | Input | onChange | expr:8aee40f158d0 and expr:d64f8ccc98fc (the chapter and matter typed boxes, replaced by lists: 15.11).
Full guard removed list: 735 against 732; two new lines name the page (the empty-list description and title, row 6); the third is part 2's Save onClick line.

## Where the build differs from the document
- Three commits, not one (lead's instruction: interface first).
- ss96_admin_unlink_strict: three declared updates, not one (B6-2).
- One MF_ERROR_COPY entry kept for the vehicle panel (B6-4); CAPABILITY_UNCLASSIFIED deleted (thrown only at store :561 and :570, never on the vehicle path :586-595).
- createEngagement fixture line 63 (B6-5). The same file needed more than the document lists: the firm's type as a setting, answers for the chapter and matter lists, the request case split in two (angel network, law firm), /administrator/i changed to /Capavate support/, and the bundled lines imported for two comparisons.
- nb_b residual: toHaveLength(2), the case's name, two list entries removed. ux96: the bundled lines imported, the new introduction, who-pays as the next element, a merged seed for version 2.
- A 500 never shows the server's message; queryClient.ts exports one function (B6-7); called with 500 at PartnerManagedFounders.tsx:220 and :887, MfcrmCapabilityPanel.tsx:150.
- s1_company_identity is one more declared update (B6-8).
- The text test: the list page requests its own six lines and the create form's lines; the case asserts that no line of the engagement's page is requested, not "exactly six".
- A reopen that changed nothing shows the title "Not done" with the body of refusal_reopen_already_active; the test list says "Already active", which is that row's title; the cases assert the body.
- Old scanning test w135: the page adds 14 comparison literals (whole surface 86 = 72 + 14); log at mspv/evidence/ww/build/brief_6/w135_residue.log; a helper expectNoCodeShown proves none is shown (B6-6).

## Assumptions
- ManagedFounderDetail and the page's readers pass role.ready && !!role.identity; mfRefusalLine is a switch of literal reader calls so the scan of consumed rows sees every key; the "not active" sentence sits inside the block for a role that can write, so a read-only role sees only the read-only note.
- Test ids the document does not name (thirteen; the two administrator row ids that follow them in this list are specified by section 15.3.1): mf-actions-mode-help, mf-actions-change-help, mf-actions-artifact-help, mf-create-company-help, mf-create-mode-help, mf-create-trial-note, mf-create-artifact-help, mf-create-chapter-empty, mf-create-chapter-unavailable, mf-create-matter-empty, mf-create-matter-unavailable, client-engagement-link, founder-handover-about, admin-mfcrm-engagement-end-<id>, admin-mfcrm-engagement-reopen-<id>.
- Founder's card: a failed Confirm keeps its old toast title "Could not confirm the hand-over"; a failed Decline uses the row's title; the card refreshes through the application's own query client; a 401 also sets off the existing sign-in redirect.
- The withdraw window's "which" repeats the row's words. The lifecycle panel's warning shows companyName ?? companyId of the row; the test of a second withdrawal for one company assumes the row is offered with Revoke again, as after a new sourcing record.
- The administrator's panel test replaces the menu component with plain buttons to choose an engagement.
- Status values: every application writer of mf_engagement.status writes one of the four upper-case values; the column has no CHECK, so this does not hold for a row changed by hand.

## Not run by the builder
The whole suite; the production build; a seed rebuild; the restyle guard; anything on the network.
