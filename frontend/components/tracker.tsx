"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { place, STAGES } from "../lib/format";
import { useSaved } from "../lib/store";
import type { Stage, Tracked } from "../lib/types";
import { printPdf } from "../lib/doc";
import { Paper } from "./paper";
import { Notice, Page } from "./ui";

const ORDER = Object.keys(STAGES) as Stage[];
const save = (name: string, type: string, text: string) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
// Leading =, +, - or @ would run as a formula when the CSV is opened in a spreadsheet.
const cell = (v: unknown) => { const s = String(v ?? "").replace(/^([=+\-@\t\r])/, "'$1"); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

export function Tracker() {
  const { ready, tracked, patchTracked, untrack, restore } = useSaved();
  const profile = useSaved((x) => x.profile), [compare, setCompare] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null), [drag, setDrag] = useState<string | null>(null), [over, setOver] = useState<Stage | null>(null), [note, setNote] = useState("");
  const file = useRef<HTMLInputElement>(null);
  if (!ready) return null;
  const all = Object.values(tracked).sort((a, b) => b.updated - a.updated), today = iso(Date.now());
  const due = all.filter((t) => t.follow && t.follow <= today && t.stage !== "closed" && t.stage !== "offer");
  const csv = () => save("internai-applications.csv", "text/csv", [["Title", "Company", "Location", "Stage", "Score", "Saved", "Follow up", "Notes", "Link"], ...all.map((t) => [t.job.title, t.job.company, place(t.job), STAGES[t.stage], t.job.score, iso(t.added), t.follow, t.note, t.job.url])].map((r) => r.map(cell).join(",")).join("\n"));
  const load = async (f?: File) => {
    if (!f) return;
    try {
      const data = JSON.parse(await f.text()) as { tracked?: Record<string, Tracked> };
      const good = Object.fromEntries(Object.entries(data.tracked || {}).filter(([id, t]) => id === t?.job?.id && ORDER.includes(t.stage) && typeof t.job.title === "string" && Array.isArray(t.job.places) && (!t.job.url || /^https?:\/\//.test(t.job.url))));
      if (!Object.keys(good).length) throw new Error();
      restore(good); setNote(`Restored ${Object.keys(good).length} roles.`);
    } catch { setNote("That isn't a tracker backup from InternAI."); }
  };
  const side = compare ? tracked[compare] : null;
  if (side?.version) return <Page wide title="Side by side" lead={`${side.job.title}, ${side.job.company}`} actions={<button className="btn btn-line" onClick={() => setCompare(null)}>Back to tracker</button>}><div className="grid gap-8 lg:grid-cols-2"><div><h2 className="mb-3 font-semibold">Your resume now</h2>{profile ? <Paper text={profile.text} /> : <p className="text-ink-2">Your resume isn’t loaded.</p>}</div><div><h2 className="mb-3 font-semibold">Sent with this job</h2><Paper text={side.version.text} /></div></div></Page>;
  const quiet = "btn btn-line btn-sm";
  return (
    <Page wide={all.length > 0} title="Tracker" actions={<>
      {all.length > 0 && <><button className={quiet} onClick={csv}>Export CSV</button><button className={quiet} onClick={() => save("internai-tracker.json", "application/json", JSON.stringify({ tracked }, null, 1))}>Back up</button></>}
      <button className={quiet} onClick={() => file.current?.click()}>Restore</button><input ref={file} type="file" accept="application/json,.json" className="sr-only" tabIndex={-1} aria-label="Tracker backup" onChange={(e) => { load(e.target.files?.[0]); e.target.value = ""; }} /></>}>
      {note && <div className="mb-6"><Notice action={<button className="btn btn-quiet" onClick={() => setNote("")}>OK</button>}>{note}</Notice></div>}
      {due.length > 0 && <p className="mb-8">Follow up today: {due.map((t, i) => <span key={t.job.id}>{i > 0 && ", "}<button className="link" onClick={() => { setOpen(t.job.id); document.getElementById(`card-${t.job.id}`)?.scrollIntoView({ block: "center", behavior: "smooth" }); }}>{t.job.company}</button></span>)}</p>}
      {!all.length ? <p className="text-[17px] text-ink-2">Nothing here yet. Save a role from your matches and it shows up. <Link href="/matches" className="btn btn-ink mt-6 !flex w-fit">Go to matches</Link></p> : (
        <div className="grid gap-x-7 gap-y-9 md:grid-cols-3 xl:grid-cols-5">
          {ORDER.map((stage) => {
            const cards = all.filter((t) => t.stage === stage);
            return (
              <section key={stage} aria-label={STAGES[stage]} onDragOver={(e) => { e.preventDefault(); setOver(stage); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null); }} onDrop={() => { if (drag) patchTracked(drag, { stage }); setDrag(null); setOver(null); }}
                className={`md:min-h-56 ${!cards.length ? "max-md:hidden" : ""}`}>
                <h2 className={`flex justify-between border-b-[1.5px] pb-2 font-semibold transition-colors ${over === stage && drag ? "border-ink" : "border-line-2"} ${cards.length ? "" : "text-ink-3"}`}>{STAGES[stage]}{cards.length > 0 && <span className="font-medium tabular-nums text-ink-3">{cards.length}</span>}</h2>
                <ul className="divide-y divide-line">
                  {cards.map((t) => (
                    <li key={t.job.id} id={`card-${t.job.id}`} draggable onDragStart={() => setDrag(t.job.id)} onDragEnd={() => { setDrag(null); setOver(null); }} className={`py-3.5 ${drag === t.job.id ? "opacity-40" : ""}`}>
                      <button className="block w-full text-left" aria-expanded={open === t.job.id} onClick={() => setOpen(open === t.job.id ? null : t.job.id)}>
                        <span className="block font-semibold leading-snug">{t.job.title}</span><span className="mt-0.5 block text-[14.5px] text-ink-2">{t.job.company}</span>{t.version && <span className="mt-0.5 block text-[13.5px] text-ink-3">Tailored resume saved</span>}{t.follow && <span className={`mt-0.5 block text-[13.5px] ${t.follow <= today ? "text-miss" : "text-ink-3"}`}>Follow up {t.follow}</span>}
                      </button>
                      {open === t.job.id && (
                        <div className="mt-4 grid gap-4 text-[14.5px]">
                          <label className="font-medium">Stage<select className="field" value={t.stage} onChange={(e) => patchTracked(t.job.id, { stage: e.target.value as Stage })}>{ORDER.map((s) => <option key={s} value={s}>{STAGES[s]}</option>)}</select></label>
                          <label className="font-medium">Follow up on<input type="date" className="field" value={t.follow} onChange={(e) => patchTracked(t.job.id, { follow: e.target.value })} /></label>
                          <label className="grid gap-1.5 font-medium">Notes<textarea className="field resize-y font-normal" rows={3} maxLength={3000} value={t.note} onChange={(e) => patchTracked(t.job.id, { note: e.target.value })} /></label>
                          {t.version && <div className="grid gap-2"><p className="font-medium">Resume you sent</p><p className="break-all text-ink-2">{t.version.name}, {t.version.edits} edits</p><div className="flex flex-wrap gap-2"><button className="btn btn-line btn-sm" onClick={() => printPdf(t.version!.text, "modern")}>PDF</button><button className="btn btn-line btn-sm" onClick={() => setCompare(t.job.id)}>Compare</button></div></div>}
                          <div className="flex flex-wrap items-center justify-between gap-2">{t.job.url ? <a className="btn btn-line btn-sm" href={t.job.url} target="_blank" rel="noopener">Open posting</a> : <span />}<button className="btn btn-quiet btn-sm" aria-label={`Remove ${t.job.title}`} onClick={() => untrack(t.job.id)}>Remove</button></div>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
      {all.length > 0 && <p className="mt-10 text-[14px] text-ink-3">Kept in this browser only.</p>}
    </Page>
  );
}
