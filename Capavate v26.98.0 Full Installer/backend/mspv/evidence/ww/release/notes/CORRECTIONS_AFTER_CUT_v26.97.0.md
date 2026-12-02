# Corrections after the package was cut: Capavate 26.97.0

29 November 2026

The package was read once more after it was cut, by the writer of the technical documents and by one independent reviewer. Every figure, hash and instruction was found right and no placeholder was left. One phrase is wider than the facts. The package is not cut again for it, because nothing in the install depends on it. This note travels beside the package and corrects the phrase.

## The one correction

Document: `FULL_PACKAGE_README.md`, line 38.

As shipped: "Like every picture, all are left out of the installer and of the verification evidence archive and travel in the review screenshots archive of this release, beside the package".

Correct: "Like every picture kept as evidence under `mspv/evidence/`, all are left out of the installer and of the verification evidence archive and travel in the review screenshots archive of this release, beside the package".

Why: the rule covers the review pictures, the screenshots kept as evidence. The same readme states the rule exactly at line 73, and so does the receipt at line 52. It does not cover every picture file. Thirteen design mockups made for an earlier release (proposals for the admin and partner pages) are inside the installer and inside the verification evidence archive, in the same places as in 26.96.0, and the installer carries the product's own images, such as logos.

Effect on the install: none. No size, hash, count or step changes.

## One thing to know, nothing to correct

The installer holds its own receipt, `INSTALL_RECEIPT.json`. For four documents (Engineering and Verification, the release receipt, the readme and the clearance) the hash recorded there is the hash of the document at the moment the installer was sealed, before the package figures were known. The final copies of those four are the ones listed in `SHA256SUMS.txt` inside the outer package. The readme says this at line 81. The same was true of 26.96.0.

## Who checked what, after the cut

| Check | Result |
|---|---|
| The ten documents in the outer package and the clearance beside it, against the committed documents | Equal, byte for byte |
| Installer and outer package hashes, against the three hashes files and the documents | Equal |
| Release commit and tag in every document | 5a2f0367c470230fba8f23fbf83cf186e8a91f8b, tag v26.97.0 |
| Package delta: 306 added, 73 modified, 4 removed, 11,799 unchanged | Equal to `PACKAGE_DELTA.json` |
| Picture archives: 409, 127 and 114 pictures, together 650, none twice | Equal to the archives' own lists |
| Migration 0325 hash inside the installer | 7876962c3c0e42f40c7b820e3a6536ba28783d5007007b28838f2ec49adfcae9 |
| Extracted-install rehearsal | Ends `INSTALL_REHEARSAL_OK` |
| Placeholders left | None |
