# Part 2 (commit 36e4bbc3): the builder's stated differences and assumptions

Copied by the lead from the builder's closing message, for the reviewers.

## Differences from the document
1. Ruling B2-1: the profile window's press checks ask the client its own read lives in (`const readClient = useQueryClient();` directly above `filledFrom`; `readFailedNow` and `formCurrentNow` ask `readClient`; the existing `queryClient.invalidateQueries` calls are untouched). App.tsx:10 imports `queryClient`, :2052 provides it.
2. Guards: section 11.8.4 expected no line; two handler lines appear: `PartnerPortfolioProfileDialog.tsx | Button | onClick | expr:308fe11b52cd` (edit 5: Save's onClick was `() => saveMut.mutate()`, now refuses unless the form is current) and `PartnerPortfolioProfileDialog.tsx | RemoveRecordDialog | onConfirm | expr:a40664331eac` (edit 7: refuses when the read has failed, else the same call).
3. Hidden-row test "the company row removed": built as removal the platform's way (companies.deleted_at set). The test-data mark is a column of that row, so a hard delete takes the mark with it and the company falls into the main list (503).
4. "A warning is logged": the logger object is frozen, so the test spies on console.warn and reads the logger's JSON line (level warn, message starting "[partner-portfolio] hidden row <id>: name not read: ").
5. PartnerPortfolio.tsx: the query sits at line 47, the document cites :46; same code.

## Assumptions
- `UNLINK_SEED = { ...ADMIN_WAVE_E_SEED, ...ADMIN_WAVE_G_SEED }` as the fallback of every unlink line (the document names the later fallback, prints no line).
- The notice key constant is named TEST_DATA_NOTICE_KEY (the document writes KEY).
- Spacing classes of the hidden group (mt-8, mt-1, mt-3, gaps) are the builder's; the document gives weight, size and colour only.
- Byte identity is shown by comparing `portfolio` with the reply read before any marked company existed, and the raw reply with that plus the new field.
- The admin server test mounts the full-list route before the partner routes, as server/routes.ts:1880 and :1949 do, and sets the mark through POST /api/admin/test-data/mark; the Portfolio server test sets marks with the store's own writer.
- Fixture ids are made-up ids of live length (co_ + 12 hex) in client tests and run-stamped in server tests; no live id.
- The builder ran seven existing files beyond the brief's six for its base.

## Not run by the builder
The whole suite; the production build; the seed rebuild; the type check after the commit; nothing was looked at in a browser or at 360 pixels (the Team change is proven by class tokens only).
