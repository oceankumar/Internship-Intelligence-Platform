"use client";
import { LoaderCircle, Plus, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { Verdict } from "../lib/types";
import { VERDICTS } from "../lib/format";

export const Spinner = ({ size = 16 }: { size?: number }) => <LoaderCircle size={size} className="spin" aria-hidden />;

export function Notice({ children, tone = "plain", action }: { children: React.ReactNode; tone?: "plain" | "bad"; action?: React.ReactNode }) {
  return (
    <div role={tone === "bad" ? "alert" : "status"} className={`flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl px-4 py-3 text-[14.5px] ${tone === "bad" ? "bg-miss-soft" : "bg-sunk"}`}>
      <div className="min-w-0 flex-1">{children}</div>{action}
    </div>
  );
}

export function Toggles<T extends string>({ label, options, value, onChange, hideLabel }: { label: string; options: [T, string][]; value: T[]; onChange: (v: T[]) => void; hideLabel?: boolean }) {
  return (
    <fieldset>
      <legend className={hideLabel ? "sr-only" : "mb-2.5 font-semibold"}>{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([id, text]) => (
          <button key={id} type="button" className="chip" aria-pressed={value.includes(id)} onClick={() => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id])}>{text}</button>
        ))}
      </div>
    </fieldset>
  );
}

/** Type-ahead that collects values as removable chips. Free text is allowed when `free` is set. */
export function TagInput({ label, value, onChange, options, placeholder, free, max = 8, suggestions, hint }: {
  label: string; value: string[]; onChange: (v: string[]) => void; options: string[]; placeholder: string; free?: boolean; max?: number; suggestions?: string[]; hint?: string;
}) {
  const id = useId(), [text, setText] = useState(""), [open, setOpen] = useState(false), [active, setActive] = useState(0), input = useRef<HTMLInputElement>(null);
  const query = text.trim().toLowerCase();
  const taken = new Set(value.map((v) => v.toLowerCase()));
  const found = query ? options.filter((o) => o.toLowerCase().includes(query) && !taken.has(o.toLowerCase())).sort((a, b) => Number(b.toLowerCase().startsWith(query)) - Number(a.toLowerCase().startsWith(query))).slice(0, 7) : [];
  const list = free && query && !found.some((f) => f.toLowerCase() === query) ? [...found, text.trim()] : found;
  const add = (item: string) => {
    if (item && !taken.has(item.toLowerCase()) && value.length < max) onChange([...value, item]);
    setText(""); setActive(0); input.current?.focus();
  };
  const ideas = (suggestions || []).filter((s) => !taken.has(s.toLowerCase())).slice(0, 5);
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-semibold">{label}</label>
      <div className="field relative flex flex-wrap items-center gap-1.5 !py-1.5" onClick={() => input.current?.focus()}>
        {value.map((v) => (
          <span key={v} className="inline-flex items-center gap-1 rounded-full bg-sunk py-1 pl-3 pr-1.5 text-[15px] font-medium">
            {v}<button type="button" className="rounded p-0.5 text-ink-3 hover:text-ink" aria-label={`Remove ${v}`} onClick={(e) => { e.stopPropagation(); onChange(value.filter((x) => x !== v)); }}><X size={14} /></button>
          </span>
        ))}
        <input ref={input} id={id} role="combobox" aria-expanded={open && list.length > 0} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={open && list.length ? `${id}-${active}` : undefined}
          className="min-w-[9rem] flex-1 bg-transparent py-1 outline-none placeholder:text-ink-3 focus-visible:outline-none" value={text} autoComplete="off" placeholder={value.length ? (value.length < max ? "Add another" : "") : placeholder} disabled={value.length >= max}
          onChange={(e) => { setText(e.target.value); setOpen(true); setActive(0); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => { setOpen(false); }, 130)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, list.length - 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
            else if ((e.key === "Enter" || (e.key === "," && free)) && query) { e.preventDefault(); add(list[active] || (free ? text.trim() : "")); }
            else if (e.key === "Backspace" && !text && value.length) onChange(value.slice(0, -1));
            else if (e.key === "Escape") setOpen(false);
          }} />
        {open && list.length > 0 && (
          <ul id={`${id}-list`} role="listbox" className="pop absolute inset-x-0 top-[calc(100%+6px)] z-20 max-h-72 overflow-auto p-1">
            {list.map((item, i) => (
              <li key={item} id={`${id}-${i}`} role="option" aria-selected={i === active} className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 aria-selected:bg-sunk" onMouseEnter={() => setActive(i)} onMouseDown={(e) => { e.preventDefault(); add(item); }}>
                {!found.includes(item) && <Plus size={14} className="text-ink-3" />}{found.includes(item) ? item : `Use “${item}”`}
              </li>
            ))}
          </ul>
        )}
      </div>
      {hint && <p className="mt-1.5 text-[13.5px] text-ink-3">{hint}</p>}
      {ideas.length > 0 && value.length < max && (
        <p className="mt-3 flex flex-wrap gap-2">{ideas.slice(0, 3).map((i) => <button key={i} type="button" className="btn btn-quiet btn-sm !gap-1 !font-medium" onClick={() => add(i)}><Plus size={13} />{i}</button>)}</p>
      )}
    </div>
  );
}

/** Always reads as a percentage match, so the number never stands alone. */
export function Score({ value, verdict, size = "md" }: { value: number; verdict: Verdict; size?: "md" | "lg" }) {
  const marked = verdict === "strong" ? "hl" : verdict === "good" ? "hl hl-soft" : "";
  return (
    <span className={`inline-flex shrink-0 flex-col whitespace-nowrap ${size === "lg" ? "items-end" : "items-center"} ${verdict === "long shot" ? "text-ink-3" : ""}`}>
      <span className={`font-bold leading-none tabular-nums ${size === "lg" ? "text-[46px] tracking-tight" : "text-[19px]"}`} data-score={value}><span className={marked}>{value}%</span></span>
      <span className={size === "lg" ? "mt-2 text-[15px] font-semibold" : "mt-1 text-[12.5px] leading-tight text-ink-3"}>{size === "lg" ? VERDICTS[verdict] : "match"}</span>
    </span>
  );
}

export function Meter({ label, value, note, tone = "bar" }: { label: string; value: number; note?: string; tone?: "bar" | "miss" }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-[14px]"><span className="font-medium">{label}</span><span className="tabular-nums text-ink-2">{note ?? `${value}%`}</span></div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-sunk" role="presentation"><div className={`h-full rounded-full ${tone === "miss" ? "bg-miss" : "bg-bar"}`} style={{ width: `${Math.max(value, 1.5)}%` }} /></div>
    </div>
  );
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  useEffect(() => { if (!done) return; const t = setTimeout(() => setDone(false), 1600); return () => clearTimeout(t); }, [done]);
  return <button type="button" className="btn btn-line btn-sm" onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true); } catch { setDone(false); } }}><span aria-live="polite">{done ? "Copied" : label}</span></button>;
}

export function Page({ title, lead, children, actions, wide }: { title: string; lead?: React.ReactNode; children: React.ReactNode; actions?: React.ReactNode; wide?: boolean }) {
  return (
    <div className={`mx-auto px-5 pb-4 pt-8 sm:px-8 sm:pt-14 ${wide ? "max-w-[1240px]" : "max-w-[720px]"}`}>
      <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-[32px] font-bold leading-[1.12] tracking-[-0.025em] sm:text-[40px]">{title}</h1>{lead && <p className="mt-2.5 text-[17px] text-ink-2">{lead}</p>}</div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}
