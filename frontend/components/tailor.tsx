"use client";
import { Download, FileText, Plus } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, api, post, slim } from "../lib/api";
import { applyEdits, printPdf, type Template, TEMPLATES } from "../lib/doc";
import { downloadWord, getOriginal, isWord, type Original } from "../lib/files";
import { useSaved } from "../lib/store";
import type { Match, Profile, Tailored } from "../lib/types";
import { Fit } from "./job";
import { KitPanel } from "./kit";
import { NeedResume } from "./matches";
import { Paper } from "./paper";
import { CopyButton, Notice, Page, Spinner } from "./ui";

export function Tailor() { return <Suspense><Inner /></Suspense>; }

export function Climb({ from, to, label }: { from: number; to: number; label: string }) {
  return <div><p className="text-ink-3">{label}</p><p className="mt-1 flex items-baseline gap-2.5 text-[34px] font-bold leading-none tabular-nums tracking-tight">{from !== to && <><span className="text-[22px] text-ink-3">{from}</span><span aria-label="to" className="text-[20px] text-ink-3">→</span></>}<span className={to >= 75 ? "hl" : ""}>{to}</span></p></div>;
}

function Inner() {
  const { ready, profile, prefs, tracked, track, keepVersion } = useSaved(), id = useSearchParams().get("job") || "";
  const [input, setInput] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState(""), [data, setData] = useState<Tailored | null>(null), [kept, setKept] = useState<Set<string>>(new Set()), [own, setOwn] = useState<string[]>([]), [ms, setMs] = useState(0), [now, setNow] = useState<{ ats: number; job?: Match } | null>(null), [original, setOriginal] = useState<Original | null>(null), [template, setTemplate] = useState<Template>("modern"), [note, setNote] = useState("");
  const asked = useRef(""), job = useRef<Record<string, string>>({});
  useEffect(() => { getOriginal().then(setOriginal); }, []);
  const go = async (j: Record<string, string>, mine: string[] = own) => {
    if (!profile) return;
    job.current = j; setBusy(true); setError(""); const t = performance.now();
    try { const r = await post<Tailored>("tailor", { text: profile.text, job: j, prefs, own: mine }); setMs(performance.now() - t); setData(r); setNow(r.after); setKept(new Set(r.edits.map((e) => e.id))); }
    catch (e) { setError(e instanceof ApiError ? e.message : "That didn't work. Try again."); } finally { setBusy(false); }
  };
  useEffect(() => { if (ready && profile && id && asked.current !== id) { asked.current = id; const live = sessionStorage.getItem(`job:${id}`); go(live ? JSON.parse(live) : { id }); } });  
  const chosen = useMemo(() => data?.edits.filter((e) => kept.has(e.id)) || [], [data, kept]);
  const text = data ? applyEdits(data.text, chosen) : "";
  // Rescore whenever an edit is kept or dismissed, so the number always matches the page.
  useEffect(() => {
    if (!data || chosen.length === data.edits.length) { if (data) setNow(data.after); return; }
    const t = setTimeout(async () => {
      try {
        const p = await api<Profile>("resume?filename=resume.txt", { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: text });
        const c = data.job ? await post<{ job: Match }>("check", { profile: slim(p), prefs, title: data.job.title, company: data.job.company, text: data.job.text }).catch(() => null) : null;
        setNow({ ats: p.review.score, job: c?.job });
      } catch { /* the last known score stays */ }
    }, 350);
    return () => clearTimeout(t);
  }, [chosen, data, text, prefs]);
  if (!ready) return null;
  if (!profile) return <NeedResume title="Tailor your resume to any job" lead="Upload your resume first. Then pick a job and we’ll reword it, line by line, from what’s already in it." />;
  const link = /^https?:\/\/\S+$/.test(input.trim());
  if (!data) return (
    <Page title="Tailor your resume" lead="Paste a job and we’ll reword your resume for it, using only what’s already there. You keep or dismiss every edit.">
      {busy ? <p role="status" className="flex items-center gap-3 text-[18px]"><Spinner size={20} />Reading the job and your resume</p> : <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); go(link ? { link: input.trim() } : { text: input.slice(0, 30_000) }); }}>
        <textarea aria-label="Job description or link" placeholder="Paste the job description, or a Greenhouse, Lever, Ashby or Keka link" className="field h-56 resize-y leading-relaxed" value={input} onChange={(e) => setInput(e.target.value)} />
        <div className="flex flex-wrap gap-2"><button className="btn btn-ink !min-h-[48px] !px-6" disabled={input.trim().length < 20}>Tailor my resume</button><Link href="/matches" className="btn btn-line !min-h-[48px]">Pick from my matches</Link></div>
      </form>}
      {error && <div className="mt-5"><Notice tone="bad">{error}</Notice></div>}
    </Page>
  );
  const file = `${(profile.contact.name || "Resume").replace(/\s+/g, "_")}_${(data.job?.company || "tailored").replace(/[^\w]+/g, "_").slice(0, 24)}`;
  const saveVersion = () => {
    if (!data.job) return;
    const full = now?.job || data.after.job; if (!full) return;
    const target = { ...full, id: data.job.id === "pasted" ? `p${data.job.title}${data.job.company}`.replace(/\W/g, "").slice(0, 24).toLowerCase() : data.job.id };
    if (!tracked[target.id]) track(target);
    keepVersion(target.id, { name: `${file}.docx`, text, saved: Date.now(), edits: chosen.length }); setNote("Saved in your tracker with this job.");
  };
  const addOwn = (s: string) => { const mine = [...own, s]; setOwn(mine); go(job.current, mine); };
  return (
    <Page wide title={`Tailored for ${data.job?.company || "this job"}`} lead={<>{data.job?.title}. {data.edits.length ? `${data.edits.length} ${data.edits.length === 1 ? "edit" : "edits"}${ms > 150 ? ` in ${(ms / 1000).toFixed(1)} s` : ""}.` : "Your resume already says what this job asks for."}</>} actions={<button className="btn btn-quiet" onClick={() => { setData(null); setOwn([]); setNote(""); }}>Another job</button>}>
      <div className="grid gap-10 lg:grid-cols-[1fr_360px] lg:gap-14">
        <Paper text={data.text} edits={data.edits} kept={kept} template={template} onToggle={(e) => setKept((k) => { const n = new Set(k); if (n.has(e)) n.delete(e); else n.add(e); return n; })} />
        <aside className="h-fit lg:sticky lg:top-20">
          <div className="flex gap-10">{now?.job && data.before.job && <Climb label="Job match" from={data.before.job.score} to={now.job.score} />}<Climb label="ATS score" from={data.before.ats} to={now?.ats ?? data.after.ats} /></div>
          {data.edits.some((e) => e.check) && <p className="mt-5 text-ink-2">Lines starting with “Developed” or “Owned” replace vaguer wording. Keep them only if they’re true.</p>}
          {data.missing.length > 0 && <div className="mt-8"><h2 className="font-semibold">Asked for, not on your resume</h2><p className="mt-1 text-[14px] text-ink-3">Add one only if you really have it.</p><div className="mt-3 flex flex-wrap gap-2">{data.missing.map((s) => <button key={s} className="btn btn-line btn-sm" disabled={busy} onClick={() => addOwn(s)}><Plus size={13} />{s}</button>)}</div></div>}
          <div className="mt-8 grid gap-2">
            <button className="btn btn-ink !min-h-[46px]" onClick={async () => { setNote(""); try { await downloadWord(`${file}.docx`, text, chosen, original); } catch (e) { setNote((e as Error).message); } }}><Download size={16} />Word{isWord(original) ? ", your design kept" : ""}</button>
            <button className="btn btn-line !min-h-[46px]" onClick={() => printPdf(text, template)}><FileText size={16} />PDF</button>
            <button className="btn btn-line !min-h-[46px]" onClick={saveVersion}>Save with this job</button>
            {data.job?.url && <a className="btn btn-quiet !min-h-[46px]" href={data.job.url} target="_blank" rel="noopener">Open the application</a>}
          </div>
          <label className="mt-5 block text-[14px] text-ink-3">PDF style<select className="field text-ink" value={template} onChange={(e) => setTemplate(e.target.value as Template)}>{Object.entries(TEMPLATES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          {note && <p role="status" className="mt-4">{note}</p>}{error && <div className="mt-4"><Notice tone="bad">{error}</Notice></div>}
          <div className="mt-5"><CopyButton text={text} label="Copy as text" /></div>
        </aside>
      </div>
      {now?.job && data.job && <div className="mt-16 max-w-[720px] border-t border-line pt-10"><h2 className="mb-6 text-[23px] font-bold">How it fits</h2><Fit job={now.job} /><details className="more mt-4"><summary>Cover letter and interview questions</summary><div className="mt-8"><KitPanel job={{ ...now.job, id: data.job.id }} text={data.job.text} /></div></details></div>}
    </Page>
  );
}
