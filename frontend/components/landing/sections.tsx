"use client";
import { Check, EyeOff, FileText, HardDrive, Plus, Trash2, UserX } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { number } from "../../lib/format";
import { useApi } from "../../lib/hooks";
import type { Status } from "../../lib/types";
import { clamp, ease, part, still, usePlay } from "./play";

/** Measured by us: docs/ARCHITECTURE.md says how. */
export const FILL = { seconds: 0.6, fields: 13 }, TAILOR = { seconds: 0.9 };

export function Seen({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null), [on, setOn] = useState(false);
  useEffect(() => { const el = ref.current; if (!el) return; const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setOn(true); o.disconnect(); } }, { rootMargin: "0px 0px -12% 0px" }); o.observe(el); return () => o.disconnect(); }, []);
  return <div ref={ref} className={`seen ${on ? "seen-on" : ""} ${className}`}>{children}</div>;
}
export function Title({ id, one, two, children, perch, center }: { id?: string; one: string; two: string; children?: React.ReactNode; perch: string; center?: boolean }) {
  return <Seen className={center ? "mx-auto max-w-[760px] text-center" : "max-w-[560px]"}><h2 id={id} data-perch={perch} data-x={center ? 0.62 : 0.55} className="text-[36px] font-extrabold leading-[1.06] tracking-[-0.035em] sm:text-[52px]">{one} <span className="hl hl-seen">{two}</span></h2>{children && <div className={`mt-5 text-[18px] text-ink-2 ${center ? "mx-auto max-w-[52ch]" : ""}`}>{children}</div>}</Seen>;
}
const Wrap = ({ id, children, className = "" }: { id?: string; children: React.ReactNode; className?: string }) => <section id={id} className={`mx-auto max-w-[1240px] scroll-mt-20 px-5 pt-32 sm:px-8 sm:pt-44 ${className}`}>{children}</section>;
const typed = (s: string, p: number) => s.slice(0, Math.round(s.length * clamp(p)));

const ASKS = [["Full name", "Ananya Bose"], ["Email", "ananya@example.com"], ["Phone", "90000 45678"], ["City", "Kolkata"], ["College", "Eastern Institute"], ["Graduation year", "2027"], ["LinkedIn", "linkedin.com/in/ananya"], ["Can you join in January?", "Yes"]];
export function CopilotScene() {
  const ref = useRef<HTMLDivElement>(null), t = usePlay(ref, 9000), n = ASKS.filter((_, i) => t > 1500 + i * 420).length;
  return (
    <Wrap id="apply"><Title center perch="copilot" one="It fills the form." two="You press submit."><p>Click it on any company’s application page. It reads what each field asks for, fills it from your resume, and remembers the answers you add.</p><Link href="/copilot" className="btn btn-ink mt-7 !min-h-[50px]">Get the Chrome extension</Link></Title>
      <div ref={ref} data-perch="copilot-demo" data-x="0.06" aria-hidden className="mt-14 grid gap-5 rounded-3xl bg-near p-5 text-[#141618] sm:p-9 md:grid-cols-[1.7fr_1fr]">
        <div className="rounded-xl bg-white p-6 sm:p-8"><p className="text-[21px] font-bold">Apply: Data Analyst Intern</p><p className="text-[14px] text-[#5b6168]">Sundar Foods, careers page</p><div className="mt-5 grid gap-4 sm:grid-cols-2">{ASKS.map(([l, v], i) => { const p = part(t, 1500 + i * 420, 1850 + i * 420); return <div key={l}><p className="text-[13.5px] text-[#494e53]">{l}</p><p className={`mt-1 h-10 truncate rounded-md border px-3 leading-10 ${p > 0 ? "border-[#141618]" : "border-[#d3d7d0]"}`} style={{ boxShadow: p >= 1 ? "inset 0 -4px 0 #e5fd4f" : undefined }}>{typed(v, p)}</p></div>; })}</div></div>
        <div className="flex flex-col rounded-xl bg-white p-6"><p className="font-extrabold">Intern<span className="bg-[#e5fd4f] px-0.5">AI</span></p><p className="mt-6 text-[56px] font-extrabold leading-none tabular-nums tracking-tight">{n}</p><p className="text-[#494e53]">of {ASKS.length} filled</p><div className="mt-5 flex gap-1.5">{ASKS.map(([l], i) => <span key={l} className={`h-2.5 flex-1 rounded-full transition-colors ${i < n ? "bg-[#141618]" : "bg-[#e9ebe7]"}`} />)}</div><p className={`mt-6 flex items-center gap-2 text-[14.5px] transition-opacity ${t > 3700 ? "" : "opacity-0"}`}><Check size={16} />Ananya_Bose.docx attached</p><p className={`mt-auto pt-6 font-semibold transition-opacity ${n === ASKS.length ? "" : "opacity-0"}`}>Ready. Check it, then submit.</p></div>
      </div>
    </Wrap>
  );
}

