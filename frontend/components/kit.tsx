"use client";
import { useEffect, useState } from "react";
import { ApiError, post, slimForKit } from "../lib/api";
import { useSaved } from "../lib/store";
import type { Kit, Match } from "../lib/types";
import { WriteButton } from "./ai";
import { CopyButton, Notice } from "./ui";

export function KitPanel({ job, text }: { job: Match; text: string }) {
  const { profile, prefs } = useSaved();
  const [kit, setKit] = useState<Kit | null>(null), [error, setError] = useState(""), [letter, setLetter] = useState(""), [message, setMessage] = useState(""), [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!profile) return;
    const c = new AbortController();
    setError("");
    post<Kit>("kit", { profile: slimForKit(profile), prefs, job: { id: job.id, title: job.title, company: job.company }, text }, c.signal).then((k) => {
      const name = profile.contact.name || "[Your name]";
      setKit(k); setLetter(k.letter.replace("[Your name]", name)); setMessage(k.message);
    }, (e) => { if (!c.signal.aborted) setError(e instanceof ApiError ? e.message : "The kit didn't load."); });
    return () => c.abort();
  }, [job.id, job.title, job.company, text, profile, prefs, retry]);
  if (!profile) return null;
  if (error) return <Notice tone="bad" action={<button className="btn btn-line" onClick={() => setRetry((n) => n + 1)}>Try again</button>}>{error}</Notice>;
  if (!kit) return <div className="grid gap-3" aria-label="Building your kit">{[60, 90, 82, 40, 88].map((w) => <div key={w} className="skeleton h-4" style={{ width: `${w}%` }} />)}</div>;
  const posting = `${job.title} at ${job.company}\n\n${text}`;
  return (
    <div className="grid gap-9">
      {kit.lead.length > 0 && (
        <section><h3 className="text-[18px] font-bold">Move these bullets to the top</h3><p className="mt-1 text-ink-2">The lines on your résumé closest to this job, best first.</p>
          <ol className="mt-3 grid gap-3">{kit.lead.map((b, i) => <li key={b.text} className="grid grid-cols-[1.5rem_1fr] text-[15px]"><span className="font-bold tabular-nums text-ink-3">{i + 1}</span><span>{b.text}<span className="block text-[13.5px] text-ink-3">{b.from}</span></span></li>)}</ol>
        </section>
      )}
      {(kit.keywords.show_usage.length > 0 || kit.keywords.missing.length > 0) && (
        <section><h3 className="text-[18px] font-bold">Words to work in</h3>
          <ul className="mt-3 grid gap-2.5 text-[15px]">
            {kit.keywords.show_usage.length > 0 && <li><span className="font-semibold">Listed but not shown in use:</span> {kit.keywords.show_usage.map((s, i) => <span key={s}>{i > 0 && ", "}<span className="hl">{s}</span></span>)}. Mention where you used them.</li>}
            {kit.keywords.related.length > 0 && <li><span className="font-semibold">Say it their way:</span> {kit.keywords.related.map((r, i) => <span key={r.skill}>{i > 0 && ", "}you have {r.via}, they ask for <span className="hl hl-near">{r.skill}</span></span>)}.</li>}
            {kit.keywords.missing.length > 0 && <li><span className="font-semibold">Asked for, not on your résumé:</span> {kit.keywords.missing.map((s, i) => <span key={s}>{i > 0 && ", "}<span className="hl-miss">{s}</span></span>)}. Add only what&rsquo;s true.</li>}
          </ul>
        </section>
      )}
      <Draft title="Cover letter" note="Assembled from facts in your résumé and this posting. Edit it so it sounds like you." value={letter} onChange={setLetter} rows={15} writer={<WriteButton task="letter" profile={profile} posting={posting} onText={setLetter} label="Rewrite with AI" />} />
      <Draft title="Short message to someone there" value={message} onChange={setMessage} rows={5} writer={<WriteButton task="message" profile={profile} posting={posting} onText={setMessage} label="Rewrite with AI" />} />
      <section><h3 className="text-[18px] font-bold">Questions to be ready for</h3>
        <ul className="mt-3 divide-y divide-line border-y border-line">{kit.questions.map((q) => <li key={q.question} className="py-3 text-[15px]">{q.question}{q.gap && <span className="mt-0.5 block text-[13.5px] text-ink-3">{q.skill} isn&rsquo;t on your résumé, so prepare an honest answer. {kit.prepare.find((p) => p.skill === q.skill) && <a className="link" href={kit.prepare.find((p) => p.skill === q.skill)!.learn} target="_blank" rel="noopener">Start here</a>}</span>}</li>)}</ul>
      </section>
    </div>
  );
}

function Draft({ title, note, value, onChange, rows, writer }: { title: string; note?: string; value: string; onChange: (v: string) => void; rows: number; writer: React.ReactNode }) {
  return (
    <section>
      <div className="flex items-end justify-between gap-3"><div><h3 className="text-[18px] font-bold">{title}</h3>{note && <p className="mt-1 text-ink-2">{note}</p>}</div><CopyButton text={value} /></div>
      <textarea aria-label={title} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} className="field my-3 resize-y !p-4 leading-relaxed" />
      {writer}
    </section>
  );
}
