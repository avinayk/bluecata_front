# Owner-approved ON delivery

The owner explicitly requested the full installer with Wish List ON.
This supersedes the prior default-OFF delivery plan, not the security or
privacy controls. Both 0240 migration copies now initialize the singleton
with submissions_enabled=1. ON CONFLICT DO NOTHING preserves any existing
saved Admin setting on reinstall. An Admin can still disable and re-enable
with a reason, audit event and version check.

The database is the authority; no browser flag, mock setting, permission
change or held platform-config writer is involved. Production is not deployed
or activated by this task. The change takes effect when Avinay installs onto
a database receiving the Wish List schema for the first time.

The default-ON tests retain explicit OFF/refusal coverage and prove that a
later OFF choice survives repeated bootstrap. Earlier OFF-state test and
browser evidence remains historical evidence of the retained disable control.
The delivered archive and checksums are regenerated; old OFF archives are
not the deliverable.
