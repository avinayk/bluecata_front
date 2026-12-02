import type { QueryClient, QueryKey } from "@tanstack/react-query";

/* Lead confirmation of 725fec6e — reads the queries under `queryKey` again and resolves true only when every one of
   them has completed a new successful data update during this call: its update count went up, it is no longer
   fetching or paused, and it holds no error. A cached "success" is not proof of a fresh answer: offline, the reload
   resolves at once with the fetch paused and the old data, and this then resolves false. */
export async function reloadQueriesFresh(client: QueryClient, queryKey: QueryKey): Promise<boolean> {
  const before = new Map<string, number>();
  for (const q of client.getQueryCache().findAll({ queryKey })) before.set(q.queryHash, q.state.dataUpdateCount);
  if (before.size === 0) return false;
  try {
    await client.refetchQueries({ queryKey });
  } catch {
    return false;
  }
  const after = client.getQueryCache().findAll({ queryKey });
  return (
    after.length > 0 &&
    after.every(
      (q) =>
        q.state.status === "success" &&
        q.state.fetchStatus === "idle" &&
        q.state.error == null &&
        q.state.dataUpdateCount > (before.get(q.queryHash) ?? 0),
    )
  );
}
