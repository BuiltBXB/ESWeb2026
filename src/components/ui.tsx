import Link from "next/link";
import type { CompanionCard } from "@/lib/types";

export function VerifiedIcon({ size = 18, label = "ID verified" }: { size?: number; label?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="var(--color-gold)" strokeWidth={2}
      strokeLinecap="round" strokeLinejoin="round" role="img" aria-label={label}>
      <path d="M12 2l7 4v6c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}

export function Pill({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-edge px-3 py-1.5 text-[13px] text-soft">
      {children}
    </span>
  );
}

export function ButtonLink({ href, children, variant = "gold" }: { href: string; children: React.ReactNode; variant?: "gold" | "outline" }) {
  const cls =
    variant === "gold"
      ? "bg-gold text-ink font-semibold hover:bg-gold-light"
      : "border border-edge text-cream hover:border-gold";
  return (
    <Link href={href} className={`inline-flex min-h-12 items-center justify-center rounded-full px-6 text-[15px] ${cls}`}>
      {children}
    </Link>
  );
}

function statusLabel(c: CompanionCard) {
  if (c.touringFrom) return `Touring from ${c.touringFrom}`;
  if (c.availableNow) return "Available now";
  return null;
}

export function CompanionTile({ c }: { c: CompanionCard }) {
  const status = statusLabel(c);
  return (
    <Link href={`/companions/${c.slug}`}
      className="flex flex-col overflow-hidden rounded-[18px] border border-line bg-panel transition hover:border-edge">
      <div className="relative flex aspect-[4/5] items-center justify-center bg-well text-[13px] uppercase tracking-[0.1em] text-[#a79ca4]">
        {c.photoUrl ? (
          // Signed, short-lived links: plain <img> avoids the image optimiser caching them.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={c.photoUrl} alt={c.displayName} className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          "Photo"
        )}
        {status && (
          <span className="absolute left-3.5 top-3.5 rounded-full bg-ink/85 px-2.5 py-1.5 text-[11px] tracking-[0.06em] text-gold-light">
            {status}
          </span>
        )}
      </div>
      <div className="flex flex-col gap-2 p-[18px] pb-5">
        <div className="flex items-center gap-2">
          <span className="font-display text-[26px] font-semibold">{c.displayName}</span>
          <VerifiedIcon />
        </div>
        <span className="text-sm text-muted">{c.suburb ?? c.city}</span>
        <span className="mt-1 self-start rounded-full border border-edge px-2.5 py-1 text-xs text-soft">
          {c.agency ? `Agency · ${c.agency.name}` : "Independent"}
        </span>
      </div>
    </Link>
  );
}

export function Section({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`mx-auto max-w-[1200px] px-5 sm:px-8 ${className}`}>{children}</section>;
}

export function formatPrice(cents: number) {
  return new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 }).format(cents / 100);
}

export function formatDateRange(start: string, end: string) {
  const f = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
  return start === end ? f.format(new Date(start)) : `${f.format(new Date(start))} to ${f.format(new Date(end))}`;
}
