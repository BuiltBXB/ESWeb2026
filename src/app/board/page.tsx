import Link from "next/link";
import { NotConnected, Notice, PageTitle, SmallButton, type SP } from "@/components/forms";
import { Section, VerifiedIcon } from "@/components/ui";
import { requireMe } from "@/lib/auth";
import { createClient, isConnected } from "@/lib/supabase/server";
import { CITIES } from "@/lib/types";
import { sendInterest } from "../requests/actions";

export const metadata = { title: "Request board" };

type BoardRow = {
  id: string; booking_type: string; city: string; area: string | null; request_date: string; time_window: string;
  open_to: string; note: string | null; created_at: string; client_nickname: string;
  client_reference_count: number; already_sent: boolean;
};

function ago(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 60) return `${Math.max(mins, 1)} min ago`;
  if (mins < 1440) return `${Math.round(mins / 60)} hours ago`;
  return `${Math.round(mins / 1440)} days ago`;
}

export default async function Board({ searchParams }: { searchParams: SP }) {
  if (!isConnected) return <NotConnected />;
  const sp = await searchParams;
  const me = await requireMe(["companion"], "/board");
  const supabase = await createClient();
  const { data: profile } = await supabase.rpc("my_companion_profile").maybeSingle<{ city: string; is_published: boolean }>();
  const city = CITIES.includes(sp.city as never) ? sp.city! : profile?.city ?? me.homeCity;

  const [{ data: rows, error }, { data: left }] = await Promise.all([
    supabase.rpc("board_requests", { p_city: city }),
    supabase.rpc("interests_left_today"),
  ]);
  const requests = (rows ?? []) as BoardRow[];
  const listable = me.idStatus === "approved" && profile?.is_published;

  return (
    <>
      <Section className="flex flex-wrap items-end justify-between gap-6 pb-6 pt-12">
        <PageTitle eyebrow={city} title="Request board">
          Every client here has verified their ID with us. You choose who to reach out to; they can only message you once they accept.
        </PageTitle>
        <div className="min-w-[220px] rounded-2xl border border-line bg-panel px-6 py-5">
          <p className="text-[13px] text-muted">Interests left today</p>
          <p className="mt-1.5 font-display text-[40px] leading-none">{left ?? 0} <span className="text-xl text-faint">of 5</span></p>
        </div>
      </Section>

      <Section className="flex flex-col gap-4 pb-24">
        <Notice error={sp.error ?? error?.message} ok={sp.ok} />
        <div className="flex flex-wrap gap-2">
          {CITIES.map((c) => (
            <Link key={c} href={`/board?city=${encodeURIComponent(c)}`}
              className={`inline-flex min-h-11 items-center rounded-full border px-[18px] text-sm ${c === city ? "border-gold bg-gold text-ink" : "border-edge"}`}>
              {c}
            </Link>
          ))}
        </div>
        {!listable && (
          <p className="rounded-2xl border border-gold px-5 py-4 text-[15px] text-gold-light">
            Requests appear here once your ID is verified and your profile is published.{" "}
            <Link href="/dashboard" className="underline">Go to your dashboard</Link>.
          </p>
        )}
        {listable && requests.length === 0 && <p className="text-muted">No open requests in {city} right now.</p>}
        {requests.map((r) => (
          <div key={r.id} className="flex flex-wrap items-center gap-5 rounded-[18px] border border-line bg-panel px-6 py-5">
            <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-1.5">
              <span className="font-display text-[28px] font-semibold">{r.booking_type}</span>
              <span className="text-[15px] text-soft">{[r.area, r.city].filter(Boolean).join(", ")} · {r.request_date} · {r.time_window}</span>
              {r.note && <span className="text-sm leading-normal text-muted">{r.note}</span>}
              {r.open_to !== "all" && <span className="text-xs text-faint">Open to {r.open_to} only</span>}
            </div>
            <div className="flex flex-[0_1_220px] flex-col gap-1.5 text-[13px]">
              <span className="inline-flex items-center gap-1.5 text-gold-light"><VerifiedIcon size={14} label="Verified client" />{r.client_nickname} · verified</span>
              <span className="text-muted">
                {r.client_reference_count > 0 ? `References from ${r.client_reference_count} companion${r.client_reference_count > 1 ? "s" : ""}` : "New client, no references yet"}
              </span>
              <span className="text-faint">Posted {ago(r.created_at)}</span>
            </div>
            {r.already_sent ? (
              <span className="text-sm text-gold-light">Interest sent</span>
            ) : (
              <form action={sendInterest}>
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="city" value={city} />
                <SmallButton variant="gold">Send interest</SmallButton>
              </form>
            )}
          </div>
        ))}
      </Section>
    </>
  );
}
