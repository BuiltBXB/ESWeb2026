import Link from "next/link";
import { Card, NotConnected, Notice, PageTitle, type SP } from "@/components/forms";
import { IdCheck } from "@/components/id-check";
import { SignUpForm } from "@/components/sign-up-form";
import { ButtonLink, Section } from "@/components/ui";
import { getMe, homeFor } from "@/lib/auth";
import { isConnected } from "@/lib/supabase/server";

export const metadata = { title: "Client Passport" };

const promises = [
  "Companions see a badge and a nickname, never your name, photo or ID.",
  "Your ID is checked once and kept in private, encrypted storage.",
  "Delete your passport any time and it's gone.",
];

export default async function Passport({ searchParams }: { searchParams: SP }) {
  if (!isConnected) return <NotConnected />;
  const sp = await searchParams;
  const me = await getMe();

  return (
    <Section className="flex flex-wrap items-start gap-14 pb-24 pt-14">
      <div className="min-w-0 flex-[1_1_340px]">
        <PageTitle eyebrow="Client passport" title="Verify once. Stay private.">
          Companions only take bookings from verified clients. Your passport proves you&rsquo;re real without showing who you are.
        </PageTitle>
        <ul className="flex flex-col gap-3.5">
          {promises.map((p) => (
            <li key={p} className="flex gap-3 text-[15px] leading-normal text-soft"><span className="text-gold">—</span>{p}</li>
          ))}
        </ul>
      </div>

      <div className="flex min-w-0 flex-[1_1_520px] flex-col gap-5">
        <Notice error={sp.error} ok={sp.ok} />
        {!me && (
          <Card>
            <h2 className="mb-5 font-display text-[34px] font-medium">Create your account</h2>
            <SignUpForm kind="client" />
            <p className="mt-5 text-sm text-muted">Already have one? <Link href="/sign-in?next=/passport" className="text-gold">Sign in</Link></p>
          </Card>
        )}
        {me && me.role !== "client" && (
          <Card>
            <p className="text-[15px] text-soft">You&rsquo;re signed in as an advertiser. Client passports are for people making bookings.</p>
            <div className="mt-5"><ButtonLink href={homeFor(me.role)}>Go to your dashboard</ButtonLink></div>
          </Card>
        )}
        {me?.role === "client" && (
          <>
            <IdCheck me={me} from="/passport" />
            <Card className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-lg font-semibold">{me.nickname}</p>
                <p className="text-sm text-muted">Your passport name · {me.homeCity}</p>
              </div>
              <ButtonLink href="/requests" variant={me.idStatus === "approved" ? "gold" : "outline"}>Your requests</ButtonLink>
            </Card>
          </>
        )}
      </div>
    </Section>
  );
}
