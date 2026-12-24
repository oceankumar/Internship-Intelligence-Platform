"use client";
import { ArrowUpRight, Bookmark, BookmarkCheck, Check, ChevronLeft, EyeOff, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ApiError, mySkills, post } from "../lib/api";
import { ago, day, LEVELS, MODES, place, plural, SOURCES, STAGES, TYPES, VERDICTS } from "../lib/format";
import { useSaved } from "../lib/store";
import type { Detail, Job, Mark, Match, Parts, Stage } from "../lib/types";
import { KitPanel } from "./kit";
import { Legend } from "./start";
import { Meter, Notice, Score } from "./ui";

const PARTS: [keyof Parts, string, number][] = [["skills", "Skills", 34], ["role", "Role", 28], ["semantic", "Similar work", 16], ["level", "Level", 13], ["location", "Location", 9]];

export function JobRow({ job, active, onOpen, isNew }: { job: Match; active: boolean; onOpen: () => void; isNew: boolean }) {
  const saved = useSaved((s) => s.tracked[job.id]?.stage);
  const total = job.have.length + job.near.length + job.missing.length;
  return (
    <button type="button" onClick={onOpen} aria-current={active || undefined} data-job={job.id} className="group grid w-full grid-cols-[46px_1fr] gap-x-3 border-b border-line px-4 py-3.5 text-left transition-colors last:border-0 hover:bg-sunk aria-[current]:bg-sunk sm:px-5">
      <span className="pt-0.5 text-right"><Score value={job.score} verdict={job.verdict} /></span>
      <span className="min-w-0">
        <span className="flex items-start justify-between gap-2"><span className="font-semibold leading-snug">{job.title}</span>{saved && <span className="mt-0.5 flex shrink-0 items-center gap-1 text-[12.5px] font-medium text-ink-2"><BookmarkCheck size={14} />{STAGES[saved]}</span>}</span>
        <span className="mt-0.5 block truncate text-[14px] text-ink-2">{job.company}, {place(job)}</span>
        <span className="mt-1 flex flex-wrap gap-x-3 text-[13px] text-ink-3">
          {(job.live || isNew) && <span className="font-semibold text-pen">{job.live ? "Found live" : "New"}</span>}
          {total > 0 && !job.assumed && <span>{job.have.length} of {plural(total, "skill")}</span>}
          {job.pay_label && <span className="text-ink-2">{job.pay_label}</span>}
          {job.posted && <span>{ago(job.posted)}</span>}
        </span>
      </span>
    </button>
  );
}

const NOTE = { have: "on your résumé", near: "you have something close", missing: "not on your résumé" };

function run(text: string, from: number, marks: Mark[]): React.ReactNode[] {
  const out: React.ReactNode[] = [], to = from + text.length;
  let cursor = from;
  for (const m of marks) {
    if (m.start < cursor || m.end > to) continue;
    out.push(text.slice(cursor - from, m.start - from), <mark key={m.start} className={`hl ${m.kind === "near" ? "hl-near" : m.kind === "missing" ? "hl-miss" : ""}`} title={`${m.skill}: ${NOTE[m.kind]}`}>{text.slice(m.start - from, m.end - from)}</mark>);
    cursor = m.end;
  }
  return [...out, text.slice(cursor - from)];
}

