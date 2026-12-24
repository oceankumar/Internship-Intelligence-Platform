"use client";
import { ArrowUpRight, Download, Trash2, Upload as UploadIcon } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { place, STAGES } from "../lib/format";
import { useSaved } from "../lib/store";
import type { Stage, Tracked } from "../lib/types";
import { Notice, Page } from "./ui";

const ORDER = Object.keys(STAGES) as Stage[];
const save = (name: string, type: string, text: string) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
// Leading =, +, - or @ would run as a formula when the CSV is opened in a spreadsheet.
const cell = (v: unknown) => { const s = String(v ?? "").replace(/^([=+\-@\t\r])/, "'$1"); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

export function Tracker() {
  const { ready, tracked, patchTracked, untrack, restore } = useSaved();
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
  return (
    <div className="[&>div]:max-w-[1320px]">
      <Page title="Tracker" lead={all.length ? "Drag a card, or change its stage, as things move." : undefined} actions={<>
        {all.length > 0 && <><button className="btn btn-line" onClick={csv}><Download size={16} />CSV</button><button className="btn btn-line" onClick={() => save("internai-tracker.json", "application/json", JSON.stringify({ tracked }, null, 1))}>Back up</button></>}
        <button className="btn btn-quiet" onClick={() => file.current?.click()}><UploadIcon size={16} />Restore</button><input ref={file} type="file" accept="application/json,.json" className="sr-only" tabIndex={-1} aria-label="Tracker backup" onChange={(e) => { load(e.target.files?.[0]); e.target.value = ""; }} /></>}>
        {note && <div className="mb-5"><Notice action={<button className="btn btn-quiet" onClick={() => setNote("")}>OK</button>}>{note}</Notice></div>}
        {due.length > 0 && <div className="mb-5"><Notice><b>Follow up today:</b> {due.map((t, i) => <span key={t.job.id}>{i > 0 && ", "}<button className="link" onClick={() => { setOpen(t.job.id); document.getElementById(`card-${t.job.id}`)?.scrollIntoView({ block: "center", behavior: "smooth" }); }}>{t.job.title} at {t.job.company}</button></span>)}</Notice></div>}
        {!all.length ? (
          <div className="sheet px-6 py-14 text-center"><p className="text-[19px] font-bold">Nothing tracked yet</p><p className="mx-auto mt-1.5 max-w-[46ch] text-ink-2">Save a role from your matches and it lands here, ready to move through each stage.</p><Link href="/matches" className="btn btn-ink mt-5">Go to matches</Link></div>
        ) : (
          <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-5">
            {ORDER.map((stage) => {
              const cards = all.filter((t) => t.stage === stage);
              return (
                <section key={stage} aria-label={STAGES[stage]} onDragOver={(e) => { e.preventDefault(); setOver(stage); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null); }} onDrop={() => { if (drag) patchTracked(drag, { stage }); setDrag(null); setOver(null); }}
                  className={`h-fit rounded-[14px] border p-2.5 transition-colors md:min-h-44 ${over === stage && drag ? "border-ink bg-mark-soft" : "border-line bg-sunk"} ${!cards.length ? "max-md:hidden" : ""}`}>
                  <h2 className="flex justify-between px-1.5 pb-2.5 pt-1 text-[14.5px] font-bold">{STAGES[stage]}<span className="font-medium tabular-nums text-ink-3">{cards.length}</span></h2>
                  <ul className="grid gap-2">
                    {cards.map((t) => (
                      <li key={t.job.id} id={`card-${t.job.id}`} draggable onDragStart={() => setDrag(t.job.id)} onDragEnd={() => { setDrag(null); setOver(null); }} className={`rounded-xl border border-line bg-sheet p-3 ${drag === t.job.id ? "opacity-50" : ""}`}>
                        <button className="block w-full text-left" aria-expanded={open === t.job.id} onClick={() => setOpen(open === t.job.id ? null : t.job.id)}>
                          <span className="flex items-start justify-between gap-2"><span className="font-semibold leading-snug">{t.job.title}</span>{t.job.score && <span className="font-bold tabular-nums text-ink-2">{t.job.score}</span>}</span>
                          <span className="mt-0.5 block text-[14px] text-ink-2">{t.job.company}</span>{t.follow && <span className={`mt-1 block text-[13px] ${t.follow <= today ? "font-semibold text-miss" : "text-ink-3"}`}>Follow up {t.follow}</span>}
                        </button>
                        {open === t.job.id && (
                          <div className="mt-3 grid gap-3 border-t border-line pt-3 text-[14px]">
                            <label className="grid gap-1 font-medium">Stage<select className="field !py-1.5" value={t.stage} onChange={(e) => patchTracked(t.job.id, { stage: e.target.value as Stage })}>{ORDER.map((s) => <option key={s} value={s}>{STAGES[s]}</option>)}</select></label>
                            <label className="grid gap-1 font-medium">Follow up on<input type="date" className="field !py-1.5" value={t.follow} onChange={(e) => patchTracked(t.job.id, { follow: e.target.value })} /></label>
                            <label className="grid gap-1 font-medium">Notes<textarea className="field resize-y" rows={3} maxLength={3000} value={t.note} onChange={(e) => patchTracked(t.job.id, { note: e.target.value })} /></label>
                            <div className="flex items-center justify-between">{t.job.url ? <a className="link inline-flex items-center gap-1" href={t.job.url} target="_blank" rel="noopener">Open posting<ArrowUpRight size={14} /></a> : <span />}<button className="btn btn-quiet !min-h-8 !px-2" aria-label={`Remove ${t.job.title}`} onClick={() => untrack(t.job.id)}><Trash2 size={15} /></button></div>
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
        <p className="mt-6 text-[13.5px] text-ink-3">Kept in this browser only. Back it up before clearing your browsing data or switching devices.</p>
      </Page>
    </div>
  );
}
