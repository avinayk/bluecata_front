/**
 * Wave 6 CAP-06 (LD-W6-06) — the Messages panel shows the raw vehicle id of a
 * vehicle cap-table channel in a separate muted element beside the title, and
 * shows nothing extra for any other channel.
 */
import type { ReactNode } from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MessagesWidget } from "../MessagesWidget";

vi.mock("wouter", () => ({
  Link: ({ children }: { children?: ReactNode }) => <span>{children}</span>,
  useLocation: () => ["/investor/dashboard", vi.fn()],
}));

const base = {
  displaySubtitle: "3 members",
  unread: 0,
  starred: false,
  kindBadge: "Cap Table",
  participantUserIds: [],
  lastMessage: { id: "m1", preview: "Hello", senderLabel: "Avery", ts: "2026-11-10T12:00:00.000Z" },
};

function mount(rows: unknown[]) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, queryFn: (async () => rows) as never } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MessagesWidget basePath="/investor/messages" />
    </QueryClientProvider>,
  );
}

afterEach(() => cleanup());

describe("MessagesWidget displayRef", () => {
  it("a vehicle channel shows the vehicle name in the title and the id in a muted sibling", async () => {
    mount([
      {
        ...base,
        id: "cap_table__spv_abc",
        kind: "cap_table",
        displayTitle: "Cap Table · Northshore Growth Vehicle I",
        displayRef: "spv_abc",
      },
    ]);
    const ref = await waitFor(() => screen.getByTestId("thread-preview-ref-cap_table__spv_abc"));
    expect(ref.textContent).toBe("Reference: spv_abc");
    expect(ref.className).toContain("text-muted-foreground");
    const row = screen.getByTestId("thread-preview-cap_table__spv_abc");
    expect(row.textContent).toContain("Cap Table · Northshore Growth Vehicle I");
  });

  it("a channel without displayRef renders no extra element", async () => {
    mount([
      { ...base, id: "cap_table__co_1", kind: "cap_table", displayTitle: "Cap Table · Harbour Robotics" },
    ]);
    await waitFor(() => screen.getByTestId("thread-preview-cap_table__co_1"));
    expect(screen.queryByTestId("thread-preview-ref-cap_table__co_1")).toBeNull();
  });
});
