#!/usr/bin/env python3
"""
Capavate release bundle verifier, v26.98.0 (release 26.98.0; carries the Managed SPV/Fund programme, Waves 0 to 6, the Partner Integration API hub, Waves 1 to 3, the Collective registration release, Pricing Wave L, intake partner billing, presentation fees, Wave C, Wave D, the v26.95.0 security release and Wave E 0323, Wave F 0324 and Wave G 0325; adds Wave H 0326, the highest is 0326).

Usage:  python3 verify-bundle.py capavate_v26.98.0_FULL_INSTALL.zip <expected-sha256>

Checks, in order (all must pass; the script exits non-zero on the first group that fails):
  1. the archive's SHA-256 equals the expected value (from the outer SHA256SUMS.txt);
  2. every entry is a regular file (no directories-as-entries, no symlinks, no absolute or ../ paths),
     and no forbidden path is present (node_modules, .env*, *.db, .git, __pycache__/, *.pyc), and no entry carries a
     key-encryption key value (v26.88.0, addendum section 13 step 1: PARTNER_API_KEK_V<n> followed by a value of 20 or more key characters in any of the shell, JSON or YAML forms);
  3. BUNDLE_SHA256SUMS.txt lists every other entry exactly once with the right hash;
  4. backend/FILE_SHA256SUMS.txt lists every backend file (except itself and INSTALL_RECEIPT.json) with the
     right hash; backend/INSTALL_RECEIPT.json.manifestSha256 matches the manifest; version fields agree
     (receipt, package.json, package-lock.json root + packages[""]);
  5. every receipt.runtimeClosure path is manifested; dist/index.cjs and server/public/index.html hashes equal
     receipt.buildReceipt.outputs; every asset referenced by index.html exists;
  6. every migration present in both migrations/ and server/db/migrations/ is byte-identical;
     the v26.69.0 to v26.80.0 migrations (0242 to 0256) are present in both and byte-identical, and the Managed SPV/Fund programme migrations 0257 to 0304 (v26.81.0 to v26.86.0) and the Partner Integration API hub migrations 0305 to 0310 (v26.88.0) the Pricing schedules Wave L migrations 0311 to 0313 (v26.90.0), the intake partner billing migrations 0314 to 0317 (v26.91.0), the presentation fee migrations 0318 to 0319 (v26.92.0), the Wave C migrations 0320 to 0321 (v26.93.0) the Wave D migration 0322 (v26.94.0), the Wave E and Wave F migrations 0323 and 0324 (v26.96.0), the Wave G migration 0325 (v26.97.0), and the Wave H migration 0326 (v26.98.0) are present in both, exactly one file per number, byte-identical, none numbered above 0326, and the highest is 0326;
  7. frontend/** equals backend/dist/public/** equals backend/server/public/** byte-for-byte;
  8. the three page-shell files (frontend/index.html, backend/dist/public/index.html, backend/server/public/index.html) carry
     the release stamp: the release commit's time (receipt.buildReceipt.builtAt) in UTC, rounded down to an even second, and
     that stamp is not the fixed date the other entries carry (so an installed shell file has a new time after every install).
Prints a one-line summary per group and `BUNDLE_OK` at the end.
"""
import datetime, hashlib, json, re, sys, zipfile

FORBIDDEN = re.compile(r"(^|/)(node_modules|\.env(\..*)?|data\.db(-wal|-shm|-journal)?|\.git|__pycache__)(/|$)|\.db$|\.sqlite3?$|\.pyc$")
# v26.88.0: a key-encryption key value next to its variable name, in any shipped file (a 32-byte key is 44 base64 characters;
# placeholders, prose and empty assignments do not match). Mirrors build_package.py KEK_VALUE.
KEK_VALUE = re.compile(rb"PARTNER_API_KEK_V[0-9]+[\"']?\s*[=:]\s*[|>]?\s*[\"']?[A-Za-z0-9+/_-]{20,}={0,2}")

def sha(b: bytes) -> str: return hashlib.sha256(b).hexdigest()

