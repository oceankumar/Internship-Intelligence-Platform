"use client";
import { Check, X } from "lucide-react";
import { diff, lines, type Template } from "../lib/doc";
import type { Edit } from "../lib/types";

const LOOK: Record<Template, string> = { classic: "font-serif [&_h2]:text-center [&_.c]:text-center", modern: "[&_h3]:border-l-4 [&_h3]:border-b-0 [&_h3]:border-ink [&_h3]:pl-2", compact: "!text-[13px] !leading-snug" };

/** The resume as a sheet of paper. Edits sit on the line they change, each with its own keep or dismiss. */
export function Paper({ text, edits = [], kept, onToggle, template = "modern" }: { text: string; edits?: Edit[]; kept?: Set<string>; onToggle?: (id: string) => void; template?: Template }) {
  const byLine = new Map(edits.map((e) => [e.before, e]));
  const body = (raw: string, t: string) => {
    const e = byLine.get(raw); if (!e || !kept) return t;
    if (!kept.has(e.id)) return t;
    return diff(t, e.after.slice(Math.max(0, raw.indexOf(t)))).map(([s, k], i) => k === "same" ? s : k === "out" ? <del key={i} className="mr-1 text-miss decoration-1">{s}</del> : <ins key={i} className="hl no-underline">{s}</ins>);
  };
  const tools = (raw: string) => { const e = byLine.get(raw); if (!e || !kept || !onToggle) return null; const on = kept.has(e.id);
    return <button type="button" onClick={() => onToggle(e.id)} aria-pressed={on} aria-label={`${on ? "Dismiss" : "Keep"} this edit: ${e.why}`} className={`ml-2 inline-grid size-6 translate-y-1 place-items-center rounded-full border align-baseline ${on ? "border-ink bg-ink text-paper" : "border-line-2 text-ink-3"}`}>{on ? <Check size={13} /> : <X size={13} />}</button>; };
  return (
    <div className={`rounded-xl border border-line-2 bg-sheet px-6 py-8 text-[14.5px] leading-relaxed sm:px-10 sm:py-10 ${LOOK[template]}`} aria-label="Your resume">
      {lines(text).map((l, i) => l.kind === "name" ? <h2 key={i} className="text-[25px] font-bold leading-tight">{l.text}</h2> : l.kind === "contact" ? <p key={i} className="c break-words text-ink-2">{l.text}</p>
        : l.kind === "heading" ? <h3 key={i} className="mb-2 mt-6 border-b border-line-2 pb-1 text-[13.5px] font-bold uppercase tracking-wide">{l.text}</h3>
        : l.kind === "bullet" ? <p key={i} className="relative my-1.5 pl-4 before:absolute before:left-0 before:content-['•']">{body(l.raw, l.text)}{tools(l.raw)}</p> : <p key={i} className="my-1">{body(l.raw, l.text)}{tools(l.raw)}</p>)}
    </div>
  );
}