/** The posting's own text, with its lists and headings restored and skills highlighted. */
export function Marked({ text, marks }: { text: string; marks: Mark[] }) {
  const blocks = useMemo(() => {
    const out: { kind: "h" | "li" | "p"; nodes: React.ReactNode[]; at: number }[] = [];
    let at = 0;
    const lines = text.split("\n");
    lines.forEach((line, i) => {
      const start = at; at += line.length + 1;
      if (!line.trim()) return;
      const bullet = /^[•\-–*·]\s*/.exec(line), offset = bullet ? bullet[0].length : 0, body = line.slice(offset);
      const heading = !bullet && body.length < 70 && !/[.,;!?]$/.test(body) && (body.endsWith(":") || (/^[A-Z“"'(]/.test(body) && body.split(" ").length <= 9 && Boolean(lines.slice(i + 1).find((l) => l.trim()))));
      const own = marks.filter((m) => m.start >= start + offset && m.end <= start + line.length);
      out.push({ kind: heading ? "h" : bullet ? "li" : "p", nodes: run(body, start + offset, own), at: start });
    });
    return out;
  }, [text, marks]);
  return (
    <div className="max-w-[70ch] break-words text-[15px] leading-[1.7]">
      {blocks.map((b) => b.kind === "h" ? <h3 key={b.at} className="mb-1.5 mt-6 text-[16px] font-bold first:mt-0">{b.nodes}</h3> : b.kind === "li" ? <p key={b.at} className="relative my-1 pl-5 before:absolute before:left-1 before:top-[0.72em] before:size-[5px] before:rounded-full before:bg-line-2">{b.nodes}</p> : <p key={b.at} className="my-3 first:mt-0">{b.nodes}</p>)}
    </div>
  );
}

export function Why({ job }: { job: Match }) {
  return (
    <section aria-label="Why this score" className="grid gap-6 sm:grid-cols-2">
      <div className="grid content-start gap-3">{PARTS.map(([key, label, weight]) => <Meter key={key} label={label} value={job.parts[key]} note={`${Math.round((job.parts[key] * weight) / 100)} of ${weight}`} />)}</div>
      <div className="grid content-start gap-4 text-[14.5px]">
        <SkillLine title="You have" items={job.have} mark="hl" />
        {job.near.length > 0 && <div><h4 className="text-ink-3">Close enough to mention</h4><ul className="mt-1 leading-[1.8]">{job.near.map((n) => <li key={n.skill}><span className="hl hl-near">{n.skill}</span> <span className="text-ink-3">via {n.via}</span></li>)}</ul></div>}
        <SkillLine title="Missing" items={job.missing} mark="hl-miss" />
        {job.proof && <div><h4 className="text-ink-3">Lead with</h4><p className="mt-0.5 font-medium">{job.proof.label}</p></div>}
      </div>
    </section>
  );
}
function SkillLine({ title, items, mark }: { title: string; items: string[]; mark: string }) {
  if (!items.length) return null;
  return <div><h4 className="text-ink-3">{title}</h4><p className="mt-1 leading-[1.9]">{items.map((s, i) => <span key={s}>{i > 0 && ", "}<span className={mark}>{s}</span></span>)}</p></div>;
}

export function Cautions({ items }: { items: string[] }) {
  if (!items.length) return null;
  return <ul className="grid gap-1.5 rounded-xl border border-line bg-sunk px-4 py-3 text-[14.5px]">{items.map((c) => <li key={c} className="flex gap-2.5"><TriangleAlert size={16} className="mt-[3px] shrink-0 text-miss" />{c}.</li>)}</ul>;
}

export function StagePicker({ job }: { job: Job & { score?: number } }) {
  const { tracked, track, untrack } = useSaved(), stage = tracked[job.id]?.stage;
  if (!stage) return <button className="btn btn-line" onClick={() => track(job)}><Bookmark size={16} />Save</button>;
  return (
    <label className="btn btn-line relative !pr-2"><BookmarkCheck size={16} /><span className="sr-only">Application stage</span>
      <select className="cursor-pointer bg-transparent pr-1 font-semibold outline-none" value={stage} onChange={(e) => (e.target.value === "remove" ? untrack(job.id) : track(job, e.target.value as Stage))}>
        {Object.entries(STAGES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}<option value="remove">Remove from tracker</option>
      </select>
    </label>
  );
}

export function JobDetail({ job, onBack, onHide, onOpenSimilar }: { job: Match; onBack?: () => void; onHide?: () => void; onOpenSimilar?: (j: Job) => void }) {
  const { profile, prefs } = useSaved();
  const [tab, setTab] = useState<"posting" | "kit">("posting"), [detail, setDetail] = useState<Detail | null>(null), [error, setError] = useState(""), [retry, setRetry] = useState(0);
  const skills = useMemo(() => (profile ? mySkills(profile, prefs) : []), [profile, prefs]);
  useEffect(() => { setTab("posting"); }, [job.id]);
  useEffect(() => {
    const c = new AbortController();
    setDetail(null); setError("");
    post<Detail>(`jobs/${job.id}`, { skills, text: job.live ? job.text || "" : "" }, c.signal).then(setDetail, (e) => { if (!c.signal.aborted) setError(e instanceof ApiError ? e.message : "The description didn't load."); });
    return () => c.abort();
  }, [job.id, job.live, job.text, skills, retry]);
  const facts = [TYPES[job.type], job.type !== "internship" && LEVELS[job.level], job.mode !== "unknown" && MODES[job.mode], job.pay_label || "Pay not stated", job.years ? `${job.years}+ years asked` : null, job.season, job.deadline && job.deadline * 1000 > Date.now() ? `Apply by ${day(job.deadline)}` : null].filter(Boolean);
  return (
    <article className="rise" key={job.id}>
      {onBack && <button className="btn btn-quiet -ml-2 mb-2 lg:hidden" onClick={onBack}><ChevronLeft size={18} />All matches</button>}
      <div className="flex items-start justify-between gap-5">
        <div className="min-w-0"><h2 className="text-[25px] font-bold leading-tight sm:text-[28px]">{job.title}</h2><p className="mt-1.5 text-[16px] text-ink-2"><span className="font-semibold text-ink">{job.company}</span>, {place(job)}</p></div>
        <div className="shrink-0 text-right"><Score value={job.score} verdict={job.verdict} size="lg" /><p className="mt-1.5 text-[13.5px] font-medium text-ink-2">{VERDICTS[job.verdict]}</p></div>
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-ink-2">{facts.map((f) => <li key={String(f)}>{f}</li>)}</ul>
      <div className="mt-5 flex flex-wrap gap-2">
        {job.url && <a className="btn btn-ink" href={job.url} target="_blank" rel="noopener">Apply on {SOURCES[job.source] === "Simplify tracker" ? "company site" : SOURCES[job.source] || "site"}<ArrowUpRight size={16} /></a>}
        <StagePicker job={job} />
        {onHide && <button className="btn btn-quiet" onClick={onHide}><EyeOff size={16} />Not for me</button>}
      </div>
      <div className="mt-6 grid gap-6"><Cautions items={job.cautions} /><Why job={job} /></div>
      <div role="tablist" aria-label="Job sections" className="mt-8 flex gap-6 border-b border-line">
        {([["posting", "The posting, marked up"], ["kit", "Application kit"]] as const).map(([id, label]) => <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className="-mb-px border-b-2 border-transparent pb-2.5 font-semibold text-ink-3 hover:text-ink aria-selected:border-ink aria-selected:text-ink">{label}</button>)}
      </div>
      <div className="pt-5" role="tabpanel">
        {tab === "kit" ? <KitPanel key={job.id} job={job} text={detail?.text || job.text || ""} /> : error ? <Notice tone="bad" action={<button className="btn btn-line" onClick={() => setRetry((n) => n + 1)}>Try again</button>}>{error}</Notice> : !detail ? (
          <div className="grid gap-3" aria-label="Loading the description">{[92, 78, 85, 60, 88, 70].map((w) => <div key={w} className="skeleton h-4" style={{ width: `${w}%` }} />)}</div>
        ) : detail.text.trim() ? (
          <><div className="mb-5"><Legend /></div><Marked text={detail.text} marks={detail.marks} /></>
        ) : <Notice>This one comes from a community tracker that links straight to the employer, so there is no description to mark up. Open the posting to read it.</Notice>}
        {tab === "posting" && detail && detail.similar.length > 0 && onOpenSimilar && (
          <section className="mt-10 border-t border-line pt-6"><h3 className="text-[17px] font-bold">Similar roles elsewhere</h3>
            <ul className="mt-2">{detail.similar.slice(0, 5).map((s) => <li key={s.id}><button className="-mx-2 w-[calc(100%+1rem)] rounded-lg px-2 py-2 text-left hover:bg-sunk" onClick={() => onOpenSimilar(s)}><span className="font-medium">{s.title}</span> <span className="text-ink-2">{s.company}, {place(s)}</span></button></li>)}</ul>
          </section>
        )}
        <p className="mt-8 flex flex-wrap gap-x-1.5 text-[13.5px] text-ink-3">{job.posted ? `${ago(job.posted, "Posted")}. ` : ""}Source: {[job.source, ...job.also].map((s) => SOURCES[s] || s).join(", ")}.{job.visa === "yes" && <span className="inline-flex items-center gap-1 text-ok"><Check size={14} />Mentions visa sponsorship</span>}</p>
      </div>
    </article>
  );
}