FIXED_DT = (2026, 11, 8, 0, 0, 0)
SHELL_ENTRIES = ("frontend/index.html", "backend/dist/public/index.html", "backend/server/public/index.html")

_ISO_UTC = re.compile(r"^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$")

def parse_commit_time(text):
    """The release commit time (git %cI, or the same with Z), as an aware UTC datetime. Same on every Python 3."""
    if not isinstance(text, str): raise ValueError("not a time")
    m = _ISO_UTC.match(text.strip())
    if not m: raise ValueError("not a time")
    y, mo, d, h, mi, s, tz = m.groups()
    if tz == "Z": off = datetime.timedelta(0)
    else:
        sign = -1 if tz[0] == "-" else 1
        off = sign * datetime.timedelta(hours=int(tz[1:3]), minutes=int(tz[4:6]))
    t = datetime.datetime(int(y), int(mo), int(d), int(h), int(mi), int(s), tzinfo=datetime.timezone(off))
    return t.astimezone(datetime.timezone.utc)

def shell_stamp(built_at: str):
    """Mirrors build_package.py shell_stamp: commit time in UTC, even second."""
    t = parse_commit_time(built_at)
    return (t.year, t.month, t.day, t.hour, t.minute, t.second - t.second % 2)

def check_shell_stamps(infos, built_at):
    """Returns an error message, or None when the three shell entries carry the release stamp."""
    try: want = shell_stamp(built_at)
    except (ValueError, TypeError): return f"receipt.buildReceipt.builtAt is not a time: {built_at!r}"
    if want == FIXED_DT: return f"the release stamp {want} equals the fixed date"
    by_name = {zi.filename: zi for zi in infos}
    for n in SHELL_ENTRIES:
        if n not in by_name: return f"shell entry {n} missing"
        if tuple(by_name[n].date_time) != want: return f"shell entry {n} carries {tuple(by_name[n].date_time)}, not the release stamp {want}"
    return None

def fail(msg: str):
    print(f"FAIL: {msg}"); sys.exit(1)

