"use client";
import { Download } from "lucide-react";
import Link from "next/link";
import { Page } from "./ui";
const RUN = [["Open the application", "On a company’s own careers page: Greenhouse, Lever, Ashby, Keka or one it has never seen."], ["Click the pen in your toolbar", "It reads the form and finds what each field is asking for."], ["Watch it fill", "Your details, links, education and resume file go in. Answers you’ve given before come back too."], ["Check it and press submit", "Anything it wasn’t sure of is listed for you. The last click is always yours."]];
const SETUP = ["Download the file below and unzip it.", "In Chrome, open chrome://extensions and turn on Developer mode, top right.", "Press Load unpacked and choose the unzipped folder.", "Pin InternAI Copilot, come back here with your resume uploaded, and click it once to connect."];
const ASK = [["Does it work on LinkedIn, Naukri and Internshala?", "Not on LinkedIn itself: their rules don’t allow tools that act on the site, and accounts can be restricted. When a job there leads to the company’s own form, it works on that form. On other job sites it fills ordinary forms, but their one-click apply buttons send the profile you keep with them."], ["What does it learn?", "Answers you type for questions it couldn’t fill. Next time a similar question comes up, it fills it. It never remembers pay, passwords or personal details such as gender or ID numbers."], ["Can it see everything I browse?", "No. It has no access to any page until you click it, and then only to that tab."], ["Why isn’t it on the Chrome Web Store?", "Not yet. Until then it installs by hand, as above."]];
export function Copilot() {
  return (
    <Page title="The auto-apply copilot" lead="A Chrome extension that fills job applications from your resume and gets better with every form. You check it, you press submit." actions={<a className="btn btn-ink" href="/internai-copilot.zip" download><Download size={16} />Download for Chrome</a>}>
      <div className="grid gap-16">
        <section><h2 className="text-[23px] font-bold tracking-[-0.02em]">How a run works</h2><ol className="mt-5 grid gap-5">{RUN.map(([a, b], i) => <li key={a} className="grid grid-cols-[2rem_1fr]"><span className="text-[18px] font-bold tabular-nums text-ink-3">{i + 1}</span><p><b className="font-semibold">{a}.</b> <span className="text-ink-2">{b}</span></p></li>)}</ol><Link href="/demo-form" className="btn btn-line mt-7">Try it on a practice form</Link></section>
        <section id="setup"><h2 className="text-[23px] font-bold tracking-[-0.02em]">Set it up in two minutes</h2><ol className="mt-5 grid gap-3">{SETUP.map((s, i) => <li key={s} className="grid grid-cols-[2rem_1fr]"><span className="font-bold tabular-nums text-ink-3">{i + 1}</span><span>{s}</span></li>)}</ol><p className="mt-5 text-ink-2">It needs Chrome, Edge or Brave on a computer.</p></section>
        <section><h2 className="text-[23px] font-bold tracking-[-0.02em]">Good to know</h2><dl className="mt-4 divide-y divide-line border-y border-line">{ASK.map(([q, a]) => <div key={q} className="py-5"><dt className="font-semibold">{q}</dt><dd className="mt-1 text-ink-2">{a}</dd></div>)}</dl></section>
      </div>
    </Page>
  );
}
