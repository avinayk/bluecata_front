# Bundle proof on the final build

Build: dist/index.cjs, sha256 e49795234233b0e85118894f84171934847755cd44f59e22ab0af642afb9b32a (8,434,791 bytes), built at HEAD 5279b463 (product end ec2038e0).
Result: BUNDLE_PROOF_OK, 0 failed checks, 67 OK lines, including a4 (no SMTP host), a5 (markup in the invited name) and a6 (overlapping invite-again requests).
Lazy loads in the bundle text: the invitation email 0, the initiative store's two 0.
The first run on this build failed two a5 checks because of a defect in the capture server's link counter; see ../final_e4979523_first_run/README.md.

## Rebuild after the closing client fix (product end a5f5a527, HEAD 894a8ef3)

dist/index.cjs sha256 after the rebuild is e49795234233b0e85118894f84171934847755cd44f59e22ab0af642afb9b32a, the same as the build tested above (8,434,791 bytes). The server bundle did not change, so the bundle proof, the smoke boot and the upgrade rehearsal of this folder's build stand for the final build; they were not run again.
Client asset names: build at HEAD 5279b463 (product end ec2038e0): index-D1QksYAS.js and index-CP4wliLZ.css. Build at HEAD 894a8ef3 (product end a5f5a527): index-Brmyhxvh.js and index-CP4wliLZ.css. Only the entry script changed; the stylesheet name is the same. dist/public/index.html equals server/public/index.html in both.

## Rebuild at product end 7f173e31 (24 November 2026)

Rebuilt at HEAD 1c06781c, product end 7f173e31 (group B commit 388ebb61: Settings.tsx and CompanyManagement.tsx, their test file and one restyle inventory line; no server file). dist/index.cjs sha256 after the rebuild is e49795234233b0e85118894f84171934847755cd44f59e22ab0af642afb9b32a, the same as every earlier build in this folder (8,434,791 bytes). The server bundle did not change, so the bundle proof, the smoke boot and the upgrade rehearsal of this folder's build stand; they were not run again.

Client asset names of the builds, in order:
- ec2038e0: index-D1QksYAS.js and index-CP4wliLZ.css
- a5f5a527: index-Brmyhxvh.js and index-CP4wliLZ.css
- 7f173e31: index-mgm3I_r5.js and index-CP4wliLZ.css

dist/public/index.html equals server/public/index.html in the 7f173e31 build.

## Rebuild at product end 353c21f8 (24 November 2026)

Rebuilt at HEAD 700165d3, product end 353c21f8 (group B commits 7cbbf0fb and 1b261edc, merge 83e9b41f, pin 353c21f8; client files only: MaPrivacyConsent.tsx, its tests, one moved test and the restyle inventory; no server file). MaPrivacyConsent.tsx sha256 is 4cf7edaf88bf7f02aca88a3f767eda1a491f1dfb40f4f07200711acf4adf40f7. dist/index.cjs sha256 after the rebuild is e49795234233b0e85118894f84171934847755cd44f59e22ab0af642afb9b32a, the same as every earlier build in this folder (8,434,791 bytes). The server bundle did not change, so the bundle proof, the smoke boot and the upgrade rehearsal of this folder's build stand; they were not run again.

Client asset names of the final build: index-rc04TDG2.js and index-CP4wliLZ.css. dist/public/index.html equals server/public/index.html. Full list of builds, in order:
- ec2038e0: index-D1QksYAS.js and index-CP4wliLZ.css
- a5f5a527: index-Brmyhxvh.js and index-CP4wliLZ.css
- 7f173e31: index-mgm3I_r5.js and index-CP4wliLZ.css
- 353c21f8: index-rc04TDG2.js and index-CP4wliLZ.css
