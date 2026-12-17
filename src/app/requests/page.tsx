import Link from "next/link";
import { redirect } from "next/navigation";
import { Card, Field, NotConnected, Notice, PageTitle, SmallButton, Submit, fieldCls, type SP } from "@/components/forms";
import { ButtonLink, Section } from "@/components/ui";
import { getMe } from "@/lib/auth";
import { createClient, isConnected } from "@/lib/supabase/server";
import { closeRequest, postRequest, respondToInterest } from "./actions";

export const metadata = { title: "Requests" };

type InterestRow = {
  id: string;
  status: "sent" | "accepted" | "declined" | "withdrawn";
  request_id: string;
  companion: { slug: string; display_name: string; suburb: string | null; city: string; agency: { name: string } | null } | null;
};

function GuestView() {
  return (
    <Section className="pb-24 pt-14">
      <PageTitle eyebrow="The request board" title="Let verified companions come to you">
        Post what you&rsquo;re after: city, date, time and the kind of booking. Companions see the request and your verified
        badge, never your name, and choose whether to reach out. You decide who to accept.
      </PageTitle>
      <div className="flex flex-wrap gap-3">
        <ButtonLink href="/passport">Create your passport</ButtonLink>
        <ButtonLink href="/sign-in?next=/requests" variant="outline">Sign in</ButtonLink>
      </div>
    </Section>
  );
}

