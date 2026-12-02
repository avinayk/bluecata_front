# Phase 2 records flows

This is a source-and-DOM baseline for the existing application, not a browser capture. This worker has no browser, and the live service is outside its authorised scope; browser integration review remains a lead handoff requirement.

## Legacy documents

- **Baseline**: The Documents tab retains its existing list, upload controls and document-instance panel.
- **Delta**: An adjacent read-only projection shows minute-book executed-document rows and downloads their original executed files through the existing protected route.
- **Checks**: Do not hide or replace a legacy control; exclude register and resolution rows from this projection; show guidance-backed loading, empty and failure states.

## Filing administration

- **Delta**: The Filings slot reads recorded obligations and pending rules, prepares a source inventory and records an offline filing or waiver with evidence. The separate Operations formation-facts section shows verified facts beside unverified wizard declarations.
- **Checks**: Respect `canWrite`; never calculate a due date in the client; keep the BN ephemeral; refresh after a successful write.

## Minute book and handover

- **Delta**: The Minute Book slot lists source entries, exports the zip container, and records evidence-backed transparency entries.
- **Checks**: Explain that originals remain unconverted; preserve the existing operations controls; show named unavailable handover artifacts rather than silently dropping them.

## Jurisdiction pack selector

- **Delta**: New filing components select stored rule-set ids and display source status; unchanged legacy free-key rows are read-only.
- **Checks**: Preserve the other component selectors, stored values and legacy pack approval behaviour.

## Verification boundary

The final DOM checks pass: the combined G4 panels suite has eight tests, the legacy projection has three, the unchanged shell has twelve, the existing managed panels have twelve and the narrowly revised pack-form suite has seven. Backend checks separately prove the original-file container, export cutoff, exact-vehicle download and refusal contracts; the report and test-results file contain the complete counts.

No full-screen browser, keyboard walkthrough or visual capture was performed in this worker. The lead retains that integration check, including G1's managed-only legacy projection mount and the final administrator navigation entry.
