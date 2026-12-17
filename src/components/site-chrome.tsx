import Link from "next/link";
import { signOut } from "@/app/account-actions";
import { getMe, homeFor } from "@/lib/auth";

export async function SiteHeader() {
  const me = await getMe();
  const nav =
    me?.role === "companion"
      ? [["/dashboard", "Dashboard"], ["/board", "Request board"], ["/messages", "Messages"]]
      : me?.role === "agency"
        ? [["/my-agency", "My agency"], ["/agencies", "Agencies"]]
        : me?.role === "admin"
          ? [["/admin", "Moderation"], ["/", "Browse"]]
          : me?.role === "client"
            ? [["/", "Browse"], ["/agencies", "Agencies"], ["/requests", "My requests"], ["/messages", "Messages"]]
            : [["/", "Browse"], ["/agencies", "Agencies"], ["/requests", "Request board"], ["/advertise", "Advertise with us"]];

  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <Link href="/" className="font-display text-[30px] font-semibold tracking-[0.08em]">VELOUR</Link>
        <nav className="flex flex-wrap gap-7 text-sm text-soft">
          {nav.map(([href, label]) => <Link key={href + label} href={href} className="hover:text-cream">{label}</Link>)}
        </nav>
        {me ? (
          <div className="flex items-center gap-3">
            <Link href={homeFor(me.role)} className="rounded-full border border-edge px-[18px] py-3 text-sm hover:border-gold">{me.nickname}</Link>
            <form action={signOut}>
              <button type="submit" className="rounded-full px-3 py-3 text-sm text-muted hover:text-cream">Sign out</button>
            </form>
          </div>
        ) : (
          <div className="flex gap-3">
            <Link href="/sign-in" className="rounded-full border border-edge px-[18px] py-3 text-sm hover:border-gold">Sign in</Link>
            <Link href="/passport" className="rounded-full bg-gold px-[18px] py-3 text-sm font-semibold text-ink hover:bg-gold-light">
              Create passport
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-[1200px] flex-wrap justify-between gap-4 px-5 py-9 text-[13px] text-faint sm:px-8">
        <span>Strictly 18+. Every advertiser is ID verified.</span>
        <span className="flex gap-5 text-muted">
          <Link href="/safety">Safety</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/report">Report a problem</Link>
        </span>
      </div>
    </footer>
  );
}
