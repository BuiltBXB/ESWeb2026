import Link from "next/link";
import { Section } from "./ui";

export const fieldCls =
  "h-12 w-full rounded-xl border border-line-strong bg-ink px-3.5 text-[15px] text-cream placeholder:text-faint focus:border-gold focus:outline-none";
export const labelCls = "flex flex-col gap-2 text-[13px] text-muted";

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className={labelCls}>
      {label}
      {children}
      {hint && <span className="text-xs text-faint">{hint}</span>}
    </label>
  );
}

export function Submit({ children, variant = "gold", className = "" }: { children: React.ReactNode; variant?: "gold" | "outline"; className?: string }) {
  const cls =
    variant === "gold"
      ? "bg-gold font-semibold text-ink hover:bg-gold-light"
      : "border border-edge text-cream hover:border-gold";
  return (
    <button type="submit" className={`min-h-12 rounded-full px-6 text-[15px] ${cls} ${className}`}>
      {children}
    </button>
  );
}

export function SmallButton({ children, variant = "outline" }: { children: React.ReactNode; variant?: "gold" | "outline" }) {
  const cls = variant === "gold" ? "bg-gold font-semibold text-ink hover:bg-gold-light" : "border border-edge text-cream hover:border-gold";
  return <button type="submit" className={`min-h-11 rounded-full px-4 text-sm ${cls}`}>{children}</button>;
}

/** Shows ?error= or ?ok= messages that server actions send back. */
export function Notice({ error, ok }: { error?: string; ok?: string }) {
  if (!error && !ok) return null;
  return (
    <p role={error ? "alert" : "status"}
      className={`rounded-2xl border px-5 py-4 text-[15px] ${error ? "border-[#c96b6b] text-[#f0c4c4]" : "border-gold text-gold-light"}`}>
      {error ?? ok}
    </p>
  );
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-[20px] border border-line bg-panel p-6 sm:p-7 ${className}`}>{children}</div>;
}

export function PageTitle({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-8">
      {eyebrow && <p className="eyebrow mb-3">{eyebrow}</p>}
      <h1 className="font-display text-5xl font-medium leading-none sm:text-[56px]">{title}</h1>
      {children && <div className="mt-4 max-w-[640px] leading-relaxed text-muted">{children}</div>}
    </div>
  );
}

export function NotConnected() {
  return (
    <Section className="py-32">
      <p className="eyebrow mb-4">Preview mode</p>
      <h1 className="font-display text-5xl font-medium">This page needs the database</h1>
      <p className="mt-5 max-w-[520px] text-muted">
        Sign-in and accounts work once the Supabase keys are added to the site&rsquo;s settings.
      </p>
      <Link href="/" className="mt-8 inline-block text-gold">Back to browsing</Link>
    </Section>
  );
}

export type SP = Promise<Record<string, string | undefined>>;
