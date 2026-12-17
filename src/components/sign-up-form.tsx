import { signUp } from "@/app/account-actions";
import { Field, Submit, fieldCls } from "./forms";

/** Sign-up form. Clients come from /passport; companions and agencies from /advertise. */
export function SignUpForm({ kind }: { kind: "client" | "advertiser" }) {
  return (
    <form action={signUp} className="flex flex-col gap-4">
      {kind === "client" ? (
        <input type="hidden" name="role" value="client" />
      ) : (
        <Field label="I am">
          <select name="role" className={fieldCls} defaultValue="companion">
            <option value="companion">An independent companion, or a companion joining an agency</option>
            <option value="agency">An agency</option>
          </select>
        </Field>
      )}
      <Field
        label={kind === "client" ? "Nickname companions will see" : "Your name on the site"}
        hint={kind === "client" ? "Not your real name. You can change it later." : "Agencies: your contact name. You'll add the agency's name next."}
      >
        <input name="nickname" required minLength={2} maxLength={30} className={fieldCls} />
      </Field>
      <Field label="Email"><input type="email" name="email" required autoComplete="email" className={fieldCls} /></Field>
      <Field label="Password" hint="At least 10 characters.">
        <input type="password" name="password" required minLength={10} autoComplete="new-password" className={fieldCls} />
      </Field>
      <Field label="Home city">
        <select name="city" className={fieldCls}><option>Brisbane</option><option>Gold Coast</option></select>
      </Field>
      <label className="flex items-start gap-2.5 text-sm leading-relaxed text-soft">
        <input type="checkbox" name="adult" required className="mt-1 h-[18px] w-[18px] accent-gold" />
        I&rsquo;m 18 or over and agree to the terms and privacy policy.
      </label>
      <Submit>Create account</Submit>
    </form>
  );
}
