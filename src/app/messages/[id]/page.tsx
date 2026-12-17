import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, NotConnected, Notice, SmallButton, fieldCls, type SP } from "@/components/forms";
import { Section } from "@/components/ui";
import { requireMe } from "@/lib/auth";
import { createClient, isConnected } from "@/lib/supabase/server";
import { blockPartner, sendMessage, vouch } from "../actions";

export const metadata = { title: "Chat" };

type Conv = { id: string; partner_name: string; partner_companion_slug: string | null; delete_after: string };

export default async function Chat({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  if (!isConnected) return <NotConnected />;
  const { id } = await params;
  const sp = await searchParams;
  const me = await requireMe(["client", "companion"], `/messages/${id}`);
  const supabase = await createClient();

  const { data: list } = await supabase.rpc("my_conversations");
  const conv = ((list ?? []) as Conv[]).find((c) => c.id === id);
  if (!conv) notFound();
  const { data: messages } = await supabase
    .from("messages")
    .select("id, sender_id, body, created_at")
    .eq("conversation_id", id)
    .order("created_at")
    .limit(500);

  const time = (iso: string) =>
    new Date(iso).toLocaleString("en-AU", { timeZone: "Australia/Brisbane", hour: "numeric", minute: "2-digit", day: "numeric", month: "short" });

  return (
    <Section className="flex flex-wrap items-start gap-8 pb-24 pt-12">
      <div className="flex min-w-0 flex-[1_1_600px] flex-col gap-4">
        <Link href="/messages" className="text-sm text-muted hover:text-cream">← All messages</Link>
        <h1 className="font-display text-5xl font-medium">
          {conv.partner_companion_slug ? <Link href={`/companions/${conv.partner_companion_slug}`} className="hover:text-gold">{conv.partner_name}</Link> : conv.partner_name}
        </h1>
        <p className="text-xs text-faint">
          Private · deleted {new Date(conv.delete_after).toLocaleDateString("en-AU", { timeZone: "Australia/Brisbane" })}. Never share bank details or pay deposits through links.
        </p>
        <Notice error={sp.error} ok={sp.ok} />
        <Card className="flex flex-col gap-3">
          {(messages ?? []).length === 0 && <p className="text-sm text-muted">Say hello. Agree the details here before you meet.</p>}
          {(messages ?? []).map((m) => {
            const mine = m.sender_id === me.id;
            return (
              <div key={m.id} className={`max-w-[80%] ${mine ? "self-end text-right" : "self-start"}`}>
                <div className={`whitespace-pre-line rounded-2xl px-4 py-3 text-[15px] leading-normal ${mine ? "bg-gold text-ink" : "bg-well"}`}>{m.body}</div>
                <span className="mt-1 block text-[11px] text-faint">{time(m.created_at)}</span>
              </div>
            );
          })}
          <form action={sendMessage} className="mt-2 flex gap-2.5">
            <input type="hidden" name="conversation" value={id} />
            <input name="body" required maxLength={2000} placeholder="Write a message" aria-label="Message" autoComplete="off" className={`${fieldCls} flex-1 rounded-full`} />
            <SmallButton variant="gold">Send</SmallButton>
          </form>
        </Card>
      </div>

      <Card className="flex min-w-0 flex-[0_1_300px] flex-col gap-4">
        <p className="font-semibold">Safety</p>
        {me.role === "companion" && (
          <form action={vouch} className="flex flex-col gap-2">
            <input type="hidden" name="conversation" value={id} />
            <p className="text-sm leading-relaxed text-muted">Had a good booking? Vouch for this client so other companions can see they&rsquo;re trusted.</p>
            <SmallButton>Vouch for {conv.partner_name}</SmallButton>
          </form>
        )}
        <form action={blockPartner} className="flex flex-col gap-2">
          <input type="hidden" name="conversation" value={id} />
          <SmallButton>Block {conv.partner_name}</SmallButton>
        </form>
        <Link href={`/report?type=message&id=${id}`} className="text-sm text-muted hover:text-cream">Report this chat</Link>
      </Card>
    </Section>
  );
}
