"use client";
import { ArrowRight, Check, FileText, Globe } from "lucide-react";
import Link from "next/link";
import { type RefObject, useEffect, useState } from "react";
import { number } from "../../lib/format";
import { useApi } from "../../lib/hooks";
import type { Status } from "../../lib/types";
import { HERO } from "./mark";
import { part, stage, still } from "./play";

const CHIPS = ["React", "TypeScript", "REST APIs"];
const LINES: [string, string, string][] = [["", "Responsible for building", "Built"], ["Wrote the API ", "in order to load", "to load"]];
const REST = [" the course player in React and TypeScript", " lessons 60% faster, using REST APIs"];
const FIELDS = [["Full name", "Ishaan Verma"], ["Email", "ishaan@example.com"], ["Phone", "90000 12345"], ["Notice period", "Immediately"], ["Years of React", "1"]];
const typed = (s: string, p: number) => s.slice(0, Math.round(s.length * p));

export function Hero({ ref }: { ref: RefObject<HTMLElement | null> }) {
  const { data } = useApi<Status>("status"), [t, setT] = useState(0);
  useEffect(() => {
    if (still()) { stage.t = HERO - 1; setT(HERO - 1); return; }
    stage.start = performance.now(); let raf = 0, drawn = 0;
    const tick = (now: number) => { raf = requestAnimationFrame(tick); if (document.hidden) return; stage.t = (now - stage.start) % HERO; if (now - drawn > 55) { drawn = now; setT(stage.t); } };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, []);
  const act = t < 3700 ? 0 : t < 9700 ? 1 : 2, score = Math.round(64 + 27 * part(t, 4800, 8300)), a = [part(t, 4700, 6000), part(t, 6500, 7800)];
  const word = (i: number, big: string, small: string) => <div className={`transition-colors duration-500 ${act === i ? "text-ink" : "text-[var(--faint)]"}`}><p className="text-[10.4vw] font-extrabold leading-[0.95] tracking-[-0.05em] sm:text-[72px] xl:text-[84px]">{big}</p><p className={`mt-1 text-[17px] font-semibold max-lg:hidden ${act === i ? "" : "text-ink-3"}`}>{small}</p></div>;
  const pane = (i: number) => `lg:block ${act === i ? "" : "max-lg:hidden"}`;
  return (
    <section ref={ref} className="mx-auto max-w-[1240px] px-5 pt-8 sm:px-8 lg:pt-14">
      <h1 className="sr-only">Find your best-fit jobs, tailor your resume to each one, and fill the application</h1>
      <div aria-hidden className="grid grid-cols-3 gap-x-4 lg:grid-cols-[0.82fr_1.15fr_1fr] lg:gap-x-12">{word(0, "Find.", "the jobs that fit you")}{word(1, "Tailor.", "your own resume to one")}{word(2, "Fill.", "the application")}</div>
      <p className="mt-3 text-[17px] font-semibold lg:hidden" aria-hidden>{["The jobs that fit you", "Your own resume, for this job", "The whole application"][act]}</p>
      <div aria-hidden className="mt-12 grid min-h-[372px] items-start gap-12 lg:mt-14 lg:grid-cols-[0.82fr_1.15fr_1fr]">
        <div className={pane(0)}>
          <p className="mb-2 inline-block text-[13.5px] font-semibold"><span className="hl">Best fit</span></p>
          <div data-spot="card" className="relative rounded-xl border border-line-2 bg-sheet p-5 before:absolute before:inset-x-3 before:-bottom-2 before:-z-10 before:h-6 before:rounded-b-xl before:border before:border-line-2 before:bg-sheet after:absolute after:inset-x-6 after:-bottom-4 after:-z-20 after:h-6 after:rounded-b-xl after:border after:border-line after:bg-sheet">
            <p className="font-semibold">Nimbu Learning</p><p className="text-[14px] text-ink-3">Bengaluru, hybrid</p><p className="mt-4 text-[21px] font-bold leading-tight">Frontend Intern</p><p className="mt-1 text-ink-2">₹30k / month</p>
            <div className="mt-5 flex flex-wrap gap-2">{CHIPS.map((c, i) => <span key={c} data-spot={`chip-${i}`} className={`rounded-full border px-3 py-1 text-[14px] font-medium transition-all duration-300 ${t > 1600 + i * 700 ? "border-transparent bg-mark text-[var(--on-mark)]" : "border-line-2"}`}>{c}</span>)}</div>
          </div>
        </div>
        <div className={pane(1)}>
          <p className="mb-2 flex items-center gap-1.5 text-[13.5px] font-semibold"><FileText size={14} />Ishaan Verma.docx</p>
          <div data-spot="sheet" className="rounded-xl border border-line-2 bg-sheet p-6">
            <div className="flex items-start justify-between gap-4"><div><p className="text-[23px] font-bold leading-tight">Ishaan Verma</p><p className="text-[14px] text-ink-3">Computer science, Pune</p></div><div data-spot="score" className="rounded-lg bg-sunk px-3.5 py-2 text-center"><p className="text-[12.5px] text-ink-3">ATS score</p><p className="text-[27px] font-extrabold leading-none tabular-nums"><span className={score > 77 ? "hl" : ""}>{score}</span></p></div></div>
            <p className="mt-5 border-b border-line-2 pb-1 text-[13px] font-bold">Experience</p><p className="mt-2 text-[14.5px] font-semibold">Web Intern, Tara Studio</p>
            {LINES.map(([lead, out, into], i) => <p key={i} data-spot={`line-${i}`} className="mt-2.5 min-h-[3.2em] text-[14.5px] leading-relaxed">{lead}{a[i] > 0 ? <><del className="text-miss">{out}</del> <span className="hl">{typed(into, a[i] * 1.6) || " "}</span></> : out}{REST[i]}</p>)}
            <p className={`mt-3 inline-flex items-center gap-1.5 rounded-full border border-ink px-3 py-1 text-[13.5px] font-semibold transition-all duration-300 ${t > 8300 ? "opacity-100" : "translate-y-1 opacity-0"}`}><Check size={14} />Ready for Nimbu Learning</p>
          </div>
        </div>
        <div className={pane(2)}>
          <p className="mb-2 flex items-center gap-1.5 text-[13.5px] font-semibold"><Globe size={14} />nimbulearning.example/careers</p>
          <div data-spot="form" className="rounded-xl border border-line-2 bg-sheet p-6"><p className="text-[19px] font-bold">Frontend Intern</p>
            <div className="mt-4 grid gap-2.5">{FIELDS.map(([l, v], i) => { const p = part(t, 10560 + i * 560, 10940 + i * 560); return <div key={l} className="grid grid-cols-[7rem_1fr] items-center text-[14px]"><span className="text-ink-2">{l}</span><span data-spot={`field-${i}`} className={`h-9 truncate rounded-md border px-2.5 leading-9 transition-colors ${p > 0 ? "border-ink" : "border-line-2"}`}>{typed(v, p)}</span></div>; })}</div>
            <div className="mt-5 flex items-center gap-3"><span data-spot="send" className="inline-flex h-10 items-center rounded-full bg-ink px-5 text-[14.5px] font-semibold text-paper">Submit</span><span className={`text-[14px] font-semibold transition-opacity duration-300 ${t > 13500 ? "opacity-100" : "opacity-0"}`}><span className="hl">Ready. Your click.</span></span></div>
          </div>
        </div>
      </div>
      <div className="mt-10 grid gap-3 sm:grid-cols-3 lg:grid-cols-[0.82fr_1.15fr_1fr] lg:gap-12"><Link href="/start" className="btn btn-ink !min-h-[56px] !text-[16.5px]">Get started<ArrowRight size={18} /></Link><Link href="/ats" className="btn btn-line !min-h-[56px] !text-[16.5px]">Check my ATS score</Link><Link href="/copilot" className="btn btn-line !min-h-[56px] !text-[16.5px]">Get the Chrome extension</Link></div>
      <p className="mt-5 text-[14.5px] text-ink-3">Free, no sign-up.{data && ` ${number(data.jobs)} open roles, refreshed every six hours.`}</p>
    </section>
  );
}
