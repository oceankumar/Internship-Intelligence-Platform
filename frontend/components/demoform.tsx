"use client";
import { useState } from "react";
import { Page } from "./ui";
const F = ({ label, name, type = "text", required }: { label: string; name: string; type?: string; required?: boolean }) => <div><label htmlFor={name} className="font-semibold">{label}{required && " *"}</label><input id={name} name={name} type={type} required={required} className="field" /></div>;
export function DemoForm() {
  const [sent, setSent] = useState(false);
  return (
    <Page title="Practice application" lead="A pretend form for trying the copilot. Click the InternAI icon in your toolbar, then Fill this form. Nothing you enter here is sent anywhere.">
      <form data-demo onSubmit={(e) => { e.preventDefault(); setSent(true); }} className="grid gap-7">
        <div className="grid gap-7 sm:grid-cols-2"><F label="First name" name="first_name" required /><F label="Last name" name="last_name" required /><F label="Email" name="email" type="email" required /><F label="Phone" name="phone" type="tel" /><F label="Current city" name="city" /><F label="LinkedIn profile" name="linkedin" type="url" /></div>
        <div><label htmlFor="resume" className="font-semibold">Resume *</label><input id="resume" name="resume" type="file" accept=".pdf,.docx" className="field" /></div>
        <div className="grid gap-7 sm:grid-cols-2"><F label="Current company" name="company" /><F label="School or college" name="school" /><F label="Year of graduation" name="grad" type="number" /><div><label htmlFor="notice" className="font-semibold">How soon can you join?</label><select id="notice" name="notice" className="field" defaultValue=""><option value="">Choose</option><option>Immediately</option><option>Within 15 days</option><option>30 days</option></select></div></div>
        <fieldset><legend className="font-semibold">Are you willing to work from the office?</legend><div className="mt-2 flex gap-6">{["Yes", "No"].map((o) => <label key={o} className="flex items-center gap-2"><input type="radio" name="office" value={o} />{o}</label>)}</div></fieldset>
        <F label="Expected stipend or salary" name="pay" />
        <div><label htmlFor="why" className="font-semibold">Why do you want to join us?</label><textarea id="why" name="why" rows={4} className="field mt-2" /></div>
        <button className="btn btn-ink w-fit !min-h-[48px] !px-6">Submit application</button>
        {sent && <p role="status" className="text-[17px]"><span className="hl">That worked.</span> On a real form, this is the button you press yourself.</p>}
      </form>
    </Page>
  );
}
