"use client";
import { useState } from "react";
import { ApiError, post, slim } from "../lib/api";
import { useSaved } from "../lib/store";
import type { Mark, Match } from "../lib/types";
import { Fit, Marked, StagePicker } from "./job";
import { KitPanel } from "./kit";
import { NeedResume } from "./matches";
import { Notice, Page, Score, Spinner } from "./ui";

interface Result { job: Match; text: string; marks: Mark[]; flag: boolean }

export function CheckJob() {
  const { ready, profile, prefs } = useSaved();
  const [input, setInput] = useState(""), [title, setTitle] = useState(""), [company, setCompany] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState(""), [result, setResult] = useState<Result | null>(null);
  if (!ready) return null;
  if (!profile) return <NeedResume title="Check any job" lead="Found a job somewhere else? Paste it here and see how well it matches your resume, what’s missing, and what to fix before you apply. Upload your resume to start." />;
  const link = /^https?:\/\/\S+$/.test(input.trim());
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError(""); setResult(null);
    try {
      const r = await post<Result>("check", { profile: slim(profile), prefs, ...(link ? { link: input.trim() } : { text: input.slice(0, 30_000), title, company }) });
      if (r.job.id === "pasted") r.job.id = `p${Date.now().toString(36)}`;
      setResult(r);
      requestAnimationFrame(() => document.getElementById("result")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (e) { setError(e instanceof ApiError ? e.message : "That didn't work. Try again."); } finally { setBusy(false); }
  };
  return (
    <Page title="Check any job" lead="Found a job on LinkedIn, Internshala or in a group chat? Paste it here and see how well it matches your resume, what’s missing, and what to fix before you apply.">
      <form onSubmit={submit} className="grid gap-5">
        <textarea aria-label="Job description or link" placeholder="Job description, or a Greenhouse, Lever, Ashby or Keka link" className="field h-52 resize-y leading-relaxed" value={input} onChange={(e) => setInput(e.target.value)} />
        {!link && <details className="more"><summary>Add title and company</summary><div className="mt-4 grid gap-6 sm:grid-cols-2"><label className="font-semibold">Job title<input className="field font-normal" value={title} onChange={(e) => setTitle(e.target.value)} /></label><label className="font-semibold">Company<input className="field font-normal" value={company} onChange={(e) => setCompany(e.target.value)} /></label></div></details>}
        <button className="btn btn-ink w-fit !min-h-[48px] !px-6" disabled={busy || input.trim().length < 20}>{busy ? <><Spinner />Reading it</> : "Check the fit"}</button>
        {error && <Notice tone="bad">{error}</Notice>}
      </form>
      {result && (
        <article id="result" className="rise mt-14 scroll-mt-20 border-t border-line pt-10">
          <div className="flex items-start justify-between gap-5"><div><h2 className="text-[30px] font-bold leading-tight tracking-[-0.025em]">{result.job.title}</h2><p className="mt-1.5 text-[17px] text-ink-2">{[result.job.company !== "Pasted job" && result.job.company, result.job.pay_label].filter(Boolean).join(", ")}</p></div><Score size="lg" value={result.job.score} verdict={result.job.verdict} /></div>
          <div className="mt-5"><StagePicker job={result.job} /></div>
          {result.flag && <div className="mt-6"><Notice tone="bad"><b>Be careful.</b> This uses wording common in scams, such as asking for fees or moving to WhatsApp or Telegram. Real employers don&rsquo;t charge you to apply.</Notice></div>}
          <div className="mt-8"><Fit job={result.job} /></div>
          <details className="more mt-3"><summary>Marked-up posting</summary><div className="mt-4"><Marked text={result.text} marks={result.marks} /></div></details>
          <div className="mt-12 border-t border-line pt-9"><KitPanel job={result.job} text={result.text} /></div>
        </article>
      )}
    </Page>
  );
}