export function Band({ value, digits, unit, children, perch }: { value: number; digits: number; unit: string; children: React.ReactNode; perch: string }) {
  const ref = useRef<HTMLDivElement>(null), t = usePlay(ref, 1100, false);
  return <section ref={ref} className="mx-auto flex max-w-[1240px] flex-wrap items-end justify-center gap-x-7 gap-y-2 px-5 pt-32 sm:pt-44"><p data-perch={perch} data-x="0.12" className="text-[104px] font-extrabold leading-[0.8] tracking-[-0.06em] sm:text-[168px]">{(value * ease(part(t, 0, 1000))).toFixed(digits)}<span className="text-[0.55em]"> {unit}</span></p><p className="pb-1 text-[21px] leading-snug text-ink-2 sm:text-[25px]">{children}</p></section>;
}

const Bar = ({ w, on }: { w: string; on?: boolean }) => <span className={`block h-2 rounded-full ${on ? "bg-mark" : "bg-line-2"}`} style={{ width: w }} />;
export function StartScene() {
  const ref = useRef<HTMLDivElement>(null), t = usePlay(ref, 7000), notes = ["your degree", "a project you made", "tools you know"];
  return (
    <Wrap><Title perch="begin" one="Bring your resume." two="Or build your first." />
      <div className="mt-14 grid gap-14 lg:grid-cols-2 lg:gap-10">
        <Seen><div data-perch="design" data-x="0.8" aria-hidden className="grid h-[320px] place-items-center rounded-3xl bg-sunk"><div className="grid w-[230px] grid-cols-[70px_1fr] overflow-hidden rounded-lg border border-line-2 bg-sheet"><div className="grid content-start gap-2 bg-[#27406e] p-3"><span className="size-9 rounded-full bg-[#cfe1ff]" /><span className="mt-2 h-1.5 w-10 rounded bg-[#8fb0f0]" /><span className="h-1.5 w-8 rounded bg-[#8fb0f0]" /><span className="h-1.5 w-10 rounded bg-[#8fb0f0]" /></div><div className="grid gap-2.5 p-4"><span className="h-3 w-24 rounded bg-ink" /><Bar w="60%" /><Bar w="100%" on /><Bar w="85%" /><Bar w="92%" on /><Bar w="70%" /><Bar w="96%" /><Bar w="50%" on /><Bar w="80%" /></div></div></div>
          <h3 className="mt-6 text-[25px] font-bold tracking-[-0.02em]">Your Word file keeps its design</h3><p className="mt-2 text-[17px] text-ink-2">Columns, colours, fonts and photo stay put. Only the words change. A PDF works too, and comes back as a clean Word file.</p><Link href="/start" className="btn btn-line mt-5">Upload my resume</Link></Seen>
        <Seen><div ref={ref} data-perch="builder" data-x="0.18" aria-hidden className="grid h-[320px] grid-cols-[1fr_1fr] items-center gap-6 rounded-3xl bg-mark-soft px-6 text-ink sm:px-10"><div className="grid gap-3">{notes.map((n, i) => <p key={n} className="rounded-lg bg-sheet px-3.5 py-2.5 text-[14.5px] font-medium transition-all duration-500" style={{ opacity: t > 400 + i * 500 ? 1 : 0.25, transform: `translateX(${t > 2200 + i * 350 ? 10 : 0}px)` }}>{n}</p>)}</div><div className="grid gap-2.5 rounded-lg border border-line-2 bg-sheet p-4"><span className="h-3 w-20 rounded bg-ink" />{["70%", "100%", "90%", "60%", "95%", "85%"].map((w, i) => <span key={i} className="block h-2 rounded-full bg-line-2 transition-all duration-500" style={{ width: t > 2600 + i * 330 ? w : "0%" }} />)}<span className={`mt-1 w-fit rounded-full border border-ink px-2.5 py-0.5 text-[12.5px] font-semibold transition-all ${t > 5000 ? "" : "scale-90 opacity-0"}`}>Easy to read</span></div></div>
          <h3 className="mt-6 text-[25px] font-bold tracking-[-0.02em]">No resume? Five questions</h3><p className="mt-2 text-[17px] text-ink-2">Type rough notes about what you studied and made. We tidy them into a resume you can download, and never add anything you didn’t say.</p><Link href="/builder" className="btn btn-line mt-5">Build my resume</Link></Seen>
      </div>
    </Wrap>
  );
}