export default async function Requests({ searchParams }: { searchParams: SP }) {
  if (!isConnected) return <NotConnected />;
  const sp = await searchParams;
  const me = await getMe();
  if (!me) return <GuestView />;
  if (me.role === "companion") redirect("/board");
  if (me.role !== "client") redirect("/account");

  const supabase = await createClient();
  const { data: requests } = await supabase
    .from("requests")
    .select("id, booking_type, city, area, request_date, time_window, open_to, note_draft, note_status, status, created_at")
    .eq("client_id", me.id)
    .order("created_at", { ascending: false })
    .limit(20);
  const ids = (requests ?? []).map((r) => r.id);
  const { data: interestData } = ids.length
    ? await supabase
        .from("interests")
        .select("id, status, request_id, companion:companions(slug, display_name, suburb, city, agency:agencies(name))")
        .in("request_id", ids)
        .order("created_at")
    : { data: [] };
  const interests = (interestData ?? []) as unknown as InterestRow[];
  const accepted = interests.filter((i) => i.status === "accepted").map((i) => i.id);
  const { data: convs } = accepted.length
    ? await supabase.from("conversations").select("id, interest_id").in("interest_id", accepted)
    : { data: [] };
  const convFor = new Map((convs ?? []).map((c) => [c.interest_id, c.id]));

  const verified = me.idStatus === "approved";
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Brisbane" }).format(new Date());

  return (
    <Section className="flex flex-wrap items-start gap-10 pb-24 pt-12">
      <div className="w-full"><Notice error={sp.error} ok={sp.ok} /></div>

      <Card className="min-w-0 flex-[1_1_380px]">
        <h1 className="font-display text-[40px] font-medium">Post a request</h1>
        <p className="mb-5 mt-1 text-sm leading-relaxed text-muted">Companions see the request and your verified badge. Never your name or ID.</p>
        {!verified && (
          <p className="mb-5 rounded-xl border border-gold px-4 py-3 text-sm text-gold-light">
            Your passport isn&rsquo;t verified yet. <Link href="/passport" className="underline">Check its status</Link>.
          </p>
        )}
        <form action={postRequest} className="flex flex-col gap-4">
          <fieldset disabled={!verified} className="flex flex-col gap-4 disabled:opacity-50">
            <Field label="Type of booking">
              <select name="booking_type" className={fieldCls}>
                {["Dinner date", "One hour", "Two hours", "Overnight", "Event companion"].map((t) => <option key={t}>{t}</option>)}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="City">
                <select name="city" defaultValue={me.homeCity} className={fieldCls}><option>Brisbane</option><option>Gold Coast</option></select>
              </Field>
              <Field label="Area"><input name="area" maxLength={60} placeholder="e.g. Brisbane CBD" className={fieldCls} /></Field>
              <Field label="Date"><input type="date" name="request_date" min={today} defaultValue={today} required className={fieldCls} /></Field>
              <Field label="Time"><input name="time_window" maxLength={40} required placeholder="7pm to 10pm" className={fieldCls} /></Field>
            </div>
            <Field label="Open to">
              <select name="open_to" className={fieldCls}>
                <option value="all">Independents and agencies</option>
                <option value="independents">Independents only</option>
                <option value="agencies">Agencies only</option>
              </select>
            </Field>
            <Field label="A short note (optional)" hint="Checked by our team before companions see it. No contact details.">
              <textarea name="note" rows={3} maxLength={280} className={`${fieldCls} h-auto py-3`} />
            </Field>
            <Submit>Post request</Submit>
          </fieldset>
          <p className="text-xs text-faint">No prices or budgets. Companions set their own rates on their profiles.</p>
        </form>
      </Card>

      <div className="flex min-w-0 flex-[1_1_560px] flex-col gap-5">
        <h2 className="font-display text-[40px] font-medium">My requests</h2>
        {(requests ?? []).length === 0 && <p className="text-muted">Nothing posted yet.</p>}
        {(requests ?? []).map((r) => {
          const mine = interests.filter((i) => i.request_id === r.id);
          const open = r.status === "open";
          return (
            <Card key={r.id}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="font-display text-[28px] font-semibold">{r.booking_type}, {r.request_date}</span>
                <span className="rounded-full bg-well px-3 py-1.5 text-xs text-gold-light">
                  {open ? `Open · ${mine.length} interested` : "Closed"}
                </span>
              </div>
              <p className="mb-4 mt-2 text-sm text-muted">
                {[r.area, r.city, r.time_window].filter(Boolean).join(" · ")}
                {r.note_draft && <> · note {r.note_status === "approved" ? "live" : r.note_status === "pending" ? "being checked" : "not approved"}</>}
              </p>
              <div className="flex flex-col gap-2.5">
                {mine.map((i) => (
                  <div key={i.id} className="flex flex-wrap items-center gap-3.5 rounded-2xl border border-line-strong p-3.5">
                    <div className="flex min-w-[180px] flex-1 flex-col">
                      {i.companion ? (
                        <Link href={`/companions/${i.companion.slug}`} className="font-semibold hover:text-gold">{i.companion.display_name}</Link>
                      ) : <span className="font-semibold">No longer listed</span>}
                      <span className="text-[13px] text-muted">
                        {i.companion?.agency ? `${i.companion.agency.name} (agency)` : "Independent"}
                        {i.companion?.suburb ? ` · ${i.companion.suburb}` : ""}
                      </span>
                    </div>
                    {i.status === "sent" && open && i.companion && (
                      <div className="flex gap-2">
                        <form action={respondToInterest}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="accept" value="0" /><SmallButton>Decline</SmallButton></form>
                        <form action={respondToInterest}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="accept" value="1" /><SmallButton variant="gold">Accept</SmallButton></form>
                      </div>
                    )}
                    {i.status === "accepted" && convFor.get(i.id) && (
                      <Link href={`/messages/${convFor.get(i.id)}`} className="text-sm text-gold-light">Accepted · open chat</Link>
                    )}
                    {i.status === "declined" && <span className="text-[13px] text-faint">Declined</span>}
                  </div>
                ))}
                {open && mine.length === 0 && <p className="text-sm text-faint">No one has reached out yet.</p>}
              </div>
              {open && (
                <form action={closeRequest} className="mt-4">
                  <input type="hidden" name="id" value={r.id} />
                  <button type="submit" className="text-sm text-muted hover:text-cream">Close this request</button>
                </form>
              )}
            </Card>
          );
        })}
      </div>
    </Section>
  );
}
