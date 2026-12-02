/**
 * MSPV Wave 2 · G5 · fix round 2 · C-06: a successful response whose body does
 * not have the shape the screen needs is an unreadable payload, not data. Each
 * query function validates what it needs and throws a ReadShapeError, which the
 * screen shows through the shared unavailable state with a retry control. A
 * valid empty list stays a valid empty list.
 */
export class ReadShapeError extends Error {
  constructor(what: string) {
    super(`The ${what} response does not have the expected shape.`);
    this.name = "ReadShapeError";
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function expectRecord(value: unknown, what: string): Record<string, unknown> {
  if (!isRecord(value)) throw new ReadShapeError(what);
  return value;
}

export function expectArray(value: unknown, what: string): unknown[] {
  if (!Array.isArray(value)) throw new ReadShapeError(what);
  return value;
}

export function expectString(value: unknown, what: string): string {
  if (typeof value !== "string") throw new ReadShapeError(what);
  return value;
}

/** A member the screen shows as text: a string, or null when the screen has a stated fallback for it. */
export function fieldString(rec: Record<string, unknown>, key: string, what: string): string {
  return expectString(rec[key], what);
}

export function fieldStringOrNull(rec: Record<string, unknown>, key: string, what: string): string | null {
  const v = rec[key];
  if (v !== null && typeof v !== "string") throw new ReadShapeError(what);
  return v;
}

/** An optional text member: absent, null or a string; anything else cannot be shown. */
export function fieldOptionalString(rec: Record<string, unknown>, key: string, what: string): string | undefined {
  const v = rec[key];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "string") throw new ReadShapeError(what);
  return v;
}

export function fieldNumber(rec: Record<string, unknown>, key: string, what: string): number {
  const v = rec[key];
  if (typeof v !== "number" || !Number.isFinite(v)) throw new ReadShapeError(what);
  return v;
}

export function fieldBoolean(rec: Record<string, unknown>, key: string, what: string): boolean {
  const v = rec[key];
  if (typeof v !== "boolean") throw new ReadShapeError(what);
  return v;
}

export function fieldOneOf<T extends string>(rec: Record<string, unknown>, key: string, allowed: ReadonlyArray<T>, what: string): T {
  const v = rec[key];
  if (typeof v !== "string" || !(allowed as ReadonlyArray<string>).includes(v)) throw new ReadShapeError(what);
  return v as T;
}

export function fieldStringArray(rec: Record<string, unknown>, key: string, what: string): string[] {
  return expectArray(rec[key], what).map((x) => expectString(x, what));
}

export function expectNumberOrNull(value: unknown, what: string): number | null {
  if (value !== null && typeof value !== "number") throw new ReadShapeError(what);
  return value;
}
