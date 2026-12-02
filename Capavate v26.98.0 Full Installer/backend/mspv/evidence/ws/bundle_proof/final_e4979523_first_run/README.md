# Bundle proof, first run on the final build (dist/index.cjs sha256 e49795234233b0e85118894f84171934847755cd44f59e22ab0af642afb9b32a)

Result: BUNDLE_PROOF_FAIL, 2 failed checks, both in a5 (links in the HTML part: 2 instead of 1; links to the address in the name: 1 instead of 0).

Cause: the checker, not the build. The capture server counted the text `href=&quot;https://evil.example/phish&quot;` that the escaped name leaves in the HTML part as a link. The captured HTML part (letters.jsonl, third line) carries the name as escaped text and exactly one real `<a>` tag, the sign-in link. The "name's tag is not live markup" and "markup is shown as escaped text" checks passed in the same run.

Fix: smtp_capture.mjs now counts only the href of real `<a ...>` tags. A raw injected `<a href=...>` is still counted (tested). The rerun is in ../final_e4979523/.
