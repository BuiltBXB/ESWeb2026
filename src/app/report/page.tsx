import Link from "next/link";
import { submitReport } from "@/app/account-actions";
import { Card, Field, NotConnected, Notice, PageTitle, Submit, fieldCls, type SP } from "@/components/forms";
import { Section } from "@/components/ui";
import { getMe } from "@/lib/auth";
import { isConnected } from "@/lib/supabase/server";

export const metadata = { title: "Report a problem", robots: { index: false } };

const TYPES = ["companion", "agency", "client", "request", "message", "photo"];

export default async function Report({ searchParams }: { searchParams: SP }) {
  if (!isConnected) return <NotConnected />;
  const sp = await searchParams;
  const me = await getMe();
  const valid = TYPES.includes(sp.type ?? "") && /^[0-9a-f-]{36}$/.test(sp.id ?? "");

  return (
    <Section className="pb-24 pt-14">
      <PageTitle eyebrow="Safety" title="Report a problem">
        Reports go straight to our moderation team. If someone is in danger, call 000 first.
      </PageTitle>
      <div className="max-w-[640px]">
        <Notice error={sp.error} ok={sp.ok} />
        {valid ? (
          me ? (
            <Card className="mt-4">
              <form action={submitReport} className="flex flex-col gap-4">
                <input type="hidden" name="type" value={sp.type} />
                <input type="hidden" name="id" value={sp.id} />
                <Field label={`What's wrong with this ${sp.type}?`}>
                  <textarea name="reason" required minLength={3} maxLength={1000} rows={5} className={`${fieldCls} h-auto py-3`} />
                </Field>
                <Submit>Send report</Submit>
              </form>
            </Card>
          ) : (
            <p className="mt-4 text-muted">
              <Link href={`/sign-in?next=${encodeURIComponent(`/report?type=${sp.type}&id=${sp.id}`)}`} className="text-gold">Sign in</Link> to send a report.
            </p>
          )
        ) : (
          !sp.ok && <p className="mt-4 text-muted">Use the &ldquo;Report&rdquo; link on the profile, agency page or chat you want to report.</p>
        )}
      </div>
    </Section>
  );
}