const SWAPS: [string, string, string][] = [["Responsible for handling", "Handled", " 40 customer calls a day at the help desk"], ["Was involved in planning", "Planned", " the college tech fest for 600 people"], ["Made reports in", "Made reports in", " Excel and SQL for the sales team"]];
export function TailorScene() {
  const ref = useRef<HTMLDivElement>(null), t = usePlay(ref, 8500);
  return (
    <Wrap id="tailor"><Title center perch="tailor" one="Same experience." two="Better words for this job."><p>Pick a job and your resume is reworded for it, line by line. Every edit is yours to keep or dismiss, and nothing is ever made up.</p><Link href="/tailor" className="btn btn-ink mt-7 !min-h-[50px]">Tailor my resume</Link></Title>
      <div ref={ref} data-perch="tailor-demo" data-x="0.94" aria-hidden className="mt-14 rounded-3xl bg-mark-soft p-5 sm:p-10"><div className="mx-auto max-w-[760px] rounded-xl bg-sheet p-6 sm:p-9"><p className="flex flex-wrap items-center gap-2 text-[14.5px] text-ink-2">For <b className="text-ink">Operations Trainee</b> asks for {["SQL", "Excel", "Planning"].map((s) => <span key={s} className="hl">{s}</span>)}</p><p className="mt-5 text-[24px] font-bold">Rahul Sethi</p><p className="mt-4 border-b border-line-2 pb-1 text-[13.5px] font-bold">Experience</p>
        {SWAPS.map(([out, into, rest], i) => { const p = part(t, 900 + i * 1500, 1900 + i * 1500), changed = out !== into; return <div key={i} className="mt-4 flex items-start justify-between gap-4 text-[16px] leading-relaxed"><p>{changed && p > 0 ? <><del className="text-miss">{out}</del> <span className="hl">{typed(into, p)}</span></> : out}{changed ? rest : <> {["Excel", " and ", "SQL"].map((w) => w.trim().length > 3 || w === "SQL" ? <span key={w} className={p > 0 ? "hl" : ""}>{w}</span> : w)} for the sales team</>}</p><span className={`grid size-6 shrink-0 place-items-center rounded-full bg-ink text-paper transition-transform duration-300 ${p >= 1 ? "" : "scale-0"}`}><Check size={13} /></span></div>; })}
        <p className={`mt-7 flex items-center gap-2 text-[14.5px] font-semibold transition-opacity ${t > 5600 ? "" : "opacity-0"}`}><FileText size={16} />Rahul_Sethi_Operations.docx, design kept</p></div></div>
    </Wrap>
  );
}

