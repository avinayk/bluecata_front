# The repository store was removed by mistake and restored (30 November 2026)

Written by the lead of release 26.98.0. Every figure below was read from the restored repository or from the disk on 30 November 2026.

## What happened

- At 12:18 UTC the lead removed the folder `/home/user/workspace/rl2781` (645 MB) to free disk space while the walkthrough of wave 1 was running with under 1 GB free.
- Before removing it the lead checked two things: that the folder's last commit could be read from the build tree, and that its four release packages of 26.80.0 were byte for byte in the project files. Both were true.
- What the lead did not check: the build tree `/home/user/workspace/build/capavate` was a linked working tree of the repository inside that folder. Its `.git` was a one-line file pointing to `rl2781/capavate-backend/.git/worktrees/capavate`. The check "the commit can be read from the build tree" passed for that very reason: it was the same store. Removing the folder removed the whole history of the build: every commit, tree, file version, branch and tag since 5 November 2026.
- The working files of the build tree were not touched. No product file, test, document or evidence file of the tree was lost.
- Two authors noticed within two minutes and reported it. The lead stopped the walkthrough and put every agent on hold.

## How it was restored

- Nothing was written to the disk during the recovery; all results were kept in memory until the store was put back.
- The disk was read block by block. Found on it: the seven pack files of the store (three in one piece; four in pieces that were put back together with the checksums of their index files, two of them completely and two all but 72 objects), 9,088 loose objects, the branch's log of 3,144 entries, and two older lists of branches and tags.
- Every object put back was checked against its own name (the SHA-1 of its content), so an object that is present is exactly the object that was there before.
- Objects that were not found on the disk were rebuilt where their content could be worked out, and accepted only when the rebuilt object had exactly the lost object's name:
  - three commits of the lead (dbc3fee6, 266da79c, e7c4c88b), from the branch's log, the neighbouring commits and the known form of the lead's messages;
  - six folder listings (trees 7f19c04d, 67727bf7, 5b806352 for `server/__tests__`; cc2a9728 for `server`; 59fdd586 for `client`; 45189e5c for `mspv/evidence`), from the neighbouring versions and the working tree;
  - four file versions (three of `WX_LEAD_DECISIONS.md`; `client/src/pages/founder/Dashboard.tsx` as wave 1's fifth commit left it);
  - 75 file versions that were found again as files (in the working tree, in scratch folders and inside the release packages).

## The state after the restore

- Branch `pricing-l-int` at 3cd4f76a, the same commit as before. 2,800 commits on the branch, 188 of them since the tag v26.97.0 (5a2f0367). 51,742 objects.
- `git status` reads as it did before the removal: the built files under `dist/` and `server/public/` changed, six declared-difference files of wave 1 not yet committed, and three documents their authors changed after the last commit. Nothing else.
- The tree of the last commit (13,733 files) and the tree of v26.97.0 (12,844 files) are complete. Every commit of wave 1 and of step 0 can be read and compared, with the one exception below.
- 117 branches and tags were put back (`references_restored.txt`): those of the two older lists found on the disk, the tags v26.96.0 and v26.97.0 from their own tag objects, v26.94.0 and v26.95.0 from the commits their release receipts name, and the branch itself. A branch or tag made after the newer of the two lists and not named in a release receipt could not be named again; its commits are in the store if the branch reached them.

## What could not be restored

1. One commit object: 88e25984 (step 0, 30 November 07:44 UTC, "the upgrade test reads what it expects from the item files, and the three new tests are each seen failing once (rulings B0-20 and B0-24)"). Its files are all present (the next commit holds them). The body of its message was found nowhere, and its builder no longer holds it word for word, so the object could not be rebuilt under its own name. A stand-in commit (5b924903) with the same subject, parent, author and time, and a body that says what it is, takes its place through a replace reference. Its tree is the next commit's tree with that commit's two document changes taken back; this was not checked against the original.
2. Eighteen older file versions, none of them part of the last commit or of any release tag (`objects_not_restored.txt`):
   - nine pictures of the first try of the run "before" (commit c684d017), replaced the same morning by the run at af712f93 and later by the whole-page run;
   - six walkthrough pictures of an earlier release, changed on 13 November;
   - two in-between versions of `WX_PREFLIGHT_BUILD.md` and one of `WX_PREFLIGHT_WAVE_5.md` from 30 November (the versions before and after each are present).
   Reading one of these eighteen from history fails; everything else reads. Showing the changes of a commit that replaced one of them also fails for that file (for example af712f93 for the nine pictures); taking the files of such a commit out of the store works, and the picture tool's read of af712f93 was tried and works.
3. With the folder went the old working tree of release 26.80.0 and its working records (`build_log`, `docs`, `gates`, `install`, `reports`). The four packages of 26.80.0 are in the project files, byte for byte. The link `/home/user/workspace/build/spec` pointed into the folder and after the removal pointed nowhere. Correction of 30 November, 15:10 UTC: the first form of this record said that no tool reads the link. That was wrong. The protected-file check (`scripts/sacred_check.sh`), run without a setting, looks for six of its 48 files under that link, and the release gate tool runs it that way; with the link pointing nowhere the check reported six files missing. The same six files are kept in the repository's own `spec` folder with the bytes the check expects. The link now points there (`/home/user/workspace/build/capavate/spec`), and the check reads 48 of 48 again with no setting. Nothing in the repository was changed for this; the wave 1 gates were run before the removal (12:02 UTC) and their 48 of 48 stands. Found by the builder of wave 2, who reported that the check failed in the tree (ruling B0-42).

## What is different from before

- The store now lies inside the build tree (`build/capavate/.git` is a folder), so no other folder holds the history.
- A second set of links to the same store is kept at `/home/user/workspace/build/capavate_git_mirror` (no extra disk space). Removing either folder leaves the other intact. It is refreshed after each wave.
- Automatic housekeeping of the store is switched off (`gc.auto` 0), because it stops on the nineteen objects above.
- The rule the lead works by from now on: no folder outside a tool's own scratch folder is removed to free space. Before any removal the lead reads `git worktree list` and every `.git` pointer under the workspace, and asks when a folder is not plainly scratch.

## Files in this folder

- `objects_not_restored.txt`: the eighteen file versions, each with its path and the commits that hold it.
- `branch_log_recovered.tsv`: the branch's log as read from the disk (earlier commit, later commit, author, time, subject).
- `references_restored.txt`: every branch and tag put back, with its commit.
- `tools/`: the small programs the lead wrote for the recovery (reading the disk, putting the pack files together, rebuilding objects and checking their names). They are kept as a record and are not part of the product or of any gate.
