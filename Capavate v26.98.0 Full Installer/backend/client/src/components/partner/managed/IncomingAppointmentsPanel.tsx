/**
 * MSPV Wave 2 · G3 · W2-12 · the offers other sponsors have made to this firm, and the dashboard card that points to
 * them. A managing partner enters the token the sponsor gave them for an offer and accepts or declines it; the token
 * is sent with the offer's id, so a token for a different offer is refused. Every sentence comes from a guidance record.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/queryClient";
import { GuidanceBlock, ManagedErrorText, managedJson } from "./managedApi";

export interface IncomingOffer {
  id: string;
  spvId: string;
  vehicleName: string | null;
  appointingPartnerName: string | null;
  appointingPartnerId: string;
  capabilities: string[];
  expiresAt: string;
  reason: string;
}

export const INCOMING_APPOINTMENTS_PATH = "/collective/partner/incoming-appointments";
const INCOMING_URL = "/api/partner/me/administrator-appointments/incoming";
const INCOMING_KEY = [INCOMING_URL];

const words = (key: string): string => key.replace(/_/g, " ");
const dateOf = (iso: string): string => iso.slice(0, 10);
const vehicleOf = (o: IncomingOffer): string => o.vehicleName ?? o.spvId;
const sponsorOf = (o: IncomingOffer): string => o.appointingPartnerName ?? o.appointingPartnerId;

function useIncoming() {
  return useQuery<{ appointments: IncomingOffer[] }>({ queryKey: INCOMING_KEY, queryFn: () => managedJson("GET", INCOMING_URL), retry: false });
}

/** The card on the partner's vehicles page: one line per waiting offer. It renders nothing when there is none. */
export function IncomingOfferCard() {
  const incoming = useIncoming();
  const offers = incoming.data?.appointments ?? [];
  if (offers.length === 0) return null;
  return (
    <div className="rounded-md border p-3 text-sm" data-testid="incoming-offer-card">
      {offers.map((o) => (
        <GuidanceBlock key={o.id} k="managed.administrator.incoming.card" vars={{ vehicle: vehicleOf(o), sponsor: sponsorOf(o), expires: dateOf(o.expiresAt) }} testId={`incoming-card-${o.id}`} />
      ))}
      <Link href={INCOMING_APPOINTMENTS_PATH} data-testid="incoming-card-link" className="text-sm underline">Incoming appointments</Link>
    </div>
  );
}

function OfferRow({ offer }: { offer: IncomingOffer }) {
  const qc = useQueryClient();
  const [token, setToken] = useState("");
  const answer = useMutation({
    mutationFn: (verb: "accept" | "decline") =>
      managedJson("POST", `/api/partner/me/administrator-appointments/${encodeURIComponent(token.trim())}/${verb}`, { appointmentId: offer.id }),
    onSuccess: () => { setToken(""); void qc.invalidateQueries({ queryKey: INCOMING_KEY }); void qc.invalidateQueries({ queryKey: ["/api/partner/me/administered-vehicles"] }); },
  });
  const payload = answer.error instanceof ApiError ? (answer.error.payload as { guidanceKey?: unknown } | null) : null;
  const refusalKey = payload && typeof payload === "object" && typeof payload.guidanceKey === "string" ? payload.guidanceKey : null;
  return (
    <li className="rounded-md border p-3 text-sm" data-testid={`incoming-offer-${offer.id}`}>
      <p className="font-semibold">{vehicleOf(offer)}</p>
      <p>{sponsorOf(offer)}</p>
      <p data-testid={`incoming-scope-${offer.id}`}>{offer.capabilities.map(words).join(", ")}</p>
      <p>{dateOf(offer.expiresAt)}</p>
      <GuidanceBlock k="managed.administrator.incoming.token_entry" />
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <label className="text-xs"><span className="block">Token</span>
          <Input className="h-9 w-80" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" data-testid={`incoming-token-${offer.id}`} />
        </label>
        <Button size="sm" disabled={answer.isPending || token.trim().length === 0} onClick={() => answer.mutate("accept")} data-testid={`incoming-accept-${offer.id}`}>Accept</Button>
        <Button size="sm" variant="outline" disabled={answer.isPending || token.trim().length === 0} onClick={() => answer.mutate("decline")} data-testid={`incoming-decline-${offer.id}`}>Decline</Button>
      </div>
      <GuidanceBlock k="managed.administrator.appointment.accept.effect" />
      {answer.isError ? (refusalKey ? <div role="alert" data-testid="incoming-error"><GuidanceBlock k={refusalKey} /></div> : <ManagedErrorText error={answer.error} />) : null}
    </li>
  );
}

export default function IncomingAppointmentsPanel() {
  const incoming = useIncoming();
  if (incoming.isPending) return null;
  if (incoming.isError) {
    return incoming.error instanceof ApiError && incoming.error.status === 403
      ? <GuidanceBlock k="managed.administrator.incoming.manager_only" testId="incoming-manager-only" />
      : <ManagedErrorText error={incoming.error} />;
  }
  const offers = incoming.data?.appointments ?? [];
  return (
    <div className="space-y-4" data-testid="incoming-appointments">
      <GuidanceBlock k="managed.administrator.incoming.what" />
      {offers.length === 0 ? <GuidanceBlock k="managed.administrator.incoming.empty" testId="incoming-empty" /> : (
        <ul className="space-y-3">{offers.map((o) => <OfferRow key={o.id} offer={o} />)}</ul>
      )}
    </div>
  );
}
