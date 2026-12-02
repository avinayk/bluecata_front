import { useEffect, useMemo, useState } from "react";
import { OrderedProfileSave, type SaveCallbacks } from "@/lib/profile/draft/orderedSave";

export function useOrderedProfileSave(companyId: string, updatedAt: string, callbacks: SaveCallbacks) {
  const queue = useMemo(() => new OrderedProfileSave(companyId, updatedAt, callbacks), [companyId]);
  queue.updateCallbacks(callbacks);
  const [state, setState] = useState(() => queue.snapshot());
  useEffect(() => {
    const detach = queue.attach(() => setState(queue.snapshot()));
    setState(queue.snapshot());
    return detach;
  }, [queue]);
  useEffect(() => {
    if (!state.dirty && !state.saving) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [state.dirty, state.saving]);
  return { queue, state };
}
