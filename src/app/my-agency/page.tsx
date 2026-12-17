import Link from "next/link";
import { Card, Field, NotConnected, Notice, PageTitle, SmallButton, Submit, fieldCls, type SP } from "@/components/forms";
import { IdCheck } from "@/components/id-check";
import { Section } from "@/components/ui";
import { requireMe } from "@/lib/auth";
import { createClient, isConnected } from "@/lib/supabase/server";
import { createAgency, createInvite, deleteInvite, updateAgency } from "./actions";

export const metadata = { title: "My agency" };

type AgencyRow = {
  id: string; name: string; slug: string; abn: string; city: string; suburb: string | null; phone: string | null;
  about_draft: string | null; about_live: string | null; about_status: string; status: string;
};

const h2 = "mb-4 font-display text-[30px] font-medium";

export default async function MyAgency({ searchParams }: { searchParams: SP }) {
  if (!isConnected) return <NotConnected />;
  const sp = await searchParams;
  const me = await requireMe(["agency"], "/my-agency");
  const supabase = await createClient();
  const { data: a } = await supabase.rpc("my_agency_profile").maybeSingle<AgencyRow>();

  if (!a) {
    return (
      <Section className="flex flex-wrap items-start gap-10 pb-24 pt-12">
        <div className="min-w-0 flex-[1_1_340px]">
          <PageTitle eyebrow="Agency" title="Set up your agency">
            We check your ABN before the agency goes live. Each companion then joins with their own account and a code from you.
          </PageTitle>
        </div>
        <Card className="min-w-0 flex-[1_1_520px]">
          <Notice error={sp.error} ok={sp.ok} />
          <form action={createAgency} className="mt-2 flex flex-col gap-4">
            <Field label="Agency name"><input name="name" required maxLength={80} className={fieldCls} /></Field>
            <Field label="ABN" hint="11 digits. Not shown publicly."><input name="abn" required inputMode="numeric" className={fieldCls} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="City"><select name="city" defaultValue={me.homeCity} className={fieldCls}><option>Brisbane</option><option>Gold Coast</option></select></Field>
              <Field label="Suburb"><input name="suburb" maxLength={60} className={fieldCls} /></Field>
            </div>
            <Field label="Bookings phone (optional)" hint="Shown on your agency page."><input name="phone" type="tel" className={fieldCls} /></Field>
            <Field label="About the agency" hint="Checked before it goes live."><textarea name="about" rows={5} maxLength={2000} className={`${fieldCls} h-auto py-3`} /></Field>
            <Submit>Create agency</Submit>
          </form>
        </Card>
      </Section>
    );
  }

  const [{ data: invites }, { data: roster }] = await Promise.all([
    supabase.from("agency_invites").select("code, created_at, used_at").eq("agency_id", a.id).order("created_at", { ascending: false }),
    supabase.from("companions").select("slug, display_name, is_published, available_now").eq("agency_id", a.id).order("display_name"),
  ]);
  const live = a.status === "approved" && me.idStatus === "approved";

  return (
    <>
      <Section className="pb-6 pt-12">
        <PageTitle eyebrow="My agency" title={a.name}>
          {live ? <>Your agency page is live. <Link href={`/agencies/${a.slug}`} className="text-gold">View it</Link>.</>
            : a.status === "rejected" ? "We couldn't verify the ABN. Contact us to sort it out."
            : "Waiting for checks: we verify the ABN and your ID before the agency goes live."}
        </PageTitle>
        <Notice error={sp.error} ok={sp.ok} />
      </Section>

      <Section className="grid grid-cols-[repeat(auto-fit,minmax(340px,1fr))] gap-4 pb-24">
        <div className="flex flex-col gap-4">
          <IdCheck me={me} from="/my-agency" />
          <Card>
            <h2 className={h2}>Companions</h2>
            {(roster ?? []).length === 0 && <p className="text-sm text-muted">No companions yet. Create a code below and send it to them.</p>}
            {(roster ?? []).map((c) => (
              <div key={c.slug} className="flex justify-between border-b border-line py-2.5 text-[15px]">
                <Link href={`/companions/${c.slug}`} className="hover:text-gold">{c.display_name}</Link>
                <span className="text-muted">{c.is_published ? (c.available_now ? "Available now" : "Published") : "Hidden"}</span>
              </div>
            ))}
          </Card>
          <Card>
            <h2 className={h2}>Join codes</h2>
            <p className="mb-4 text-sm leading-relaxed text-muted">
              Each companion signs up themselves, verifies their own ID, then enters a code in their dashboard. That&rsquo;s their consent
              to be listed with you. Each code works once.
            </p>
            {(invites ?? []).map((i) => (
              <div key={i.code} className="flex items-center justify-between border-b border-line py-2.5">
                <code className="font-mono text-[15px] tracking-wider text-gold-light">{i.code}</code>
                {i.used_at ? <span className="text-sm text-faint">Used</span> : (
                  <form action={deleteInvite}><input type="hidden" name="code" value={i.code} /><button className="text-xs text-faint hover:text-cream">Delete</button></form>
                )}
              </div>
            ))}
            <form action={createInvite} className="mt-4"><SmallButton variant="gold">Create a code</SmallButton></form>
          </Card>
        </div>

        <Card>
          <h2 className={h2}>Agency details</h2>
          {a.about_status === "pending" && a.about_draft && <p className="mb-4 text-sm text-gold-light">Your text is being checked.</p>}
          <form action={updateAgency} className="flex flex-col gap-4">
            <Field label="Suburb"><input name="suburb" defaultValue={a.suburb ?? ""} maxLength={60} className={fieldCls} /></Field>
            <Field label="Bookings phone"><input name="phone" type="tel" defaultValue={a.phone ?? ""} className={fieldCls} /></Field>
            <Field label="About the agency"><textarea name="about" rows={8} maxLength={2000} defaultValue={a.about_draft ?? ""} className={`${fieldCls} h-auto py-3`} /></Field>
            <Submit>Save</Submit>
          </form>
          <p className="mt-5 text-xs text-faint">ABN on file: {a.abn}. Contact us to change the agency name or ABN.</p>
        </Card>
      </Section>
    </>
  );
}
