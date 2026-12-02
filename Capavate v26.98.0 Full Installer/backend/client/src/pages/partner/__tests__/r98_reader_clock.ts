/**
 * Release 26.98.0 · a reader's clock for a test that expects a written date from an instant.
 *
 * The partner workspace writes an instant as the day it is where the reader stands. A test that types that day
 * ("2 Sep 2026" for noon UTC of 2 September) is therefore true only for some runners: far east of Greenwich the
 * same instant is already the next day, and west of it midnight UTC is still the day before. A worker of the test
 * runner cannot change its own time zone. A case that types a day from an instant calls `readAs` first: from there
 * to the end of the case every date is read as one named reader reads it, wherever the runner stands. The file's
 * own `afterEach` takes the stand-in away (`vi.unstubAllGlobals`).
 *
 * Not a test file. It is used by the page tests of this folder.
 */
import { vi } from "vitest";

const RealDate = Date;

/** Where a reader stands: how far behind UTC (a negative number is ahead of it), and the name of the zone for the browser's own forms. */
export type Reader = { minutesBehindUtc: number; timeZone: string };

/** Greenwich: the day and the hour of an instant are those written in its UTC form. */
export const GREENWICH: Reader = { minutesBehindUtc: 0, timeZone: "UTC" };
/** New York in winter, five hours behind UTC. Not for an instant between March and November. */
export const NEW_YORK_IN_WINTER: Reader = { minutesBehindUtc: 300, timeZone: "America/New_York" };

/** A date that reads its day, month, year and hour as the reader does, and is made from parts as the reader makes it. */
export function readerClock(reader: Reader): DateConstructor {
  const behindMs = reader.minutesBehindUtc * 60 * 1000;
  class ReaderDate extends RealDate {
    constructor(...parts: unknown[]) {
      if (parts.length >= 2) {
        const [y, m, d = 1, h = 0, min = 0, s = 0, ms = 0] = parts as number[];
        super(RealDate.UTC(y, m, d, h, min, s, ms) + behindMs);
      } else if (parts.length === 1) {
        super(parts[0] as string | number);
      } else {
        super();
      }
    }
    private there(): Date {
      return new RealDate(this.getTime() - behindMs);
    }
    getFullYear() { return this.there().getUTCFullYear(); }
    getMonth() { return this.there().getUTCMonth(); }
    getDate() { return this.there().getUTCDate(); }
    getDay() { return this.there().getUTCDay(); }
    getHours() { return this.there().getUTCHours(); }
    getTimezoneOffset() { return reader.minutesBehindUtc; }
    toLocaleDateString(locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions) {
      return super.toLocaleDateString(locales, { timeZone: reader.timeZone, ...options });
    }
    toLocaleString(locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions) {
      return super.toLocaleString(locales, { timeZone: reader.timeZone, ...options });
    }
    toLocaleTimeString(locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions) {
      return super.toLocaleTimeString(locales, { timeZone: reader.timeZone, ...options });
    }
  }
  return ReaderDate as unknown as DateConstructor;
}

/** From here to the end of the case, every date is read as this reader reads it. */
export function readAs(reader: Reader): void {
  vi.stubGlobal("Date", readerClock(reader));
}
