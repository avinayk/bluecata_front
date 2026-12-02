/**
 * Release 26.98.0 · the two date functions of the partner workspace.
 *
 * `fmtDayMonthYear` writes a date as day, month, year ("25 Nov 2026"); `fmtDayMonthYearTime` writes the same date and
 * then the time as the reader's browser writes a time.
 *
 * A worker of the test runner cannot change its own time zone, and a runner in UTC cannot tell a stored day that is
 * read correctly from one that is read a day early. So every case that names a zone is asked of a separate process
 * that is started in that zone and reads the format file standing beside this test. The first case proves that each
 * such process really is in its zone. The cases that do not depend on the zone are asked here, in the runner itself.
 */
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { fmtDayMonthYear, fmtDayMonthYearTime } from "../format";

const ROOT = join(__dirname, "..", "..", "..", "..");
const FORMAT_FILE = join(__dirname, "..", "format.ts");

const STORED_DAY = "2026-11-25";
const STORED_DAY_SEPTEMBER = "2026-09-05";
/** 03:30 in UTC: the evening before in New York, the afternoon of the same day in Auckland. */
const EARLY = "2026-11-25T03:30:00.000Z";
/** 12:00 in UTC: the morning of the same day in New York, the next day in Auckland. */
const NOON = "2026-11-25T12:00:00.000Z";

const ZONES = [
  { zone: "America/New_York", minutesBehindUtcInJanuary: 300, early: "24 Nov 2026", noon: "25 Nov 2026" },
  { zone: "Pacific/Auckland", minutesBehindUtcInJanuary: -780, early: "25 Nov 2026", noon: "26 Nov 2026" },
  { zone: "UTC", minutesBehindUtcInJanuary: 0, early: "25 Nov 2026", noon: "25 Nov 2026" },
] as const;

type Asked = {
  minutesBehindUtcInJanuary: number;
  day: Record<string, string>;
  dayOfNumber: Record<string, string>;
  dayTime: Record<string, string>;
  dayTimeOfNumber: Record<string, string>;
  clock: Record<string, string>;
};

/** What the separate process runs. It reads the format file named on its command line and prints what it was asked. */
const ASK = `
const f = await import(process.argv[1]);
const values = JSON.parse(process.argv[2]);
const out = { minutesBehindUtcInJanuary: new Date("2026-01-15T12:00:00.000Z").getTimezoneOffset(), day: {}, dayOfNumber: {}, dayTime: {}, dayTimeOfNumber: {}, clock: {} };
for (const v of values) {
  out.day[v] = f.fmtDayMonthYear(v);
  out.dayTime[v] = f.fmtDayMonthYearTime(v);
  const ms = Date.parse(v);
  if (v.includes("T")) {
    out.dayOfNumber[v] = f.fmtDayMonthYear(ms);
    out.dayTimeOfNumber[v] = f.fmtDayMonthYearTime(ms);
    out.clock[v] = new Date(ms).toLocaleTimeString();
  }
}
process.stdout.write(JSON.stringify(out));
`;

const asked: Record<string, Asked> = {};
function inZone(zone: string): Asked {
  return asked[zone];
}

beforeAll(() => {
  for (const { zone } of ZONES) {
    const printed = execFileSync(
      process.execPath,
      ["--import", "tsx", "--input-type=module", "-e", ASK, pathToFileURL(FORMAT_FILE).href, JSON.stringify([STORED_DAY, STORED_DAY_SEPTEMBER, EARLY, NOON])],
      { cwd: ROOT, env: { ...process.env, TZ: zone }, encoding: "utf8", timeout: 120_000 },
    );
    asked[zone] = JSON.parse(printed) as Asked;
  }
}, 400_000);

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the separate processes", () => {
  it("each is in the zone it was started in, so a case that names a zone is asked in that zone", () => {
    for (const z of ZONES) {
      expect(inZone(z.zone).minutesBehindUtcInJanuary, z.zone).toBe(z.minutesBehindUtcInJanuary);
    }
  });
});

