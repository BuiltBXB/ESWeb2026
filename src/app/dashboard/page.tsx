import Link from "next/link";
import { Card, Field, NotConnected, Notice, PageTitle, SmallButton, Submit, fieldCls, type SP } from "@/components/forms";
import { IdCheck } from "@/components/id-check";
import { ButtonLink, Section, formatDateRange, formatPrice } from "@/components/ui";
import { requireMe } from "@/lib/auth";
import { createClient, isConnected } from "@/lib/supabase/server";
import {
  addRate, addTour, createProfile, deletePhoto, deleteRate, deleteTour, joinAgency, leaveAgency,
  setAvailability, setPublished, updateProfile, uploadPhotos,
} from "./actions";

export const metadata = { title: "Dashboard" };

type Profile = {
  id: string; slug: string; display_name: string; city: string; suburb: string | null; agency_id: string | null;
  about_draft: string | null; about_live: string | null; about_status: string; age: number | null; languages: string[];
  visits: string | null; verified_clients_only: boolean; available_now: boolean; available_until: string | null; is_published: boolean;
};

const VISITS = ["Incall", "Outcall", "Incall and outcall"];
const h2 = "mb-4 font-display text-[30px] font-medium";

export default async function Dashboard({ searchParams }: { searchParams: SP }) {
  if (!isConnected) return <NotConnected />;
  const sp = await searchParams;
  const me = await requireMe(["companion"], "/dashboard");
  const supabase = await createClient();
  const { data: p } = await supabase.rpc("my_companion_profile").maybeSingle<Profile>();

  if (!p) {
    return (
      <Section className="flex flex-wrap items-start gap-10 pb-24 pt-12">
        <div className="min-w-0 flex-[1_1_340px]">
          <PageTitle eyebrow="Welcome" title="Create your profile">
            This is what clients see. Your profile text and photos are checked by our team before they go live.
          </PageTitle>
        </div>
        <Card className="min-w-0 flex-[1_1_520px]">
          <Notice error={sp.error} ok={sp.ok} />
          <form action={createProfile} className="mt-2 flex flex-col gap-4">
            <Field label="Display name"><input name="display_name" required minLength={2} maxLength={40} className={fieldCls} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="City"><select name="city" defaultValue={me.homeCity} className={fieldCls}><option>Brisbane</option><option>Gold Coast</option></select></Field>
              <Field label="Suburb"><input name="suburb" maxLength={60} className={fieldCls} /></Field>
              <Field label="Age"><input type="number" name="age" min={18} max={99} required className={fieldCls} /></Field>
              <Field label="Visits"><select name="visits" className={fieldCls}>{VISITS.map((v) => <option key={v}>{v}</option>)}</select></Field>
            </div>
            <Field label="About you" hint="No contact details or explicit content. Checked before it goes live.">
              <textarea name="about" rows={5} maxLength={2000} className={`${fieldCls} h-auto py-3`} />
            </Field>
            <Submit>Create profile</Submit>
          </form>
        </Card>
      </Section>
    );
  }

  const [{ data: photos }, { data: rates }, { data: tours }, { data: left }, { data: agency }] = await Promise.all([
    supabase.from("photos").select("id, storage_path, status, sort").eq("companion_id", p.id).order("sort"),
    supabase.from("rates").select("id, label, price_cents").eq("companion_id", p.id).order("sort"),
    supabase.from("tours").select("id, city, starts_on, ends_on").eq("companion_id", p.id).order("starts_on"),
    supabase.rpc("interests_left_today"),
    p.agency_id ? supabase.from("agencies").select("name, slug").eq("id", p.agency_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const signed = photos?.length
    ? (await supabase.storage.from("photos").createSignedUrls(photos.map((x) => x.storage_path), 3600)).data ?? []
    : [];
  const urlFor = new Map(signed.map((s) => [s.path, s.signedUrl]));
  const availableNow = p.available_now && (!p.available_until || new Date(p.available_until) > new Date());
  const live = p.is_published && me.idStatus === "approved";

  return (
    <>
      <Section className="flex flex-wrap items-end justify-between gap-6 pb-6 pt-12">
        <PageTitle eyebrow="Dashboard" title={`Hello, ${p.display_name}`}>
          {live ? <>Your profile is live. <Link href={`/companions/${p.slug}`} className="text-gold">View it</Link>.</>
            : p.is_published ? "Your profile goes live as soon as your ID is verified." : "Your profile is hidden. Publish it when you're ready."}
        </PageTitle>
        <form action={setAvailability} className="flex flex-wrap items-center gap-2 rounded-full border border-line bg-panel p-2 pl-5">
          <span className="text-sm">{availableNow ? "Available now" : "Not available"}</span>
          {availableNow ? (
            <button name="hours" value="0" className="min-h-11 rounded-full border border-edge px-4 text-sm">Turn off</button>
          ) : (
            <>
              <button name="hours" value="2" className="min-h-11 rounded-full bg-gold px-4 text-sm font-semibold text-ink">For 2 hours</button>
              <button name="hours" value="6" className="min-h-11 rounded-full border border-edge px-4 text-sm">For 6 hours</button>
            </>
          )}
        </form>
      </Section>

      <Section className="pb-6"><Notice error={sp.error} ok={sp.ok} /></Section>

      <Section className="grid grid-cols-[repeat(auto-fit,minmax(340px,1fr))] gap-4 pb-24">
        <div className="flex flex-col gap-4">
          <IdCheck me={me} from="/dashboard" />
          <Card>
            <h2 className={h2}>Status</h2>
            <dl className="text-[15px]">
              {[
                ["Profile", live ? "Live" : p.is_published ? "Published, waiting for ID check" : "Hidden"],
                ["About text", p.about_status === "approved" ? "Approved" : p.about_status === "pending" ? (p.about_draft ? "Being checked" : "Not written") : "Not approved, please edit"],
                ["Photos", `${photos?.filter((x) => x.status === "approved").length ?? 0} live · ${photos?.filter((x) => x.status === "pending").length ?? 0} being checked`],
                ["Interests left today", `${left ?? 0} of 5`],
                ["Agency", agency ? agency.name : "Independent"],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 border-b border-line py-2.5"><dt className="text-muted">{k}</dt><dd className="text-right">{v}</dd></div>
              ))}
            </dl>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <form action={setPublished}>
                <input type="hidden" name="publish" value={p.is_published ? "0" : "1"} />
                <SmallButton variant={p.is_published ? "outline" : "gold"}>{p.is_published ? "Hide profile" : "Publish profile"}</SmallButton>
              </form>
              <ButtonLink href="/board" variant="outline">Request board</ButtonLink>
              <ButtonLink href="/messages" variant="outline">Messages</ButtonLink>
            </div>
          </Card>

          <Card>
            <h2 className={h2}>Agency</h2>
            {agency ? (
              <>
                <p className="mb-4 text-[15px] text-soft">You&rsquo;re listed with <Link href={`/agencies/${agency.slug}`} className="text-gold">{agency.name}</Link>.</p>
                <form action={leaveAgency}><SmallButton>Leave agency</SmallButton></form>
              </>
            ) : (
              <form action={joinAgency} className="flex flex-col gap-3">
                <p className="text-sm leading-relaxed text-muted">Working with an agency? Enter the code they gave you. Only you can link your profile to an agency.</p>
                <div className="flex gap-2"><input name="code" required placeholder="Agency code" className={fieldCls} /><SmallButton>Join</SmallButton></div>
              </form>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          <Card>
            <h2 className={h2}>Profile</h2>
            {p.about_status === "pending" && p.about_draft && p.about_live && (
              <p className="mb-4 text-sm text-gold-light">Your new text is being checked. Clients still see the previous version.</p>
            )}
            <form action={updateProfile} className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Suburb"><input name="suburb" defaultValue={p.suburb ?? ""} maxLength={60} className={fieldCls} /></Field>
                <Field label="Visits"><select name="visits" defaultValue={p.visits ?? ""} className={fieldCls}>{VISITS.map((v) => <option key={v}>{v}</option>)}</select></Field>
              </div>
              <Field label="Languages" hint="Separate with commas."><input name="languages" defaultValue={p.languages.join(", ")} className={fieldCls} /></Field>
              <Field label="About you" hint="No contact details or explicit content.">
                <textarea name="about" rows={6} maxLength={2000} defaultValue={p.about_draft ?? ""} className={`${fieldCls} h-auto py-3`} />
              </Field>
              <label className="flex items-center gap-2.5 text-sm text-soft">
                <input type="checkbox" name="verified_clients_only" defaultChecked={p.verified_clients_only} className="h-[18px] w-[18px] accent-gold" />
                Show &ldquo;Sees verified clients only&rdquo; on my profile
              </label>
              <Submit>Save profile</Submit>
            </form>
          </Card>

          <Card>
            <h2 className={h2}>Photos</h2>
            <div className="mb-4 grid grid-cols-3 gap-2.5">
              {(photos ?? []).map((ph) => (
                <div key={ph.id} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={urlFor.get(ph.storage_path) ?? ""} alt="" className="aspect-square w-full rounded-xl bg-well object-cover" />
                  <span className="absolute left-1.5 top-1.5 rounded-full bg-ink/85 px-2 py-0.5 text-[11px] text-gold-light">
                    {ph.status === "approved" ? "Live" : ph.status === "pending" ? "Checking" : "Not approved"}
                  </span>
                  <form action={deletePhoto} className="absolute bottom-1.5 right-1.5">
                    <input type="hidden" name="id" value={ph.id} />
                    <button className="rounded-full bg-ink/85 px-2.5 py-1 text-[11px]" aria-label="Remove photo">Remove</button>
                  </form>
                </div>
              ))}
            </div>
            <form action={uploadPhotos} className="flex flex-col gap-3">
              <input type="file" name="photos" accept="image/*" multiple required className={`${fieldCls} py-2.5`} />
              <p className="text-xs leading-relaxed text-faint">Photos must be of you, with no explicit content and no contact details. Checked before they go live.</p>
              <SmallButton>Upload photos</SmallButton>
            </form>
          </Card>

          <Card>
            <h2 className={h2}>Rates</h2>
            {(rates ?? []).map((r) => (
              <form key={r.id} action={deleteRate} className="flex items-center justify-between border-b border-line py-2.5 text-[15px]">
                <input type="hidden" name="id" value={r.id} />
                <span>{r.label}</span>
                <span className="flex items-center gap-3">{formatPrice(r.price_cents)}<button className="text-xs text-faint hover:text-cream">Remove</button></span>
              </form>
            ))}
            <form action={addRate} className="mt-4 flex flex-wrap gap-2">
              <input name="label" required placeholder="e.g. 1 hour" maxLength={40} className={`${fieldCls} flex-[2_1_140px]`} />
              <input name="price" required inputMode="decimal" placeholder="$ amount" className={`${fieldCls} flex-[1_1_100px]`} />
              <SmallButton>Add</SmallButton>
            </form>
          </Card>

          <Card>
            <h2 className={h2}>Touring</h2>
            {(tours ?? []).map((t) => (
              <form key={t.id} action={deleteTour} className="flex items-center justify-between border-b border-line py-2.5 text-[15px]">
                <input type="hidden" name="id" value={t.id} />
                <span>{t.city}</span>
                <span className="flex items-center gap-3 text-muted">{formatDateRange(t.starts_on, t.ends_on)}<button className="text-xs text-faint hover:text-cream">Remove</button></span>
              </form>
            ))}
            <form action={addTour} className="mt-4 flex flex-col gap-2.5">
              <input name="city" required placeholder="City, e.g. Gold Coast or Sydney" maxLength={60} className={fieldCls} />
              <div className="grid grid-cols-2 gap-2.5">
                <Field label="From"><input type="date" name="starts_on" required className={fieldCls} /></Field>
                <Field label="To"><input type="date" name="ends_on" required className={fieldCls} /></Field>
              </div>
              <SmallButton>Add tour</SmallButton>
            </form>
          </Card>
        </div>
      </Section>
    </>
  );
}
