"use client";
import { useState } from "react";
import { ApiError, post } from "../lib/api";
import { ago, place, SOURCES } from "../lib/format";
import type { Verdicted } from "../lib/types";
import { Notice, Page, Spinner } from "./ui";

const SAY: Record<Verdicted["status"], [string, string]> = {
  found: ["This job is on the employer’s own board", "We found it on the hiring system the company uses, so the listing itself is real."],
  "not-found": ["We couldn’t find this job", "The link points to a real hiring system, but this posting isn’t open there now. It may have closed. Search the company’s own careers page before you share anything."],
  listing: ["This is a job site, not the employer", "Anyone can post on these. Look for the same job on the company’s own careers page."],
  short: ["This link hides where it goes", "Short links, forms and chat links can’t be checked. Ask for the job’s page on the company’s own site."],
  unknown: ["We can’t check this site", "Find the company’s careers page yourself, not through this link, and look for the job there."],
  "no-link": ["There’s no job link here", "We read the message for warning signs. Ask the sender for a link on the company’s own site."],
};
const ADVICE = [["You’re asked to pay", "Registration, training, laptop or deposit. Employers don’t charge you to apply."], ["No interview", "Nobody hires someone they’ve never spoken to."], ["An odd email address", "Gmail, or a company name with one letter changed."], ["Money for tiny tasks", "Liking videos or rating hotels, then a deposit to unlock your pay."], ["OTP, PIN or bank login", "No employer needs these, ever."], ["Pressure to decide today", "An honest employer gives you time."]];

export function JobCheck() {
  const [text, setText] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState(""), [r, setR] = useState<Verdicted | null>(null);
  const submit = async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); setError(""); setR(null); try { setR(await post<Verdicted>("verify", { text: text.slice(0, 8000) })); } catch (x) { setError(x instanceof ApiError ? x.message : "That didn't work. Try again."); } finally { setBusy(false); } };
  const bad = r && r.signs.length > 0;
  return (
    <Page title="Is this job real?" lead="Paste the job link, or the whole message it came in. We look for it on the employer’s own hiring system and read the message for scam signs.">
      <form onSubmit={submit} className="grid gap-4"><textarea aria-label="Job link or message" className="field h-40 resize-y" placeholder="https://… or the full WhatsApp, email or Telegram message" value={text} onChange={(e) => setText(e.target.value)} /><button className="btn btn-ink w-fit !min-h-[48px] !px-6" disabled={busy || text.trim().length < 8}>{busy ? <><Spinner />Checking</> : "Check it"}</button>{error && <Notice tone="bad">{error}</Notice>}</form>
      {r && <section id="verdict" className="rise mt-12 border-t border-line pt-9" aria-live="polite">
        <h2 className="text-[27px] font-bold leading-tight tracking-[-0.02em]">{bad ? <><span className="hl-miss">{r.signs.length} warning {r.signs.length === 1 ? "sign" : "signs"}</span> in this message</> : r.status === "found" ? <span className="hl">{SAY.found[0]}</span> : SAY[r.status][0]}</h2>
        {bad && <ul className="mt-5 grid gap-4">{r.signs.map((s) => <li key={s.sign}><b className="font-semibold">{s.sign}.</b> <span className="text-ink-2">{s.why}</span><span className="mt-0.5 block text-[14.5px] text-ink-3">“{s.quote}”</span></li>)}</ul>}
        <p className="mt-4 text-[17px] text-ink-2">{bad && r.status === "found" ? "The job link is real, but the message around it is suspicious. Apply only through the company’s page." : SAY[r.status][1]}</p>
        {r.job && <div className="mt-6"><p className="text-[19px] font-bold">{r.job.title}</p><p className="text-ink-2">{r.job.company}, {place(r.job)}</p><p className="mt-1 text-[14px] text-ink-3">On {SOURCES[r.job.source] || r.job.source}{r.job.posted ? `, posted ${ago(r.job.posted)}` : ""}</p><a className="btn btn-line mt-4" href={r.job.url} target="_blank" rel="noopener">Open the real posting</a></div>}
      </section>}
      <section className="mt-16"><h2 className="text-[23px] font-bold tracking-[-0.02em]">Signs of a job scam</h2><dl className="mt-4 divide-y divide-line border-y border-line">{ADVICE.map(([a, b]) => <div key={a} className="grid gap-x-6 py-3.5 sm:grid-cols-[14rem_1fr]"><dt className="font-semibold">{a}</dt><dd className="text-ink-2">{b}</dd></div>)}</dl><p className="mt-5 text-ink-2">In India, if you’ve paid or shared bank details, call 1930 or report it at cybercrime.gov.in, and tell your bank.</p></section>
    </Page>
  );
}