/** Every dot is a job. They gather into rows: strong fits first. */
function Dots() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return; const g = c.getContext("2d")!; let raf = 0, begun = 0, seen = false; const N = 620, calm = still();
    const rnd = (i: number, k: number) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
    const draw = (now: number) => {
      const w = c.clientWidth, h = c.clientHeight, dpr = Math.min(devicePixelRatio, 2); if (c.width !== w * dpr) { c.width = w * dpr; c.height = h * dpr; } g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
      if (!begun) begun = now; const t = calm ? 9e9 : (now - begun) % 9500, css = getComputedStyle(c), gap = w < 420 ? 9 : 11, per = Math.floor((w - 20) / gap);
      const groups: [number, number, string][] = [[0, 40, css.getPropertyValue("--mark")], [40, 150, css.getPropertyValue("--near")], [150, N, css.getPropertyValue("--line-2")]]; let y = 34;
      groups.forEach(([a, b, colour], k) => { for (let i = a; i < b; i++) { const p = ease(part(t, 1500 + rnd(i, 3) * 1300 + k * 350, 3200 + rnd(i, 3) * 1300 + k * 350)) * (calm ? 1 : 1 - ease(part(t, 8700, 9500))), j = i - a, tx = 10 + (j % per) * gap + 3, ty = y + Math.floor(j / per) * gap, sx = rnd(i, 1) * w, sy = rnd(i, 2) * h; g.beginPath(); g.arc(sx + (tx - sx) * p, sy + (ty - sy) * p, k ? 3 : 3.8, 0, 7); g.fillStyle = colour; g.fill(); if (k < 2) { g.strokeStyle = "rgba(20,22,24,.35)"; g.lineWidth = 0.7; g.stroke(); } }
        const shown = calm ? 1 : part(t, 3600 + k * 350, 4200 + k * 350) * (1 - part(t, 8600, 8900)); g.globalAlpha = shown; g.fillStyle = css.getPropertyValue("--ink"); g.font = `600 14px ${css.fontFamily}`; g.fillText(["Strong matches", "Good matches", "Not for you"][k], 10, y - 14); g.globalAlpha = 1; y += Math.ceil((b - a) / per) * gap + 44; });
      if (seen && !calm) raf = requestAnimationFrame(draw);
    };
    const o = new IntersectionObserver(([e]) => { seen = e.isIntersecting; cancelAnimationFrame(raf); if (seen) raf = requestAnimationFrame(draw); }); o.observe(c); return () => { o.disconnect(); cancelAnimationFrame(raf); };
  }, []);
  return <canvas ref={ref} className="h-[400px] w-full" />;
}
export function JobsScene() {
  const { data } = useApi<Status>("status");
  return <Wrap id="jobs"><div className="grid items-center gap-12 rounded-3xl bg-sunk p-6 sm:p-12 lg:grid-cols-[0.8fr_1fr]"><Title perch="jobs" one={data ? `${number(data.jobs)} open jobs.` : "Every open job."} two="Yours come first."><p>Read straight from employers’ own hiring pages. Each one shows what you have, what’s close and what’s missing, with a score out of 100.</p><Link href="/start" className="btn btn-ink mt-7 !min-h-[50px]">Find my matches</Link></Title><div data-perch="jobs-demo" data-x="0.85" aria-hidden className="rounded-xl bg-sheet p-4"><Dots /></div></div></Wrap>;
}

