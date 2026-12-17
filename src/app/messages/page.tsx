import Link from "next/link";
import { NotConnected, PageTitle } from "@/components/forms";
import { Section } from "@/components/ui";
import { requireMe } from "@/lib/auth";
import { createClient, isConnected } from "@/lib/supabase/server";

export const metadata = { title: "Messages" };

type Conv = { id: string; partner_name: string; last_message: string | null; last_at: string | null; delete_after: string };

export default async function Messages() {
  if (!isConnected) return <NotConnected />;
  const me = await requireMe(["client", "companion"], "/messages");
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_conversations");
  const convs = (data ?? []) as Conv[];

  return (
    <Section className="pb-24 pt-12">
      <PageTitle eyebrow="Private" title="Messages">
        {me.role === "client"
          ? "Chats open when you accept a companion who reached out to one of your requests."
          : "Chats open when a client accepts your interest."}{" "}
        Each chat is deleted 30 days after the booking date.
      </PageTitle>
      <div className="flex flex-col">
        {convs.length === 0 && <p className="text-muted">No chats yet.</p>}
        {convs.map((c) => (
          <Link key={c.id} href={`/messages/${c.id}`} className="flex items-center gap-4 border-b border-line py-4 hover:bg-panel">
            <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-well text-sm text-gold">{c.partner_name[0]}</span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-semibold">{c.partner_name}</span>
              <span className="truncate text-sm text-muted">{c.last_message ?? "No messages yet"}</span>
            </span>
            {c.last_at && <span className="text-xs text-faint">{new Date(c.last_at).toLocaleDateString("en-AU", { timeZone: "Australia/Brisbane" })}</span>}
          </Link>
        ))}
      </div>
    </Section>
  );
}
