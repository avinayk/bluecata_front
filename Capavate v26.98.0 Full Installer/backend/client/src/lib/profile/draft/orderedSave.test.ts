import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import { OrderedProfileSave } from "./orderedSave";
import { normalizeWebsite, validateDirtyPatch } from "./validation";

beforeEach(() => vi.useFakeTimers());
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });
function setup() {
  const callbacks = { send: vi.fn(async (_id: string, _patch: any): Promise<unknown> => ({ id: "co_a" })),
    persisted: vi.fn(), failed: vi.fn() };
  const queue = new OrderedProfileSave("co_a", "2026-01-01T00:00:00Z", callbacks);
  const detach = queue.attach(vi.fn());
  return { queue, callbacks, detach };
}
function deferred() {
  let resolve!: (value?: unknown) => void, reject!: (error: unknown) => void;
  const promise = new Promise<unknown>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
describe("S3 ordered dirty-field queue", () => {
  it("merges sections and newest values into one exact patch", async () => {
    const { queue, callbacks } = setup();
    queue.change({ contact: { companyName: "First" } });
    queue.change({ address: { city: "Toronto" } });
    queue.change({ contact: { companyName: "Newest" } });
    await vi.advanceTimersByTimeAsync(800);
    expect(callbacks.send.mock.calls).toEqual([["co_a", { contact: { companyName: "Newest" }, address: { city: "Toronto" } }]]);
    expect(queue.snapshot().dirty).toBe(false);
  });
  it("never overlaps writes and an old success cannot acknowledge newer edits", async () => {
    const { queue, callbacks } = setup();
    const first = deferred(); callbacks.send.mockReturnValueOnce(first.promise);
    queue.change({ contact: { companyName: "First" } });
    const sending = queue.flush(); await Promise.resolve();
    queue.change({ contact: { companyName: "Second" }, address: { city: "Ottawa" } });
    const second = queue.flush();
    expect(callbacks.send).toHaveBeenCalledTimes(1);
    expect(queue.snapshot().dirty).toBe(true);
    first.resolve({});
    await sending; await second;
    expect(callbacks.send).toHaveBeenCalledTimes(2);
    expect(callbacks.send.mock.calls[1][1]).toEqual({ contact: { companyName: "Second" }, address: { city: "Ottawa" } });
    expect(queue.isCurrent(queue.getRevision())).toBe(true);
  });
  it("holds all dirty fields rather than dropping an invalid field", async () => {
    const { queue, callbacks } = setup();
    queue.change({ contact: { companyWebsiteUrl: "javascript:bad" }, address: { city: "Ottawa" } });
    expect((await queue.flush()).ok).toBe(false); expect(callbacks.send).not.toHaveBeenCalled();
    expect(queue.pendingPatch().address).toEqual({ city: "Ottawa" });
    queue.change({ contact: { companyWebsiteUrl: "https://example.org" } });
    expect((await queue.flush()).ok).toBe(true);
    expect(callbacks.send.mock.calls[0][1]).toEqual({ contact: { companyWebsiteUrl: "https://example.org" }, address: { city: "Ottawa" } });
  });
  it("unmodified historical siblings are absent from outgoing validation", async () => {
    const { queue, callbacks } = setup();
    // Queue holds edited fields, not the loaded historical javascript: URL.
    queue.change({ address: { city: "Montreal" } });
    await queue.flush();
    expect(callbacks.send.mock.calls[0][1]).toEqual({ address: { city: "Montreal" } });
  });
  it("keeps failed data and retries the current dirty set, without a retry loop", async () => {
    const { queue, callbacks } = setup();
    callbacks.send.mockRejectedValueOnce(new Error("network"));
    queue.change({ contact: { companyName: "First" } }); await queue.flush();
    expect(queue.snapshot().failed).toBe(true); expect(callbacks.failed).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(5000); expect(callbacks.send).toHaveBeenCalledTimes(1);
    queue.change({ contact: { companyName: "Newest" } }); await queue.flush();
    expect(callbacks.send.mock.calls[1][1]).toEqual({ contact: { companyName: "Newest" } });
    expect(queue.snapshot().dirty).toBe(false);
  });
  it("maps server validation and waits for a changed field or explicit retry", async () => {
    const { queue, callbacks } = setup();
    callbacks.send.mockRejectedValueOnce({ payload: { error: "VALIDATION_FAILED", errors: { "contact.companyName": "Needs attention" } } });
    queue.change({ contact: { companyName: "First" } }); await queue.flush();
    expect(queue.snapshot().errors).toEqual({ "contact.companyName": "Needs attention" });
    expect(callbacks.failed).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5000); expect(callbacks.send).toHaveBeenCalledTimes(1);
    queue.change({ address: { city: "Toronto" } }); await vi.advanceTimersByTimeAsync(5000);
    expect(callbacks.send).toHaveBeenCalledTimes(1);
    queue.change({ contact: { companyName: "Corrected" } }); await queue.flush();
    expect(callbacks.send).toHaveBeenCalledTimes(2);
  });
  it("places final behind an in-flight autosave, never concurrently", async () => {
    const { queue, callbacks } = setup(); const first = deferred();
    callbacks.send.mockReturnValueOnce(first.promise);
    queue.change({ contact: { companyName: "Final company" } }); const auto = queue.flush(); await Promise.resolve();
    const final = queue.flush(true); expect(callbacks.send).toHaveBeenCalledTimes(1);
    first.resolve({}); await auto; await final;
    expect(callbacks.send.mock.calls[1][1]).toEqual({ final: true });
  });
  it("unmount cancels untransmitted drafts", async () => {
    const { queue, callbacks, detach } = setup();
    queue.change({ contact: { companyName: "Old company" } }); detach();
    await vi.advanceTimersByTimeAsync(5000); expect(callbacks.send).not.toHaveBeenCalled();
    expect((await queue.flush()).ok).toBe(false);
  });
  it("late completion invalidates captured company but cannot mark new scope saved", async () => {
    const { queue, callbacks, detach } = setup(); const first = deferred();
    callbacks.send.mockReturnValueOnce(first.promise);
    queue.change({ contact: { companyName: "Old company" } }); const result = queue.flush(); await Promise.resolve();
    detach(); first.resolve({}); expect((await result).ok).toBe(false);
    expect(callbacks.persisted.mock.calls).toEqual([["co_a"]]); expect(queue.isCurrent(1)).toBe(false);
  });
});
describe("S3 normalization and unchanged schema validation", () => {
  it.each([
    ["example.org/path?q=1", "https://example.org/path?q=1"],
    ["example.org:8080/path", "https://example.org:8080/path"],
    ["https://example.org:8443/path", "https://example.org:8443/path"],
    ["[::1]:8080/path", "https://[::1]:8080/path"],
    ["bücher.example", "https://bücher.example"],
    [" http://example.org/x ", "http://example.org/x"],
    ["", ""],
  ])("normalizes %s only when called", (input, expected) => {
    expect(normalizeWebsite(input)).toEqual({ value: expected });
  });
  it.each(["example", "https://", "javascript:x", "ftp://example.org", "http://user:pass@example.org", "exa mple.org",
    "a..b.com", "bad-.com", "-bad.com", "bad_name.com", ".example.org", "example.org.",
    "example.org:99999", "example.org:abc", "https:example.org", "example.org\\path",
    "//example.org", "https:///example.org", "http:////example.org",
    `${"a".repeat(64)}.example.org`])("refuses unsafe/incomplete %s", input => {
    expect(normalizeWebsite(input).error).toBeTruthy();
  });
  it("uses the exact schema on outgoing fields, not the looser email regex", () => {
    expect(validateDirtyPatch({ contact: { companyEmail: "a@b.c" } })["contact.companyEmail"]).toBeTruthy();
    expect(validateDirtyPatch({ contact: { companyEmail: "a..b@c.com" } })["contact.companyEmail"]).toBeTruthy();
    expect(validateDirtyPatch({ contact: { companyEmail: "a@b.com" } })).toEqual({});
    expect(validateDirtyPatch({ contact: { companyEmail: "" } })).toEqual({});
  });
});