describe("fmtDayMonthYear", () => {
  it("writes a stored day as that day in New York, in Auckland and in UTC", () => {
    for (const z of ZONES) {
      expect(inZone(z.zone).day[STORED_DAY], z.zone).toBe("25 Nov 2026");
    }
    expect(fmtDayMonthYear(STORED_DAY)).toBe("25 Nov 2026");
  });

  it("writes the day without a leading zero and September as Sep", () => {
    for (const z of ZONES) {
      expect(inZone(z.zone).day[STORED_DAY_SEPTEMBER], z.zone).toBe("5 Sep 2026");
    }
    expect(fmtDayMonthYear(STORED_DAY_SEPTEMBER)).toBe("5 Sep 2026");
  });

  it("writes each of the twelve months in three letters", () => {
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    months.forEach((name, i) => {
      const stored = `2026-${String(i + 1).padStart(2, "0")}-09`;
      expect(fmtDayMonthYear(stored), stored).toBe(`9 ${name} 2026`);
    });
  });

  it("writes a full timestamp as the reader's local day in each of the three zones", () => {
    for (const z of ZONES) {
      expect(inZone(z.zone).day[EARLY], `${z.zone}, early`).toBe(z.early);
      expect(inZone(z.zone).day[NOON], `${z.zone}, noon`).toBe(z.noon);
    }
  });

  it("writes a number of milliseconds as the same day as the same instant written as a string", () => {
    for (const z of ZONES) {
      expect(inZone(z.zone).dayOfNumber[EARLY], `${z.zone}, early`).toBe(z.early);
      expect(inZone(z.zone).dayOfNumber[NOON], `${z.zone}, noon`).toBe(z.noon);
    }
    expect(fmtDayMonthYear(Date.parse(NOON))).toBe(fmtDayMonthYear(NOON));
    expect(fmtDayMonthYear(Date.parse(EARLY))).toBe(fmtDayMonthYear(EARLY));
  });

  it("writes a dash for an empty or unreadable value, and the second argument when one is given", () => {
    const unreadable: Array<string | number | null | undefined> = [null, undefined, "", "—", "not a date", Number.NaN];
    for (const value of unreadable) {
      expect(fmtDayMonthYear(value), String(value)).toBe("—");
      expect(fmtDayMonthYear(value, "Date not recorded"), String(value)).toBe("Date not recorded");
    }
    expect(fmtDayMonthYear("not a date", "not a date")).toBe("not a date");
  });
});

describe("fmtDayMonthYearTime", () => {
  it("writes a stored day as the day and no time", () => {
    for (const z of ZONES) {
      expect(inZone(z.zone).dayTime[STORED_DAY], z.zone).toBe("25 Nov 2026");
    }
    expect(fmtDayMonthYearTime(STORED_DAY)).toBe("25 Nov 2026");
    expect(fmtDayMonthYearTime(` ${STORED_DAY} `)).toBe("25 Nov 2026");
  });

  it("writes a timestamp as the day, a comma, and the time as the browser writes the time of that instant", () => {
    for (const z of ZONES) {
      const there = inZone(z.zone);
      expect(there.clock[EARLY], z.zone).toMatch(/\d/);
      expect(there.dayTime[EARLY], `${z.zone}, early`).toBe(`${z.early}, ${there.clock[EARLY]}`);
      expect(there.dayTime[NOON], `${z.zone}, noon`).toBe(`${z.noon}, ${there.clock[NOON]}`);
      expect(there.dayTimeOfNumber[EARLY], `${z.zone}, early, as a number`).toBe(`${z.early}, ${there.clock[EARLY]}`);
    }
    /* The time is the reader's own: the same instant reads differently in two zones. */
    expect(inZone("America/New_York").clock[EARLY]).not.toBe(inZone("UTC").clock[EARLY]);
    expect(fmtDayMonthYearTime(NOON)).toBe(`${fmtDayMonthYear(NOON)}, ${new Date(NOON).toLocaleTimeString()}`);
    expect(fmtDayMonthYearTime(Date.parse(NOON))).toBe(`${fmtDayMonthYear(NOON)}, ${new Date(NOON).toLocaleTimeString()}`);
  });

  it("writes the fallback for an empty or unreadable value", () => {
    const unreadable: Array<string | number | null | undefined> = [null, undefined, "", "—", "not a date", Number.NaN];
    for (const value of unreadable) {
      expect(fmtDayMonthYearTime(value), String(value)).toBe("—");
      expect(fmtDayMonthYearTime(value, "Time not recorded"), String(value)).toBe("Time not recorded");
    }
  });

  it("writes the day alone where the browser cannot write a time", () => {
    vi.spyOn(Date.prototype, "toLocaleTimeString").mockImplementation(() => {
      throw new RangeError("no time form");
    });
    expect(fmtDayMonthYearTime(NOON)).toBe(fmtDayMonthYear(NOON));
  });
});
