import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/** Deliberately has no funding decision, soft-circle, commitment or checkout. */
export function ExistingHolderInvitationView(props:{companyId:string;companyName:string}) {
  return <main className="max-w-3xl mx-auto p-6" data-testid="existing-holder-invitation">
    <Link href="/investor/invitations" className="text-sm hover:underline">All invitations</Link>
    <Card className="mt-4"><CardHeader><CardTitle>View your existing holding</CardTitle></CardHeader><CardContent className="space-y-4">
      <p>You already hold shares in {props.companyName}. This invitation connects your existing holding to your account; it does not ask you to invest or pay again.</p>
      <Button asChild><Link href={`/investor/companies/${props.companyId}`}>View your existing holding</Link></Button>
    </CardContent></Card>
  </main>;
}
