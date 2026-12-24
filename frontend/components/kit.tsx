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
  const words = (items: string[], mark: string) => items.map((s, i) => <span key={s}>{i > 0 && ", "}<span className={mark}>{s}</span></span>);
  return (
    <div className="grid gap-11">
      {kit.lead.length > 0 && <section><h3 className="text-[19px] font-bold">Lead with these</h3><ol className="mt-3 grid gap-3">{kit.lead.slice(0, 3).map((b) => <li key={b.text}>{b.text} <span className="text-ink-3">{b.from}</span></li>)}</ol></section>}
      {(kit.keywords.show_usage.length > 0 || kit.keywords.missing.length > 0) && (
        <section><h3 className="text-[19px] font-bold">Fix before applying</h3><ul className="mt-3 grid gap-2">
          {kit.keywords.show_usage.length > 0 && <li>Show where you used {words(kit.keywords.show_usage, "hl")}.</li>}
          {kit.keywords.related.slice(0, 2).map((r) => <li key={r.skill}>They ask for <span className="hl hl-near">{r.skill}</span>. You have {r.via}, so mention it.</li>)}
          {kit.keywords.missing.length > 0 && <li>Not on your résumé: {words(kit.keywords.missing, "hl-miss")}. Add only what&rsquo;s true.</li>}
        </ul></section>
      )}
      <Draft title="Cover letter" value={letter} onChange={setLetter} rows={14} writer={<WriteButton task="letter" profile={profile} posting={posting} onText={setLetter} label="Rewrite with AI" />} />
      <details className="more"><summary>Short message to someone there</summary><div className="mt-3"><Draft title="Message" value={message} onChange={setMessage} rows={5} writer={<WriteButton task="message" profile={profile} posting={posting} onText={setMessage} label="Rewrite with AI" />} /></div></details>
      <details className="more -mt-8"><summary>Likely interview questions</summary><ul className="mt-3 grid gap-3">{kit.questions.map((q) => <li key={q.question}>{q.question}{q.gap && <span className="text-ink-3"> Not on your résumé. {kit.prepare.find((p) => p.skill === q.skill) && <a className="link" href={kit.prepare.find((p) => p.skill === q.skill)!.learn} target="_blank" rel="noopener">Learn it</a>}</span>}</li>)}</ul></details>
    </div>
  );
}

function Draft({ title, value, onChange, rows, writer }: { title: string; value: string; onChange: (v: string) => void; rows: number; writer: React.ReactNode }) {
  return <section><div className="flex items-center justify-between gap-3"><h3 className="text-[19px] font-bold">{title}</h3><CopyButton text={value} /></div><textarea aria-label={title} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} className="field my-3 resize-y leading-relaxed" />{writer}</section>;
}
