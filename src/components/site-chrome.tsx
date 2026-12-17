import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <Link href="/" className="font-display text-[30px] font-semibold tracking-[0.08em]">
          VELOUR
        </Link>
        <nav className="flex flex-wrap gap-7 text-sm text-soft">
          <Link href="/" className="hover:text-cream">Browse</Link>
          <Link href="/agencies" className="hover:text-cream">Agencies</Link>
          <Link href="/requests" className="hover:text-cream">Request board</Link>
          <Link href="/advertise" className="hover:text-cream">Advertise with us</Link>
        </nav>
        <div className="flex gap-3">
          <Link href="/sign-in" className="rounded-full border border-edge px-[18px] py-3 text-sm hover:border-gold">Sign in</Link>
          <Link href="/passport" className="rounded-full bg-gold px-[18px] py-3 text-sm font-semibold text-ink hover:bg-gold-light">
            Create passport
          </Link>
        </div>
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
          <Link href="/report">Report a profile</Link>
        </span>
      </div>
    </footer>
  );
}
