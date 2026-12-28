"use client";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, post } from "../lib/api";
import { printPdf, type Template, TEMPLATES } from "../lib/doc";
import { downloadWord, dropOriginal } from "../lib/files";
import { emptyPrefs, useSaved } from "../lib/store";
import type { Profile } from "../lib/types";
import { Paper } from "./paper";
import { guessPrefs } from "./prefs";
import { Notice, Page, Toggles } from "./ui";

interface Item { title: string; org: string; dates: string; notes: string }
interface Answers { name: string; target: string; city: string; phone: string; email: string; link: string; study: string; skills: string; work: Item[]; projects: Item[] }
const item = (): Item => ({ title: "", org: "", dates: "", notes: "" });
const blank: Answers = { name: "", target: "", city: "", phone: "", email: "", link: "", study: "", skills: "", work: [item()], projects: [item()] };
const STEPS = ["You", "What did you study?", "What have you made?", "Where have you worked?", "What do you know?"];

export function Builder() {
  const router = useRouter(), { setProfile, setPrefs } = useSaved();
  const [a, setA] = useState<Answers>(blank), [step, setStep] = useState(0), [draft, setDraft] = useState<Profile | null>(null), [error, setError] = useState(""), [template, setTemplate] = useState<Template>("classic");
  useEffect(() => { try { const s = localStorage.getItem("internai.builder"); if (s) setA({ ...blank, ...JSON.parse(s) }); } catch { /* start fresh */ } }, []);
  useEffect(() => {
    try { localStorage.setItem("internai.builder", JSON.stringify(a)); } catch { /* private mode */ }
    if (!a.name.trim()) return;
    const t = setTimeout(() => post<Profile>("build", a).then((p) => { setDraft(p); setError(""); }, (e) => setError(e instanceof ApiError ? e.message : "The preview didn't update.")), 450);
    return () => clearTimeout(t);
  }, [a]);
  const field = (key: keyof Answers, label: string, hint = "", area = 0) => <label className="block font-semibold">{label}{area ? <textarea rows={area} className="field mt-2 resize-y font-normal" placeholder={hint} value={a[key] as string} onChange={(e) => setA({ ...a, [key]: e.target.value })} /> : <input className="field font-normal" placeholder={hint} value={a[key] as string} onChange={(e) => setA({ ...a, [key]: e.target.value })} />}</label>;
  const list = (key: "work" | "projects", title: string, org: string, notes: string) => <div className="grid gap-9">{a[key].map((x, i) => { const set = (p: Partial<Item>) => setA({ ...a, [key]: a[key].map((y, j) => (j === i ? { ...y, ...p } : y)) }); return (
    <div key={i} className="grid gap-5"><div className="grid gap-5 sm:grid-cols-2"><label className="font-semibold">{title}<input className="field font-normal" value={x.title} onChange={(e) => set({ title: e.target.value })} /></label><label className="font-semibold">Dates<input className="field font-normal" placeholder="Jun 2026 - Aug 2026" value={x.dates} onChange={(e) => set({ dates: e.target.value })} /></label></div>{org && <label className="font-semibold">{org}<input className="field font-normal" value={x.org} onChange={(e) => set({ org: e.target.value })} /></label>}<label className="font-semibold">What did you do?<textarea rows={4} className="field mt-2 resize-y font-normal" placeholder={notes} value={x.notes} onChange={(e) => set({ notes: e.target.value })} /></label></div>); })}
    {a[key].length < 6 && <button type="button" className="btn btn-line btn-sm w-fit" onClick={() => setA({ ...a, [key]: [...a[key], item()] })}><Plus size={14} />Add another</button>}</div>;
  const use = () => { if (!draft) return; setProfile(draft); dropOriginal(); setPrefs(guessPrefs(draft, emptyPrefs)); router.push("/ats"); };
  return (
    <Page wide title="Build your resume" lead="Answer five questions in your own words. Rough notes are fine: we tidy the wording and never add anything you didn’t say.">
      <div className="grid gap-12 lg:grid-cols-[1fr_1fr] lg:gap-16">
        <form onSubmit={(e) => { e.preventDefault(); if (step < 4) setStep(step + 1); }}>
          <ol className="mb-8 flex gap-2" aria-label="Steps">{STEPS.map((s, i) => <li key={s} className="flex-1"><button type="button" aria-label={`Step ${i + 1}: ${s}`} aria-current={i === step ? "step" : undefined} onClick={() => setStep(i)} className="block w-full py-3"><span className={`block h-1.5 rounded-full ${i <= step ? "bg-ink" : "bg-line-2"}`} /></button></li>)}</ol>
          <h2 className="mb-6 text-[25px] font-bold tracking-[-0.02em]">{STEPS[step]}</h2>
          {step === 0 && <div className="grid gap-6">{field("name", "Your name")}{field("target", "The job you want", "Data Analyst")}<div className="grid gap-6 sm:grid-cols-2">{field("email", "Email")}{field("phone", "Phone")}{field("city", "City", "Pune, India")}{field("link", "LinkedIn or GitHub", "linkedin.com/in/you")}</div></div>}
          {step === 1 && field("study", "Degree, college and years", "B.Tech in Computer Science | Your College, Pune | 2024 - 2028", 4)}
          {step === 2 && list("projects", "Project name", "", "made a loan risk model in excel\nfound which loans were likely to go late")}
          {step === 3 && list("work", "Job or internship title", "Company", "wrote the sql for weekly sales reports\nNo work yet? Skip this one.")}
          {step === 4 && field("skills", "Skills, separated by commas", "SQL, Excel, Python, Power BI", 4)}
          <div className="mt-9 flex gap-2">{step > 0 && <button type="button" className="btn btn-line" onClick={() => setStep(step - 1)}>Back</button>}{step < 4 ? <button className="btn btn-ink">Next</button> : <button type="button" className="btn btn-ink" disabled={!draft} onClick={use}>Use this resume</button>}</div>
          {error && <div className="mt-5"><Notice tone="bad">{error}</Notice></div>}
        </form>
        <div>{draft && a.name.trim() ? <><Paper text={draft.text} template={template} /><div className="mt-6 grid gap-5"><Toggles label="Template" options={Object.entries(TEMPLATES) as [Template, string][]} value={[template]} onChange={(v) => v.length && setTemplate(v.at(-1)!)} /><div className="flex flex-wrap items-center gap-2"><button className="btn btn-line" onClick={() => printPdf(draft.text, template)}>Download PDF</button><button className="btn btn-line" onClick={() => downloadWord(`${a.name.replace(/\s+/g, "_")}_Resume.docx`, draft.text, [], null).catch((e) => setError(e.message))}>Download Word</button><span className="ml-2 text-ink-2">ATS score <b className="tabular-nums text-ink">{draft.review.score}</b></span></div></div></>
          : <div className="grid min-h-[340px] place-items-center rounded-xl border border-dashed border-line-2 px-6 text-center text-ink-3">Your resume appears here as you type.</div>}</div>
      </div>
    </Page>
  );
}