const FIXES: [string, string, string][] = [["Responsible for writing", "Wrote", " the weekly newsletter for 900 readers"], ["Worked on designing", "Designed", " posters for 6 events"]];
export function AtsScene() {
  const ref = useRef<HTMLDivElement>(null), t = usePlay(ref, 7500), s = Math.round(68 + 9 * part(t, 1500, 2300) + 11 * part(t, 3400, 4200));
  return (
    <Wrap id="ats"><Title center perch="ats" one="See your ATS score." two="Then fix it in a click."><p>We show what hiring software reads from your resume, score it out of 100, and list every fix with the score you’d reach.</p><Link href="/ats" className="btn btn-ink mt-7 !min-h-[50px]">Check my score</Link></Title>
      <div ref={ref} data-perch="ats-demo" data-x="0.1" aria-hidden className="mt-14 rounded-3xl bg-near p-5 text-[#141618] sm:p-10"><div className="mx-auto grid max-w-[760px] gap-7 rounded-xl bg-white p-6 sm:p-9"><p className="flex items-end gap-4"><span className="text-[72px] font-extrabold leading-[0.85] tracking-tight tabular-nums"><span className={s > 80 ? "bg-[#e5fd4f]" : ""}>{s}</span></span><span className="text-[17px] text-[#494e53]">out of 100<br /><b className="text-[#141618]">Grade {s >= 85 ? "A" : s >= 70 ? "B" : "C"}</b></span></p>
        {FIXES.map(([out, into, rest], i) => { const p = part(t, 1500 + i * 1900, 2300 + i * 1900); return <div key={i} className="flex items-center justify-between gap-4 border-t border-[#e9ebe7] pt-5 text-[16px]"><p>{p > 0 ? <><del className="text-[#c92a16]">{out}</del> <span className="rounded-sm bg-[#e5fd4f] px-1">{typed(into, p)}</span></> : out}{rest}</p><span className={`shrink-0 rounded-full border px-4 py-1.5 text-[14px] font-semibold transition-colors ${p > 0 ? "border-[#141618] bg-[#141618] text-white" : "border-[#d3d7d0]"}`}>{p > 0 ? "Fixed" : "Fix"}</span></div>; })}</div></div>
    </Wrap>
  );
}

const SENT = [["Data Analyst Intern", "Sundar Foods", "Interviewing"], ["Business Analyst", "Kite Rail", "Applied"], ["Research Trainee", "Alder Labs", "Applied"]];
export function TrackerScene() {
  const ref = useRef<HTMLDivElement>(null), t = usePlay(ref, 6000);
  return <Wrap id="tracker"><div className="grid items-center gap-12 rounded-3xl bg-mark-soft p-6 sm:p-12 lg:grid-cols-[0.8fr_1fr]"><Title perch="tracker" one="When they call," two="know what they read."><p>Each tailored resume is saved with the job you made it for, next to its stage, notes and follow-up date.</p><Link href="/tracker" className="btn btn-line mt-7">Open the tracker</Link></Title><div ref={ref} data-perch="tracker-demo" data-x="0.2" aria-hidden className="divide-y divide-line rounded-xl bg-sheet px-6 py-3">{SENT.map(([a, b, c], i) => <div key={a} className="flex items-center justify-between gap-4 py-5 transition-opacity duration-500" style={{ opacity: t > 300 + i * 600 ? 1 : 0.2 }}><div><p className="font-semibold">{a}</p><p className="text-[14px] text-ink-3">{b}, Ananya_{b.split(" ")[0]}.docx</p></div><span className={`rounded-full px-3 py-1 text-[13.5px] font-semibold transition-all duration-300 ${t > 1500 + i * 700 ? (i ? "bg-sunk" : "bg-mark text-[var(--on-mark)]") : "scale-75 opacity-0"}`}>{c}</span></div>)}</div></div></Wrap>;
}

const SAFE = [[UserX, "No account", "Open it and use it. There’s nothing to sign up for."], [HardDrive, "Kept in your browser", "Your resume and tracker live on your device, not our server."], [EyeOff, "Not used for training", "Nobody’s AI learns from your resume here."], [Trash2, "Gone when you say", "One button clears everything."]] as const;
export function PrivacyScene() {
  return <Wrap><Title center perch="privacy" one="Your resume" two="stays yours." /><div className="mt-14 grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:grid-cols-4">{SAFE.map(([Icon, a, b]) => <Seen key={a}><div className="border-t-2 border-ink pt-5"><Icon size={24} strokeWidth={1.8} /><h3 className="mt-4 text-[19px] font-bold">{a}</h3><p className="mt-1.5 text-ink-2">{b}</p></div></Seen>)}</div><p className="mt-9 text-center"><Link href="/privacy" className="btn btn-line">Read the details</Link></p></Wrap>;
}

