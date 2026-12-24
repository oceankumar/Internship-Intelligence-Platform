"use client";
import { useState } from "react";
import { ApiError, post, slim } from "../lib/api";
import { useSaved } from "../lib/store";
import type { Mark, Match } from "../lib/types";
import { VERDICTS } from "../lib/format";
import { Cautions, Marked, StagePicker, Why } from "./job";
import { KitPanel } from "./kit";
import { NeedResume } from "./matches";
import { Legend } from "./start";
import { Notice, Page, Score, Spinner } from "./ui";

interface Result { job: Match; text: string; marks: Mark[]; flag: boolean }

export function CheckJob() {
  const { ready, profile, prefs } = useSaved();
  const [input, setInput] = useState(""), [title, setTitle] = useState(""), [company, setCompany] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState(""), [result, setResult] = useState<Result | null>(null);
  if (!ready) return null;
  if (!profile) return <NeedResume title="Check any job against your résumé" lead="Add your résumé first, then paste a posting from anywhere." />;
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
    <Page narrow title="Check any job" lead="Found something on LinkedIn, Internshala or in a group chat? Paste it to see how it fits and what to fix before you apply.">
      <form onSubmit={submit} className="sheet grid gap-4 p-5 sm:p-6">
        <div><label htmlFor="posting" className="mb-2 block font-semibold">Job description, or a Greenhouse, Lever or Ashby link</label><textarea id="posting" className="field h-52 resize-y leading-relaxed" value={input} onChange={(e) => setInput(e.target.value)} /></div>
        {!link && <div className="grid gap-4 sm:grid-cols-2"><label className="grid gap-2 font-semibold">Job title<input className="field font-normal" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Read from the text if empty" /></label><label className="grid gap-2 font-semibold">Company<input className="field font-normal" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Optional" /></label></div>}
        <button className="btn btn-ink w-fit !min-h-[44px] !px-5" disabled={busy || input.trim().length < 20}>{busy ? <><Spinner />Reading it</> : "Check the fit"}</button>
        {error && <Notice tone="bad">{error}</Notice>}
      </form>
      {result && (
        <article id="result" className="sheet rise mt-6 grid gap-6 p-5 sm:p-8">
          <div className="flex items-start justify-between gap-5"><div><h2 className="text-[26px] font-bold leading-tight">{result.job.title}</h2><p className="mt-1 text-ink-2">{[result.job.company, result.job.pay_label].filter(Boolean).join(", ")}</p><div className="mt-4"><StagePicker job={result.job} /></div></div><div className="text-right"><Score size="lg" value={result.job.score} verdict={result.job.verdict} /><p className="mt-1.5 text-[13.5px] font-medium text-ink-2">{VERDICTS[result.job.verdict]}</p></div></div>
          {result.flag && <Notice tone="bad"><b>Be careful with this one.</b> It uses wording common in scams, such as asking for fees or moving to WhatsApp or Telegram. Real employers don&rsquo;t charge you to apply.</Notice>}
          <Cautions items={result.job.cautions} /><Why job={result.job} />
          <details className="border-t border-line pt-5"><summary className="font-semibold">The posting, marked up</summary><div className="mb-4"><Legend /></div><Marked text={result.text} marks={result.marks} /></details>
          <div className="border-t border-line pt-6"><h2 className="mb-6 text-[22px] font-bold">Application kit</h2><KitPanel job={result.job} text={result.text} /></div>
        </article>
      )}
    </Page>
  );
}