def main():
    if len(sys.argv) != 3: fail("usage: verify-bundle.py <installer.zip> <expected-sha256>")
    path, expected = sys.argv[1], sys.argv[2].strip().lower()
    if not re.fullmatch(r"[a-f0-9]{64}", expected): fail("expected sha256 must be 64 hex chars")
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""): h.update(chunk)
    if h.hexdigest() != expected: fail(f"archive sha256 {h.hexdigest()} != expected {expected}")
    print(f"1 archive sha256 ok: {expected}")

    z = zipfile.ZipFile(path)
    infos = z.infolist()
    names = []
    for zi in infos:
        n = zi.filename
        if zi.is_dir(): fail(f"directory entry {n}")
        if n.startswith("/") or ".." in n.split("/"): fail(f"unsafe path {n}")
        mode = (zi.external_attr >> 16) & 0o170000
        if mode and mode != 0o100000: fail(f"non-regular entry {n} (mode {oct(mode)})")
        if FORBIDDEN.search(n): fail(f"forbidden path {n}")
        names.append(n)
    if len(set(names)) != len(names): fail("duplicate entries")
    lower = set()
    for n in names:
        if n.lower() in lower: fail(f"case collision {n}")
        lower.add(n.lower())
    data = {n: z.read(n) for n in names}
    for n, b in data.items():
        if KEK_VALUE.search(b): fail(f"a PARTNER_API_KEK value is present in {n} (section 13 step 1: nothing in the package may carry a key)")
    print(f"2 entries ok: {len(names)} regular files, no forbidden paths, no key-encryption key value")

    bundle = data.get("BUNDLE_SHA256SUMS.txt")
    if bundle is None: fail("BUNDLE_SHA256SUMS.txt missing")
    listed = {}
    for line in bundle.decode().splitlines():
        m = re.fullmatch(r"([a-f0-9]{64})  (.+)", line)
        if not m: fail(f"bad BUNDLE_SHA256SUMS line: {line}")
        listed[m.group(2)] = m.group(1)
    others = set(names) - {"BUNDLE_SHA256SUMS.txt"}
    if set(listed) != others: fail(f"BUNDLE_SHA256SUMS mismatch: missing={sorted(others-set(listed))[:5]} extra={sorted(set(listed)-others)[:5]}")
    for n, s in listed.items():
        if sha(data[n]) != s: fail(f"bundle hash mismatch {n}")
    print(f"3 bundle sums ok: {len(listed)} entries")

    man = data.get("backend/FILE_SHA256SUMS.txt"); rec_b = data.get("backend/INSTALL_RECEIPT.json")
    if man is None or rec_b is None: fail("backend manifest/receipt missing")
    receipt = json.loads(rec_b)
    if receipt.get("manifestSha256") != sha(man): fail("receipt.manifestSha256 != manifest")
    manifest = {}
    for line in man.decode().splitlines():
        m = re.fullmatch(r"([a-f0-9]{64})  (.+)", line)
        if not m: fail(f"bad FILE_SHA256SUMS line: {line}")
        manifest[m.group(2)] = m.group(1)
    backend_files = {n[len("backend/"):] for n in names if n.startswith("backend/")} - {"FILE_SHA256SUMS.txt", "INSTALL_RECEIPT.json"}
    if set(manifest) != backend_files: fail(f"manifest coverage mismatch: missing={sorted(backend_files-set(manifest))[:5]} extra={sorted(set(manifest)-backend_files)[:5]}")
    for n, s in manifest.items():
        if sha(data["backend/" + n]) != s: fail(f"backend hash mismatch {n}")
    pkg = json.loads(data["backend/package.json"]); lock = json.loads(data["backend/package-lock.json"])
    v = receipt.get("version")
    if not (pkg["version"] == v == lock["version"] == lock["packages"][""]["version"]): fail("version fields disagree")
    if v != "26.98.0": fail(f"this verifier is for v26.98.0, but the receipt says {v}")
    print(f"4 backend manifest ok: {len(manifest)} files, version {v}, sourceCommit {receipt.get('sourceCommit')}")

    for n in receipt.get("runtimeClosure", []):
        if n not in manifest: fail(f"runtimeClosure path not manifested: {n}")
    outputs = receipt.get("buildReceipt", {}).get("outputs", {})
    for n, s in outputs.items():
        if manifest.get(n) != s: fail(f"build output hash mismatch {n}")
    html = data["backend/server/public/index.html"].decode()
    for m in re.finditer(r"""(?:src|href)=["'](/?assets/[^"'?#]+)""", html):
        if "backend/server/public/" + m.group(1).lstrip("/") not in data: fail(f"index.html asset missing {m.group(1)}")
    print(f"5 runtime closure ok: {len(receipt.get('runtimeClosure', []))} paths; build outputs {len(outputs)} verified")

    migs = {n[len("backend/migrations/"):] for n in names if n.startswith("backend/migrations/") and n.endswith(".sql")}
    mirrors = {n[len("backend/server/db/migrations/"):] for n in names if n.startswith("backend/server/db/migrations/") and n.endswith(".sql")}
    # The two directories are not a 1:1 mirror historically (the early files differ by name — a
    # pre-existing layout); every file present in BOTH must be byte-identical, and the three
    # v26.69.0 … v26.80.0 migrations must be present in both.
    both = migs & mirrors
    for m_ in sorted(both):
        if data["backend/migrations/" + m_] != data["backend/server/db/migrations/" + m_]: fail(f"migration mirror differs {m_}")
    for want in ("0242_", "0243_", "0244_", "0245_", "0246_", "0247_"):
        if not any(m_.startswith(want) for m_ in both): fail(f"release migration {want} missing from migrations/ or server/db/migrations/")
    if "0248_cp2775_partner_silo.sql" not in migs or "0248_cp2775_partner_silo.sql" not in mirrors: fail("v26.74.0 migration 0248 missing from migrations/ or its mirror")
    for m_ in ("0249_ld2776_lp_discovery.sql", "0250_ld2776_privacy_prefs_table.sql"):
        if m_ not in migs or m_ not in mirrors: fail(f"v26.75.0 migration {m_} missing from migrations/ or its mirror")
    for m_ in ("0251_spvw2777_wizard_tables.sql", "0252_spvw2777_correlation_columns.sql"):
        if m_ not in migs or m_ not in mirrors: fail(f"v26.76.1 migration {m_} missing from migrations/ or its mirror")
    if "0253_spvw2778_spv_risk_taxonomy.sql" not in migs or "0253_spvw2778_spv_risk_taxonomy.sql" not in mirrors: fail("v26.77.0 migration 0253_spvw2778_spv_risk_taxonomy.sql missing from migrations/ or its mirror")
    for m_ in ("0254_rl2780_foundation.sql", "0255_rl2780_referral_fee.sql", "0256_rl2781_company_stage_taxonomy.sql"):
        if m_ not in migs or m_ not in mirrors: fail(f"release migration {m_} missing from migrations/ or its mirror")
    # The Managed SPV/Fund programme (0257 to 0304), the Partner Integration API hub (0305 to 0310), Pricing Wave L (0311 to 0313), intake partner billing (0314 to 0317), presentation fees (0318 to 0319), Wave C (0320 to 0321), Wave D (0322), Wave E (0323), Wave F (0324), Wave G (0325) and Wave H (0326): present in both trees, exactly one file per number, none above 0326.
    numbers = [f"{n:04d}" for n in range(257, 327)]
    for label, tree in (("migrations/", migs), ("server/db/migrations/", mirrors)):
        for num in numbers:
            found = sorted(x for x in tree if x.startswith(num + "_"))
            if len(found) != 1: fail(f"v26.98.0 needs exactly one {num} file in {label}; found {found}")
            if found[0] not in both: fail(f"programme migration {found[0]} is not mirrored byte-identical")
        if any(x[:4].isdigit() and int(x[:4]) > 326 for x in tree): fail(f"a migration numbered above 0326 is present in {label}")
    if "0299_mspv_w4_filing_anchors.sql" not in both: fail("0299_mspv_w4_filing_anchors.sql (the one rebuild) missing from a tree")
    if max(m_[:4] for m_ in migs if m_[:4].isdigit()) != "0326": fail("highest canonical migration is not 0326")
    print(f"6 migrations ok: {len(migs)} canonical SQL files, {len(both)} mirrored byte-identical, 0242 to 0326 present in both, none newer (0257 to 0304 are the programme's, 0305 to 0310 the API hub's, 0311 to 0313 Pricing Wave L's, 0314 to 0317 intake partner billing's, 0318 to 0319 presentation fees', 0320 to 0321 Wave C's, 0322 Wave D's, 0323 Wave E's, 0324 Wave F's, 0325 Wave G's, 0326 Wave H's; 0256 is v26.80.0's; 0254 and 0255 are v26.79.0's)")

    fe = {n[len("frontend/"):]: data[n] for n in names if n.startswith("frontend/")}
    dp = {n[len("backend/dist/public/"):]: data[n] for n in names if n.startswith("backend/dist/public/")}
    sp = {n[len("backend/server/public/"):]: data[n] for n in names if n.startswith("backend/server/public/")}
    if not fe or fe != dp or dp != sp: fail(f"frontend/dist/server public trees differ (frontend={len(fe)} dist={len(dp)} server={len(sp)})")
    print(f"7 frontend mirrors ok: {len(fe)} files identical in frontend/, backend/dist/public/, backend/server/public/")
    err = check_shell_stamps(infos, receipt.get("buildReceipt", {}).get("builtAt", ""))
    if err: fail(err)
    print(f"8 shell stamp ok: the three page-shell files carry the release stamp {shell_stamp(receipt['buildReceipt']['builtAt'])} (not the fixed date)")
    print("BUNDLE_OK")

if __name__ == "__main__":
    main()
