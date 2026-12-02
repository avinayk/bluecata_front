# Bundle proof with checks a4 to a6, run on the candidate bundle (sha256 a6d7934c...)

This run only proves that the new checks work. It is not the final-tree result. On this bundle, 10 checks fail and all of them are the new ones:
a4 (3 checks: the reply says emailSent true and the sent time is stamped when no mail server is set up), a5 (4 checks: the markup in the invited name arrives as a live link, two links in the HTML part), a6 (3 checks: two overlapping invite-again requests send two messages with two token hashes). Every earlier check (a1 to a3, b1 to b2, boot log checks) passes. The final tree must pass all of them.
a4 is run with SMTP_MODE=console and no SMTP host, because the production boot refuses smtp mode without a host.
