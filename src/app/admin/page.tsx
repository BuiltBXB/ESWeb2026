import Link from "next/link";
import { NotConnected, Notice, PageTitle, SmallButton, type SP } from "@/components/forms";
import { Section } from "@/components/ui";
import { requireMe } from "@/lib/auth";
import { createClient, isConnected } from "@/lib/supabase/server";
import { handleReport, reviewAgency, reviewId, reviewPhoto, reviewText, setSuspended } from "./actions";

export const metadata = { title: "Moderation", robots: { index: false } };

const TABS = [
  ["ids", "ID checks", "id_checks"],
  ["photos", "Photos", "photos"],
  ["text", "Profile text", "texts"],
  ["agencies", "Agencies", "agencies"],
  ["reports", "Reports", "reports"],
] as const;

function Decide({ action, id, extra, yesLabel = "Approve", noLabel = "Reject" }: {
  action: (f: FormData) => Promise<void>; id: string; extra?: Record<string, string>; yesLabel?: string; noLabel?: string;
}) {
  const hidden = (approve: string) => (
    <>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="approve" value={approve} />
      <input type="hidden" name="actioned" value={approve} />
      {extra && Object.entries(extra).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
    </>
  );
  return (
    <div className="flex gap-2">
      <form action={action}>{hidden("0")}<SmallButton>{noLabel}</SmallButton></form>
      <form action={action}>{hidden("1")}<SmallButton variant="gold">{yesLabel}</SmallButton></form>
    </div>
  );
}

const row = "flex flex-wrap items-center gap-5 border-b border-line px-5 py-5 last:border-b-0";
const when = (iso: string) => new Date(iso).toLocaleString("en-AU", { timeZone: "Australia/Brisbane", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default async function Admin({ searchParams }: { searchParams: SP }) {
  if (!isConnected) return <NotConnected />;
  const sp = await searchParams;
  await requireMe(["admin"], "/admin");
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab! : "ids";
  const supabase = await createClient();
  const { data: countRows } = await supabase.rpc("moderation_counts");
  const counts = (countRows?.[0] ?? {}) as Record<string, number>;

  let body: React.ReactNode = null;

  if (tab === "ids") {
    const { data } = await supabase
      .from("id_checks")
      .select("id, document_path, selfie_path, created_at, account:accounts!id_checks_account_id_fkey(nickname, role)")
      .eq("status", "pending")
      .order("created_at")
      .limit(30);
    const rows = (data ?? []) as unknown as { id: string; document_path: string; selfie_path: string; created_at: string; account: { nickname: string; role: string } }[];
    const signed = rows.length
      ? (await supabase.storage.from("id-documents").createSignedUrls(rows.flatMap((r) => [r.document_path, r.selfie_path]), 300)).data ?? []
      : [];
    const url = new Map(signed.map((s) => [s.path, s.signedUrl]));
    body = rows.map((r) => (
      <div key={r.id} className={row}>
        <div className="min-w-[200px] flex-1">
          <p className="font-semibold">{r.account.nickname}</p>
          <p className="text-sm capitalize text-muted">{r.account.role} · {when(r.created_at)}</p>
          <p className="mt-2 text-xs text-faint">Check: same person in both, photo ID not expired, date of birth 18+.</p>
        </div>
        <div className="flex gap-3">
          {[r.document_path, r.selfie_path].map((p, i) => (
            <a key={p} href={url.get(p) ?? "#"} target="_blank" rel="noreferrer" className="rounded-xl border border-edge px-4 py-3 text-sm hover:border-gold">
              Open {i === 0 ? "ID" : "selfie"}
            </a>
          ))}
        </div>
        <Decide action={reviewId} id={r.id} />
      </div>
    ));
  }

  if (tab === "photos") {
    const { data } = await supabase
      .from("photos")
      .select("id, storage_path, created_at, companion:companions(display_name, slug)")
      .eq("status", "pending")
      .order("created_at")
      .limit(40);
    const rows = (data ?? []) as unknown as { id: string; storage_path: string; created_at: string; companion: { display_name: string; slug: string } }[];
    const signed = rows.length ? (await supabase.storage.from("photos").createSignedUrls(rows.map((r) => r.storage_path), 600)).data ?? [] : [];
    const url = new Map(signed.map((s) => [s.path, s.signedUrl]));
    body = rows.map((r) => (
      <div key={r.id} className={row}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url.get(r.storage_path) ?? ""} alt="" className="h-32 w-32 rounded-xl bg-well object-cover" />
        <div className="min-w-[200px] flex-1">
          <p className="font-semibold">{r.companion.display_name}</p>
          <p className="text-sm text-muted">{when(r.created_at)}</p>
          <p className="mt-2 text-xs text-faint">Check: same person as their ID, no explicit content, no contact details.</p>
        </div>
        <Decide action={reviewPhoto} id={r.id} />
      </div>
    ));
  }

  if (tab === "text") {
    const { data } = await supabase.rpc("admin_pending_texts");
    const rows = (data ?? []) as { kind: string; id: string; title: string; draft: string; live: string | null; created_at: string }[];
    body = rows.map((r) => (
      <div key={r.kind + r.id} className={row}>
        <div className="min-w-[260px] flex-1">
          <p className="font-semibold">{r.title} <span className="text-sm font-normal capitalize text-muted">· {r.kind}</span></p>
          <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-soft">{r.draft}</p>
          <p className="mt-2 text-xs text-faint">Check: no contact details, no explicit content, no prices that suggest illegal services.</p>
        </div>
        <Decide action={reviewText} id={r.id} extra={{ kind: r.kind }} />
      </div>
    ));
  }

  if (tab === "agencies") {
    const { data } = await supabase.rpc("admin_pending_agencies");
    const rows = (data ?? []) as { id: string; name: string; abn: string; city: string; owner_nickname: string; owner_verified: boolean; created_at: string }[];
    body = rows.map((r) => (
      <div key={r.id} className={row}>
        <div className="min-w-[260px] flex-1">
          <p className="font-semibold">{r.name}</p>
          <p className="text-sm text-muted">{r.city} · owner {r.owner_nickname} ({r.owner_verified ? "ID verified" : "ID not yet verified"})</p>
          <p className="mt-2 text-sm">
            ABN {r.abn} ·{" "}
            <a href={`https://abr.business.gov.au/ABN/View?abn=${r.abn}`} target="_blank" rel="noreferrer" className="text-gold">Look up on ABN Lookup</a>
          </p>
        </div>
        <Decide action={reviewAgency} id={r.id} />
      </div>
    ));
  }

  if (tab === "reports") {
    const { data } = await supabase
      .from("reports")
      .select("id, target_type, target_id, reason, created_at, reporter:accounts!reports_reporter_id_fkey(nickname)")
      .eq("status", "open")
      .order("created_at")
      .limit(30);
    const rows = (data ?? []) as unknown as { id: string; target_type: string; target_id: string; reason: string; created_at: string; reporter: { nickname: string } }[];
    const details = await Promise.all(
      rows.map(async (r) => {
        const [accts, msgs] = await Promise.all([
          supabase.rpc("admin_report_accounts", { p_report: r.id }),
          r.target_type === "message" ? supabase.rpc("admin_report_messages", { p_report: r.id }) : Promise.resolve({ data: [] }),
        ]);
        return {
          accounts: (accts.data ?? []) as { label: string; account_id: string; nickname: string; is_suspended: boolean }[],
          messages: (msgs.data ?? []) as { sender: string; body: string; created_at: string }[],
        };
      }),
    );
    body = rows.map((r, i) => (
      <div key={r.id} className={`${row} items-start`}>
        <div className="min-w-[280px] flex-1">
          <p className="font-semibold capitalize">{r.target_type} reported by {r.reporter.nickname}</p>
          <p className="text-sm text-muted">{when(r.created_at)}</p>
          <p className="mt-2 text-[15px] text-soft">&ldquo;{r.reason}&rdquo;</p>
          {details[i].messages.length > 0 && (
            <div className="mt-3 max-h-60 overflow-y-auto rounded-xl border border-line p-3 text-sm">
              {details[i].messages.map((m, j) => <p key={j} className="py-1"><span className="text-gold-light">{m.sender}:</span> {m.body}</p>)}
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {details[i].accounts.filter((a) => a.label !== "Reporter").map((a) => (
              <form key={a.account_id + a.label} action={setSuspended}>
                <input type="hidden" name="account" value={a.account_id} />
                <input type="hidden" name="suspend" value={a.is_suspended ? "0" : "1"} />
                <input type="hidden" name="tab" value="reports" />
                <SmallButton>{a.is_suspended ? `Unsuspend ${a.nickname}` : `Suspend ${a.label.toLowerCase()} ${a.nickname}`}</SmallButton>
              </form>
            ))}
          </div>
        </div>
        <Decide action={handleReport} id={r.id} yesLabel="Mark actioned" noLabel="Dismiss" />
      </div>
    ));
  }

  const empty = Array.isArray(body) && body.length === 0;

  return (
    <Section className="pb-24 pt-12">
      <PageTitle eyebrow="Admin" title="Moderation">Nothing goes live until it&rsquo;s approved here.</PageTitle>
      <Notice error={sp.error} ok={sp.ok} />
      <div className="my-6 flex flex-wrap gap-2">
        {TABS.map(([key, label, countKey]) => (
          <Link key={key} href={`/admin?tab=${key}`}
            className={`inline-flex min-h-11 items-center rounded-full border px-[18px] text-sm ${tab === key ? "border-gold bg-gold text-ink" : "border-edge"}`}>
            {label} · {counts[countKey] ?? 0}
          </Link>
        ))}
      </div>
      <div className="overflow-hidden rounded-[18px] border border-line bg-panel">
        {empty ? <p className="px-5 py-8 text-muted">Nothing waiting here.</p> : body}
      </div>
      <p className="mt-5 text-[13px] leading-relaxed text-faint">
        ID documents open through links that expire after 5 minutes. Reading a reported chat is recorded in the audit log.
      </p>
    </Section>
  );
}
