import { submitIdCheck } from "@/app/account-actions";
import type { Me } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, Field, Submit, fieldCls } from "./forms";
import { VerifiedIcon } from "./ui";

/** ID status and upload, shared by the passport, companion and agency areas. */
export async function IdCheck({ me, from }: { me: Me; from: string }) {
  if (me.idStatus === "approved") {
    return (
      <Card className="flex items-center gap-4">
        <VerifiedIcon size={32} />
        <div>
          <p className="text-lg font-semibold">You&rsquo;re verified</p>
          <p className="text-sm text-muted">Your ID has been checked. Only a badge is ever shown to others.</p>
        </div>
      </Card>
    );
  }

  const supabase = await createClient();
  const { data: latest } = await supabase
    .from("id_checks")
    .select("status, created_at")
    .eq("account_id", me.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (latest?.status === "pending") {
    return (
      <Card>
        <p className="text-lg font-semibold">Your ID is being checked</p>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          We&rsquo;ll email you when it&rsquo;s done. You can browse and set things up in the meantime.
        </p>
      </Card>
    );
  }

  return (
    <Card>
      <h2 className="font-display text-[34px] font-medium">Verify your ID</h2>
      <p className="mt-2 text-[15px] leading-relaxed text-muted">
        {latest?.status === "rejected"
          ? "We couldn't approve your last check. Please try again with clear, uncropped photos."
          : "A photo of your driver licence or passport, and a selfie so we know it's you. Stored encrypted; only our checking team can open it."}
      </p>
      <form action={submitIdCheck} className="mt-6 flex flex-col gap-4">
        <input type="hidden" name="from" value={from} />
        <Field label="Photo of your ID (licence or passport)">
          <input type="file" name="document" accept="image/*,application/pdf" required className={`${fieldCls} py-2.5`} />
        </Field>
        <Field label="A selfie, face clearly visible">
          <input type="file" name="selfie" accept="image/*" capture="user" required className={`${fieldCls} py-2.5`} />
        </Field>
        <Submit>Submit for checking</Submit>
      </form>
    </Card>
  );
}
