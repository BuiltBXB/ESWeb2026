import Link from "next/link";
import { redirect } from "next/navigation";
import { signIn } from "@/app/account-actions";
import { Card, Field, NotConnected, Notice, PageTitle, Submit, fieldCls, type SP } from "@/components/forms";
import { Section } from "@/components/ui";
import { getMe, homeFor } from "@/lib/auth";
import { isConnected } from "@/lib/supabase/server";

export const metadata = { title: "Sign in" };

export default async function SignIn({ searchParams }: { searchParams: SP }) {
  if (!isConnected) return <NotConnected />;
  const sp = await searchParams;
  const me = await getMe();
  const next = sp.next && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : "";
  if (me) redirect(next || homeFor(me.role));

  return (
    <Section className="flex flex-wrap gap-14 pb-24 pt-14">
      <div className="min-w-0 flex-[1_1_340px]">
        <PageTitle eyebrow="Welcome back" title="Sign in">
          Clients, companions and agencies all sign in here.
        </PageTitle>
        <p className="text-[15px] text-muted">
          New here? <Link href="/passport" className="text-gold">Create a Client Passport</Link> or{" "}
          <Link href="/advertise" className="text-gold">start advertising</Link>.
        </p>
      </div>
      <Card className="min-w-0 flex-[1_1_460px]">
        <form action={signIn} className="flex flex-col gap-4">
          <Notice error={sp.error} ok={sp.ok} />
          <input type="hidden" name="next" value={next} />
          <Field label="Email"><input type="email" name="email" required autoComplete="email" className={fieldCls} /></Field>
          <Field label="Password"><input type="password" name="password" required autoComplete="current-password" className={fieldCls} /></Field>
          <Submit>Sign in</Submit>
        </form>
      </Card>
    </Section>
  );
}
