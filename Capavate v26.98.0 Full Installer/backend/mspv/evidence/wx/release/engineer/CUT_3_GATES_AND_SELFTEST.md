# Cut step 3: the gate script and the comparison tool's self-test on the release build commit

Commit the gate script ran on: 9fe6b839 (the production build commit; the head line of the console says `head 9fe6b839ae6278ab9005676f160f525eebe2ab1f base 5a2f0367`). No product file differs between f2fa01ce and this commit (cut step 1; the build commit changed only dist/ and server/public/).

## Gate script

Command, run directly and not in the heavy-work slot, in the foreground, with a new output folder outside the checkout:

`bash mspv/tools/wx/run_release_gates.sh . /tmp/rl_cut/gates --wave wave_6`

Last line of the console: `WX_RELEASE_GATES_OK`; exit code 0 (the file ends with `exit=0`). Console: `release_gates_console.txt`; the script's own summary: `release_gates_SUMMARY.txt`.

Results as printed: type check 699 errors against a base of 699, 4 added and 4 removed, none added in a changed file; gate 02 equals the declared difference (71 lines); gate 03 (344 lines); gate 04 (24 lines); gate 11 (42 lines); gate 12 (8 lines); gate 10 (69 lines).

The label. The first run used the label `release` and ended with `WX_RELEASE_GATES_FAIL`, exit 1, only because the files of declared differences for that label do not exist (gate02, gate03, gate04, gate10, gate11 and gate12 `.release.txt`); no gate found an undeclared difference. Its console is kept as `release_gates_first_try_label_release_console.txt`. I did not write a copy of the wave 6 declarations under a new label. The second run uses the label `wave_6`, whose declared differences are the ones of the last wave; the product folders are identical between the commit of those declarations (696c3104) and this commit, so the label names nothing that differs. That choice is mine and is open to the lead's ruling.

What is proven: the gate set of section 7.2 passes on the release commit with the declared differences of wave 6. What is not proven: that a file of declared differences with the label `release` would hold the same lines; it was not made.

## Comparison tool self-test

Command: `python3 mspv/tools/wx/wx_guidance_compare_selftest.py .` Last line: `WX_GUIDANCE_SELFTEST_OK 60 of 60 cases`; exit code 0. Console: `guidance_compare_selftest_console.txt`.

## Ruling of the lead on the label (message of 1 December 2026)

The gate run under the label wave_6 is the release's gate run: the declared differences of the release are those of its last wave, and the product folders are identical since then. No release-label copies are made.
