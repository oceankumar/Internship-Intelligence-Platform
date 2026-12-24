"use client";
import { number } from "../lib/format";

export interface Bar { label: string; value: number; hint?: string; mark?: "have" | "missing" }

/** Ranked horizontal bars: one hue, value at the tip, details on hover or focus. */
export function Bars({ title, note, rows, unit = "", onPick, picked }: { title: string; note?: string; rows: Bar[]; unit?: string; onPick?: (label: string) => void; picked?: string }) {
  const top = Math.max(...rows.map((r) => r.value), 1);
  return (
    <figure>
      <figcaption><h2 className="text-[19px] font-bold">{title}</h2>{note && <p className="mt-0.5 text-[14.5px] text-ink-3">{note}</p>}</figcaption>
      <table className="mt-4 w-full border-separate border-spacing-0 text-[14.5px]"><caption className="sr-only">{title}</caption><tbody>
        {rows.map((r) => (
          <tr key={r.label} title={r.hint} className="group">
            <th scope="row" className="w-[42%] max-w-0 truncate py-[5px] pr-3 text-left font-medium">{onPick ? <button className="max-w-full truncate text-left hover:underline aria-pressed:font-bold" aria-pressed={picked === r.label} onClick={() => onPick(r.label)}>{r.label}</button> : r.mark ? <span className={r.mark === "have" ? "hl" : "hl-miss"}>{r.label}</span> : r.label}</th>
            <td className="py-[5px]"><div className="flex items-center gap-2"><div className="h-2.5 rounded-r-[4px] bg-bar transition-[width,opacity] duration-300 group-hover:opacity-75" style={{ width: `calc((100% - 3.6rem) * ${r.value / top})`, minWidth: 3 }} /><span className="tabular-nums text-ink-2">{number(r.value)}{unit}</span></div></td>
          </tr>
        ))}
      </tbody></table>
    </figure>
  );
}
