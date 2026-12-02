/**
 * Scratch measurement for the bulk-copying scope note.
 * Not product code. Does not import the test harness (that file pulls vitest).
 * Boots the application the same way server/__tests__/_waveA_harness.ts bootApp does.
 *
 * Environment is set before any server module is imported. The database is a
 * temporary file under /tmp, never the repository data.db.
 */
process.env.NODE_ENV = "test";
process.env.DATABASE_URL = "file:/tmp/capavate-bulk-copy-measure.db";
process.env.DISABLE_DEV_BYPASS = "1";
delete process.env.VITEST;
delete process.env.ENFORCE_AUTH_RATELIMIT;

const DB_PATH = "/tmp/capavate-bulk-copy-measure.db";
const OUT_DIR = "/home/user/workspace/build/capavate/mspv/evidence/ws/bulk_copy";
const SEED_N = 300;
const MW_N = 2500;
const HTTP_N = 300;

function stats(samples: number[]) {
  const s = [...samples].sort((a, b) => a - b);
  const at = (p: number) => s[Math.min(s.length - 1, Math.max(0, Math.ceil(p * s.length) - 1))];
  const sum = s.reduce((a, b) => a + b, 0);
  return {
    n: s.length,
    min_us: round(s[0]),
    median_us: round(at(0.5)),
    p95_us: round(at(0.95)),
    p99_us: round(at(0.99)),
    max_us: round(s[s.length - 1]),
    mean_us: round(sum / s.length),
  };
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}

function ms(us: number): number {
  return round(us / 1000);
}