const PEOPLE = [["A first resume", "College projects, no job yet", "made a app for canteen orders, 200 students use it", "Built an app for canteen orders used by 200 students"], ["A change of field", "From teaching to operations", "Was responsible for organising exams for 14 classes", "Organised exams for 14 classes"]];
export function WordsScene() {
  return <Wrap id="before-after"><Title center perch="words" one="You did the work." two="Say it well."><p>First job, new field or fifth application today: the facts stay yours, and the wording gets out of the way.</p></Title><div className="mx-auto mt-14 grid max-w-[980px] gap-10 md:grid-cols-2">{PEOPLE.map(([a, b, x, y], i) => <Seen key={a}><div data-perch={i ? "words-b" : "words-a"} data-x="0.88"><p className="text-[21px] font-bold">{a}</p><p className="text-ink-3">{b}</p><p className="mt-5 text-[17px] text-ink-2 line-through decoration-miss decoration-[1.5px]">{x}</p><p className="mt-3 text-[19px] font-semibold leading-snug"><span className="hl hl-seen">{y}</span></p></div></Seen>)}</div></Wrap>;
}

const FAQ = [["What is InternAI?", "A free tool that finds internships and jobs that fit your resume, rewords the resume for each one, and helps you fill the application."], ["Can it apply for me?", "It fills the form for you. You check it and press submit yourself, so nothing goes out that you haven’t seen."], ["Does it work on LinkedIn, Naukri and Internshala?", "The extension stays off LinkedIn, because LinkedIn doesn’t allow tools that act on its pages. When a job there opens the company’s own form, it works on that."], ["Will it make things up?", "No. It rewords what’s in your resume. A skill you don’t have is only added if you say you have it."], ["Does my resume keep its design?", "Yes, if you upload a Word file. Only the words change. A PDF comes back as a clean Word file or a new PDF."], ["Can I make a resume with no experience?", "Yes. The builder asks what you studied and made, and turns rough notes into a first draft."], ["What does the score mean?", "How well your resume fits a job, or how easily hiring software can read it, out of 100. It doesn’t predict whether you’ll be hired."], ["Where do the jobs come from?", "Employers’ own hiring pages and a few public job feeds, refreshed every six hours, plus a live search while you wait."], ["Is it free?", "Yes. There’s no sign-up and no paid plan."], ["Is my resume private?", "It’s read in memory and sent back to your browser. We don’t store it."]];
export function FaqScene() {
  const Col = ({ items }: { items: string[][] }) => <div className="divide-y divide-line border-y border-line">{items.map(([q, a]) => <details key={q} className="group"><summary className="flex min-h-[64px] items-center justify-between gap-4 py-3 text-[17px] font-semibold">{q}<span className="grid size-8 shrink-0 place-items-center rounded-full border border-line-2 transition-transform duration-300 group-open:rotate-45"><Plus size={16} /></span></summary><p className="pb-6 pr-12 text-ink-2">{a}</p></details>)}</div>;
  return <Wrap id="faq"><Title center perch="faq" one="Questions," two="answered." /><div className="mt-14 grid gap-x-12 max-lg:[&>div+div]:border-t-0 lg:grid-cols-2"><div data-perch="faq-list" data-x="0.96"><Col items={FAQ.slice(0, 5)} /></div><Col items={FAQ.slice(5)} /></div></Wrap>;
}
export function Closing() {
  return <Wrap className="text-center"><Title center perch="closing" one="The right job is in there." two="Let’s find it." /><div className="mt-24 flex flex-wrap justify-center gap-3"><Link data-perch="closing-cta" data-x="0.5" href="/start" className="btn btn-ink !min-h-[58px] !px-8 !text-[17px]">Get started</Link><Link href="/copilot" className="btn btn-line !min-h-[58px] !px-8 !text-[17px]">Get the Chrome extension</Link></div></Wrap>;
}
