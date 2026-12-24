"use client";
import { useState } from "react";
import { number } from "../lib/format";

export interface Bar { label: string; value: number; hint?: string; mark?: "have" | "missing" }

/** Ranked horizontal bars: one hue, value at the tip, details on hover or focus. */
export function Bars({ title, note, rows, unit = "", onPick, picked }: { title: string; note?: string; rows: Bar[]; unit?: string; onPick?: (label: string) => void; picked?: string }) {
  const top = Math.max(...rows.map((r) => r.value), 1);
  return (
    <figure>
      <figcaption><h3 className="text-[18px] font-bold">{title}</h3>{note && <p className="mt-0.5 text-[14.5px] text-ink-2">{note}</p>}</figcaption>
      <table className="mt-4 w-full border-separate border-spacing-0 text-[14.5px]"><caption className="sr-only">{title}</caption><tbody>
        {rows.map((r) => (
          <tr key={r.label} title={r.hint} className="group">
            <th scope="row" className="w-[42%] max-w-0 truncate py-[5px] pr-3 text-left font-medium">{onPick ? <button className="max-w-full truncate text-left hover:underline aria-pressed:font-bold" aria-pressed={picked === r.label} onClick={() => onPick(r.label)}>{r.label}</button> : r.mark ? <span className={r.mark === "have" ? "hl" : "hl-miss"}>{r.label}</span> : r.label}</th>
            <td className="py-[5px]"><div className="flex items-center gap-2"><div className="h-3.5 rounded-r-[4px] bg-bar transition-[width,opacity] duration-300 group-hover:opacity-75" style={{ width: `calc((100% - 3.6rem) * ${r.value / top})`, minWidth: 3 }} /><span className="tabular-nums text-ink-2">{number(r.value)}{unit}</span></div></td>
          </tr>
        ))}
      </tbody></table>
    </figure>
  );
}

export function Weeks({ values }: { values: number[] }) {
  const [at, setAt] = useState<number | null>(null), top = Math.max(...values, 1);
  const name = (i: number) => (i === values.length - 1 ? "This week" : i === values.length - 2 ? "Last week" : `${values.length - 1 - i} weeks ago`);
  return (
    <figure>
      <figcaption><h3 className="text-[18px] font-bold">When open roles were posted</h3><p className="mt-0.5 min-h-[1.5em] text-[14.5px] text-ink-2" aria-live="polite">{at === null ? "Roles still open today, by the week they went up" : `${name(at)}: ${number(values[at])} roles`}</p></figcaption>
      <div className="mt-4 flex h-40 items-stretch gap-1 border-b border-line-2" onMouseLeave={() => setAt(null)}>
        {values.map((v, i) => <button key={i} className="group flex flex-1 flex-col items-center justify-end outline-offset-0" aria-label={`${name(i)}: ${v} roles`} onMouseEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)}>{(i === values.length - 1 || v === top) && <span className="mb-1 text-[13px] tabular-nums text-ink-2">{number(v)}</span>}<span className={`w-full max-w-6 rounded-t-[4px] bg-bar transition-opacity ${at !== null && at !== i ? "opacity-40" : ""}`} style={{ height: `${Math.max((v / top) * 84, 1)}%` }} /></button>)}
      </div>
      <div className="mt-1.5 flex justify-between text-[13px] text-ink-3"><span>{name(0)}</span><span>This week</span></div>
    </figure>
  );
}