async function main() {
  const fs = await import("node:fs");
  const http = await import("node:http");
  for (const suffix of ["", "-wal", "-shm"]) {
    try { fs.unlinkSync(DB_PATH + suffix); } catch { /* fresh */ }
  }

  const tImport = Date.now();
  const expressMod = await import("express");
  const express = expressMod.default;
  const { rawDb } = await import("../../../../server/db/connection.ts");
  const { collectiveRateLimit, rateLimitMiddleware } = await import("../../../../server/lib/rateLimit.ts");
  const { durableTick } = await import("../../../../server/lib/rateLimitStore.ts");
  const { RATE_LIMIT_STORE_SQL } = await import("../../../../server/lib/rateLimitStoreSchema.ts");
  const importMs = Date.now() - tImport;

  const db = rawDb();
  db.exec(RATE_LIMIT_STORE_SQL);
  const journal = (db.prepare("PRAGMA journal_mode").get() as { journal_mode: string }).journal_mode;
  const hitCount = () => (db.prepare("SELECT count(*) AS n FROM rate_limit_hit").get() as { n: number }).n;

  function mockRes(finish: () => void) {
    let done = false;
    const end = () => { if (!done) { done = true; finish(); } };
    return {
      statusCode: 200,
      headers: {} as Record<string, unknown>,
      setHeader(k: string, v: unknown) { this.headers[k.toLowerCase()] = v; return this; },
      getHeader(k: string) { return this.headers[k.toLowerCase()]; },
      status(c: number) { this.statusCode = c; return this; },
      json(_b: unknown) { end(); return this; },
      send(_b: unknown) { end(); return this; },
      end() { end(); return this; },
    };
  }

  async function timeMiddleware(mw: (req: any, res: any, next: any) => any, label: string, path: string) {
    const samples: number[] = [];
    const statuses: Record<string, number> = {};
    const before = hitCount();
    for (let i = 0; i < MW_N; i++) {
      const userId = `measure_${label}_${Math.floor(i / (label === "general" ? 40 : 80))}`;
      const req: any = {
        method: "GET",
        path,
        originalUrl: path,
        url: path,
        headers: {},
        socket: { remoteAddress: "127.0.0.1" },
        ip: "127.0.0.1",
        userContext: { isAuthed: true, userId, role: "founder" },
      };
      const t0 = process.hrtime.bigint();
      const res = await new Promise<ReturnType<typeof mockRes>>((resolve) => {
        const r = mockRes(() => resolve(r));
        Promise.resolve(mw(req, r, () => r.end())).catch(() => r.end());
      });
      const us = Number(process.hrtime.bigint() - t0) / 1000;
      samples.push(us);
      const code = String(res.statusCode);
      statuses[code] = (statuses[code] ?? 0) + 1;
    }
    const after = hitCount();
    return { label, path, statuses, rows_before: before, rows_after: after, rows_added: after - before, ...stats(samples) };
  }

  const collective = await timeMiddleware(collectiveRateLimit as any, "collective", "/api/collective/feed");
  const general = await timeMiddleware(rateLimitMiddleware as any, "general", "/api/auth/secure/session");

  const writeSamples: number[] = [];
  const writeBefore = hitCount();
  let writeAllowed = 0;
  let writeRefused = 0;
  for (let i = 0; i < MW_N; i++) {
    const key = `measure:tick:${Math.floor(i / 80)}`;
    const t0 = process.hrtime.bigint();
    const tick = durableTick(key, 100_000, 60_000, Date.now(), false);
    writeSamples.push(Number(process.hrtime.bigint() - t0) / 1000);
    if (tick.ok) writeAllowed++;
    else writeRefused++;
  }
  const writeAfter = hitCount();

  const refuseBefore = hitCount();
  const first = durableTick("measure:refuse-once", 1, 60_000, Date.now(), false);
  const second = durableTick("measure:refuse-once", 1, 60_000, Date.now(), false);
  const refuseAfter = hitCount();

  const result: Record<string, unknown> = {
    ran_at: new Date().toISOString(),
    machine_note: "scratch file database under /tmp, not the repository data.db and not the live server",
    database: { path: DB_PATH, journal_mode: journal, node: process.version },
    import_ms: importMs,
    limiter_middleware: {
      calls_each: MW_N,
      user_rotated_every: 80,
      note: "Rotated so every call stays on the allow path (the path that writes a row). A refused call does not insert.",
      collective,
      general,
    },
    durable_tick: {
      calls: MW_N,
      allowed: writeAllowed,
      refused: writeRefused,
      rows_before: writeBefore,
      rows_after: writeAfter,
      rows_added: writeAfter - writeBefore,
      ...stats(writeSamples),
      refuse_probe: {
        first_ok: first.ok,
        second_ok: second.ok,
        second_denied_by_store: second.deniedByStoreOutage === true,
        rows_added: refuseAfter - refuseBefore,
      },
    },
  };

  try {
    const { bootstrapAuthSecurityState } = await import("../../../../server/lib/authSecurityState.ts");
    const { applyRouteGuards } = await import("../../../../server/lib/applyRouteGuards.ts");
    const { originAllowlistForWrites } = await import("../../../../server/middleware/security.ts");
    const { apiRequestLog } = await import("../../../../server/lib/apiRequestLog.ts");
    const { registerGlobalBodyParsers, composeKycUploadTransport } = await import("../../../../server/lib/kycUploadTransport.ts");
    const { composeWishBodyTransport } = await import("../../../../server/lib/wishBodyTransport.ts");
    const { logoutEarlyClearGuard, isExactLogoutRequest } = await import("../../../../server/lib/sessionRevocation.ts");
    const { registerRoutes } = await import("../../../../server/routes.ts");
    const { loadUserContext } = await import("../../../../server/lib/requireEntitlement.ts");
    const { hydrateIntroRequestStore } = await import("../../../../server/introRequestStore.ts");
    const { hydrateTransactionPrepStore } = await import("../../../../server/transactionPrepStore.ts");

    bootstrapAuthSecurityState(db);
    const app = express();
    composeWishBodyTransport(app);
    registerGlobalBodyParsers(app);
    app.use((req: any, _res: any, next: any) => {
      if (!req.cookies) {
        const header = req.headers.cookie;
        const out: Record<string, string> = {};
        if (typeof header === "string" && header.length > 0) {
          for (const part of header.split(";")) {
            const eq = part.indexOf("=");
            if (eq === -1) continue;
            const k = part.slice(0, eq).trim();
            const v = part.slice(eq + 1).trim();
            if (k) {
              try { out[k] = decodeURIComponent(v); } catch { out[k] = v; }
            }
          }
        }
        req.cookies = out;
      }
      next();
    });
    app.use(apiRequestLog(() => { /* discarded */ }));
    app.use("/api", originAllowlistForWrites);
    app.use(logoutEarlyClearGuard);
    applyRouteGuards(app);
    composeKycUploadTransport(app);
    const server = http.createServer(app);
    const tBoot = Date.now();
    await registerRoutes(server, app);
    result.boot_ms = Date.now() - tBoot;
    app.get("/api/_measure/trivial", (_req: any, res: any) => {
      res.json({ ok: true });
    });
    app.use("/api", (req: any, res: any, next: any) => {
      if (res.headersSent) return next();
      res.status(404).type("application/json").json({ error: "not_found", path: req.path });
    });
    app.use((err: any, req: any, res: any, next: any) => {
      if (res.headersSent) return next(err);
      const status = err.status || err.statusCode || 500;
      if (err && err.code === "AUTH_STATE_UNAVAILABLE") {
        if (isExactLogoutRequest(req)) {
          return res.status(503).json({ ok: false, error: "LOGOUT_STATE_UNAVAILABLE" });
        }
        return res.status(503).json({ message: "Authentication is temporarily unavailable.", code: "AUTH_STATE_UNAVAILABLE" });
      }
      return res.status(status).json({ message: err.message || "Internal Server Error" });
    });
    const port = await new Promise<number>((resolve) => {
      server.listen(0, "127.0.0.1", () => resolve((server.address() as { port: number }).port));
    });
    result.listen_port = port;

    async function call(method: string, path: string, opts: { cookie?: string; body?: unknown } = {}) {
      const write = method !== "GET" && method !== "HEAD";
      const t0 = process.hrtime.bigint();
      const res = await fetch(`http://127.0.0.1:${port}${path}`, {
        method,
        headers: {
          "content-type": "application/json",
          ...(opts.cookie ? { cookie: opts.cookie } : {}),
        },
        body: write ? JSON.stringify(opts.body ?? {}) : undefined,
      });
      const buf = Buffer.from(await res.arrayBuffer());
      const us = Number(process.hrtime.bigint() - t0) / 1000;
      const setCookie = (res.headers as any).getSetCookie?.() ?? [];
      const pairs = setCookie
        .map((c: string) => c.split(";")[0])
        .filter((p: string) => p.slice(p.indexOf("=") + 1).length > 0);
      return {
        status: res.status,
        bytes: buf.length,
        us,
        rateHeaders: {
          limit: res.headers.get("x-ratelimit-limit"),
          remaining: res.headers.get("x-ratelimit-remaining"),
        },
        cookieHeader: pairs.join("; "),
        text: buf.toString("utf8"),
      };
    }

    const email = `bulk-copy-measure-${Date.now()}@example.com`;
    const signup = await call("POST", "/api/auth/signup", {
      body: { email, name: "Measure User", password: "Measure-pass-1", portal: "founder" },
    });
    result.signup = { status: signup.status, cookie_set: signup.cookieHeader.length > 0 };
    const cookie = signup.cookieHeader;

    async function timeRoute(path: string, cookieHeader: string, n: number) {
      const samples: number[] = [];
      let status = 0;
      let bytes = 0;
      let limitHeader: string | null = null;
      for (let i = 0; i < n; i++) {
        const r = await call("GET", path, { cookie: cookieHeader });
        samples.push(r.us);
        status = r.status;
        bytes = r.bytes;
        limitHeader = r.rateHeaders.limit;
      }
      return { path, status, bytes, rate_limit_header: limitHeader, ...stats(samples) };
    }

    if (cookie) {
      result.route_without_extra_limiter = {
        auth_me: await timeRoute("/api/auth/me", cookie, HTTP_N),
        trivial: await timeRoute("/api/_measure/trivial", cookie, HTTP_N),
      };
    }

    function insertAfter(anchor: unknown, mw: unknown) {
      const stack = (app as any).router.stack as Array<{ handle: unknown }>;
      const idx = stack.findIndex((l) => l.handle === anchor);
      if (idx < 0) {
        return { ok: false as const, names: stack.slice(0, 16).map((l) => (l.handle as { name?: string })?.name || "anon") };
      }
      const probe = express.Router();
      probe.use(mw as any);
      const layer = probe.stack[0];
      stack.splice(idx + 1, 0, layer);
      return { ok: true as const, idx, layer };
    }
    function removeLayer(layer: unknown) {
      const stack = (app as any).router.stack as unknown[];
      const i = stack.indexOf(layer);
      if (i >= 0) stack.splice(i, 1);
    }

    if (cookie) {
      const placed = insertAfter(loadUserContext, collectiveRateLimit);
      result.collective_splice = { ok: placed.ok, idx: placed.ok ? placed.idx : undefined, names: placed.ok ? undefined : placed.names };
      if (placed.ok) {
        result.route_with_collective_limiter = {
          auth_me: await timeRoute("/api/auth/me", cookie, HTTP_N),
          trivial: await timeRoute("/api/_measure/trivial", cookie, HTTP_N),
        };
        removeLayer(placed.layer);
      }
      const placedGeneral = insertAfter(loadUserContext, rateLimitMiddleware);
      result.general_splice = { ok: placedGeneral.ok };
      if (placedGeneral.ok) {
        result.route_with_general_limiter = {
          auth_me: await timeRoute("/api/auth/me", cookie, 40),
          trivial: await timeRoute("/api/_measure/trivial", cookie, 40),
          note: "40 calls, under the general read ceiling of 60 a minute, so these are allowed requests. A longer run would be refused and would not measure the allow path.",
        };
        removeLayer(placedGeneral.layer);
      }
    }

    async function timedGet(path: string) {
      const samples: number[] = [];
      let status = 0;
      let bytes = 0;
      let lastText = "";
      for (let i = 0; i < 5; i++) {
        const r = await call("GET", path, { cookie });
        samples.push(r.us);
        status = r.status;
        bytes = r.bytes;
        lastText = r.text;
      }
      let count: number | null = null;
      try {
        const parsed = JSON.parse(lastText);
        count = Array.isArray(parsed) ? parsed.length : (parsed.items?.length ?? parsed.channels?.length ?? null);
      } catch { count = null; }
      return { path, status, bytes, count, ...stats(samples) };
    }

    const lists: Record<string, unknown> = { seed_n: SEED_N };
    if (cookie) {
      lists.payments_empty = await timedGet("/api/payments");
      lists.intro_empty = await timedGet("/api/founder/crm/intro-requests");
      lists.txprep_empty = await timedGet("/api/founder/comms/transaction-prep");
      lists.ma_empty = await timedGet("/api/investor/ma/initiatives");
    }

    const now = new Date().toISOString();
    const payInsert = db.prepare(
      `INSERT INTO payment_ledger (id, intent_id, customer_id, state, entry_json, ts) VALUES (?, ?, ?, ?, ?, ?)`,
    );
    const payJson = JSON.stringify({
      id: "pay_seed",
      kind: "founder_subscription",
      state: "succeeded",
      amount: "249.00",
      currency: "USD",
      customerId: "cust_seed",
      companyId: "co_seed_other",
      note: "scratch row for response-size measurement only",
    });
    const introInsert = db.prepare(
      `INSERT INTO intro_requests (id, requester_company_id, status, request_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
    );
    const txInsert = db.prepare(
      `INSERT INTO transaction_prep_channels (id, company_id, channel_json, archived_at, updated_at) VALUES (?, ?, ?, ?, ?)`,
    );
    const threads = Array.from({ length: 30 }, (_, i) => ({ anchor: `thread_${i}`, messageCount: 2, openIssues: 1 }));
    const seedTx = db.transaction(() => {
      for (let i = 0; i < SEED_N; i++) {
        const id = `pay_seed_${i}`;
        payInsert.run(id, `intent_seed_${i}`, `cust_seed_${i % 40}`, "succeeded", payJson.replace("pay_seed", id), now);
        const introId = `intro_seed_${i}`;
        const intro = {
          id: introId,
          requesterCompanyId: `co_other_${i % 40}`,
          requesterUserId: `u_other_${i % 40}`,
          targetEntity: { kind: "investor", name: `Target ${i}`, sector: "software" },
          askText: "Scratch intro request used only to measure list size.",
          status: "pending",
          createdAt: now,
          updatedAt: now,
        };
        introInsert.run(introId, intro.requesterCompanyId, "pending", JSON.stringify(intro), now, now);
        const chId = `txprep_seed_${i}`;
        const ch = {
          id: chId,
          companyId: `co_other_${i % 40}`,
          founderUserId: `u_other_${i % 40}`,
          memberUserIds: [`u_other_${i % 40}`, `u_board_${i % 10}`],
          threads,
          createdAt: now,
        };
        txInsert.run(chId, ch.companyId, JSON.stringify(ch), null, now);
      }
    });
    const tSeed = Date.now();
    seedTx();
    await hydrateIntroRequestStore();
    await hydrateTransactionPrepStore();
    lists.seed_ms = Date.now() - tSeed;
    lists.payment_rows = (db.prepare("SELECT count(*) AS n FROM payment_ledger").get() as { n: number }).n;
    lists.intro_rows = (db.prepare("SELECT count(*) AS n FROM intro_requests").get() as { n: number }).n;
    lists.txprep_rows = (db.prepare("SELECT count(*) AS n FROM transaction_prep_channels").get() as { n: number }).n;

    if (cookie) {
      lists.payments_seeded = await timedGet("/api/payments");
      lists.intro_seeded = await timedGet("/api/founder/crm/intro-requests");
      lists.txprep_seeded = await timedGet("/api/founder/comms/transaction-prep");
      const maSamples: number[] = [];
      let maStatus = 0;
      for (let i = 0; i < 40; i++) {
        const r = await call("POST", "/api/investor/ma/initiative", {
          cookie,
          body: { companyId: `co_other_${i % 8}`, initiativeType: "discussion", topic: `Scratch topic ${i}` },
        });
        maStatus = r.status;
        if (r.status !== 200 && r.status !== 201) {
          lists.ma_seed_stopped = { at: i, status: r.status, head: r.text.slice(0, 160) };
          break;
        }
      }
      lists.ma_seed_status = maStatus;
      if (!lists.ma_seed_stopped) {
        for (let i = 40; i < SEED_N; i++) {
          const r = await call("POST", "/api/investor/ma/initiative", {
            cookie,
            body: { companyId: `co_other_${i % 8}`, initiativeType: "discussion", topic: `Scratch topic ${i}` },
          });
          if (r.status !== 200 && r.status !== 201) {
            lists.ma_seed_stopped = { at: i, status: r.status, head: r.text.slice(0, 160) };
            break;
          }
        }
      }
      lists.ma_seeded = await timedGet("/api/investor/ma/initiatives");
      void maSamples;
    }
    result.lists = lists;

    await new Promise<void>((resolve) => server.close(() => resolve()));
    try { db.close(); } catch { /* closed */ }
    for (const suffix of ["", "-wal", "-shm"]) {
      try { fs.unlinkSync(DB_PATH + suffix); } catch { /* gone */ }
    }
  } catch (err) {
    result.boot_error = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  }

  const outPath = `${OUT_DIR}/measure_result.json`;
  fs.writeFileSync(outPath, JSON.stringify(result, null, 2));
  const summary = {
    collective_median_us: (result.limiter_middleware as any).collective.median_us,
    collective_p95_us: (result.limiter_middleware as any).collective.p95_us,
    general_median_us: (result.limiter_middleware as any).general.median_us,
    general_p95_us: (result.limiter_middleware as any).general.p95_us,
    tick_median_us: (result.durable_tick as any).median_us,
    tick_rows_added: (result.durable_tick as any).rows_added,
    refuse_rows_added: (result.durable_tick as any).refuse_probe.rows_added,
    boot_error: result.boot_error ?? null,
    signup: (result.signup as any)?.status ?? null,
    lists: result.lists ? {
      payments: (result.lists as any).payments_seeded,
      intro: (result.lists as any).intro_seeded,
      txprep: (result.lists as any).txprep_seeded,
      ma: (result.lists as any).ma_seeded,
    } : null,
    route_without: (result.route_without_extra_limiter as any) ?? null,
    route_with_collective: (result.route_with_collective_limiter as any) ?? null,
    route_with_general: (result.route_with_general_limiter as any) ?? null,
    splice: { collective: result.collective_splice ?? null, general: result.general_splice ?? null },
  };
  fs.writeFileSync(`${OUT_DIR}/measure_summary.json`, JSON.stringify(summary, null, 2));
  process.stdout.write(JSON.stringify(summary, null, 2) + "\n");
  process.exit(0);
}

main().catch((err) => {
  process.stderr.write(String(err instanceof Error ? err.stack : err) + "\n");
  process.exit(1);
});
