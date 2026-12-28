"use client";
import { type RefObject, useEffect, useRef } from "react";
import { clamp, ease, stage, still } from "./play";

/** Mark, the highlighter who does the work. Stands on its tip; bottom centre is where it touches the page. */
export function MarkFigure({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 84" className={className} aria-hidden>
      <g className="mk-cap"><rect x="13" y="2" width="34" height="10" rx="4" fill="#e5fd4f" stroke="var(--mk-line)" strokeWidth="2" /></g>
      <rect x="10" y="11" width="40" height="46" rx="8" fill="var(--mk-body)" stroke="var(--mk-line)" strokeWidth="2" />
      <rect x="10" y="45" width="40" height="7" fill="#e5fd4f" />
      <path d="M17 57h26l-4 11H21z" fill="#fff" stroke="var(--mk-line)" strokeWidth="2" strokeLinejoin="round" /><path d="M22 68h16v6l-16 9z" fill="#e5fd4f" stroke="var(--mk-line)" strokeWidth="2" strokeLinejoin="round" />
      <g className="mk-eyes"><ellipse cx="22.500" cy="28" rx="7" ry="8.500" fill="#fff" /><ellipse cx="38" cy="28" rx="7" ry="8.500" fill="#fff" /><g className="mk-pupils"><circle cx="23.500" cy="29" r="3.300" fill="#141618" /><circle cx="37" cy="29" r="3.300" fill="#141618" /></g></g>
    </svg>
  );
}

interface Cue { from: number; spot: string; x0?: number; x1?: number; to?: number; write?: boolean }
export const HERO = 15600;
const CUES: Cue[] = [
  { from: 0, spot: "card", x0: 0.75 }, { from: 1300, spot: "chip-0", x0: 0.5 }, { from: 2000, spot: "chip-1", x0: 0.5 }, { from: 2700, spot: "chip-2", x0: 0.5 }, { from: 3700, spot: "sheet", x0: 0.3 },
  { from: 4600, spot: "line-0", x0: 0.35, x1: 0.95, to: 6100, write: true }, { from: 6400, spot: "line-1", x0: 0.35, x1: 0.95, to: 7900, write: true }, { from: 8300, spot: "score", x0: 0.5 }, { from: 9700, spot: "form", x0: 0.75 },
  ...[0, 1, 2, 3, 4].map((i) => ({ from: 10500 + i * 560, spot: `field-${i}`, x0: 0.2, x1: 0.8, to: 10960 + i * 560, write: true })), { from: 13500, spot: "send", x0: 0.5 },
];

/** Moves the character: scripted through the hero, then hopping to whichever perch is nearest as you scroll. */
export function MarkLayer({ root, hero }: { root: RefObject<HTMLElement | null>; hero: RefObject<HTMLElement | null> }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current, home = root.current, top = hero.current; if (!el || !home || !top) return;
    const calm = still(), pupils = el.querySelector<SVGGElement>(".mk-pupils"), cap = el.querySelector<SVGGElement>(".mk-cap"), figure = el.firstElementChild as HTMLElement;
    let raf = 0, x = 0, y = 0, sx = 0, sy = 0, begun = 0, length = 1, key = "", tilt = 0, mouse: [number, number] | null = null, placed = false;
    const move = (e: PointerEvent) => { mouse = [e.clientX, e.clientY]; };
    const find = (vh: number): { key: string; el: Element; fx: number; write: boolean } | null => {
      if (top.getBoundingClientRect().bottom > vh * 0.5) {
        const t = calm ? HERO - 1 : stage.t; let cue = CUES[0]; for (const c of CUES) if (c.from <= t) cue = c;
        const spot = top.querySelector(`[data-spot="${cue.spot}"]`); if (!spot || !spot.getBoundingClientRect().width) return null;
        const p = cue.to ? clamp((t - cue.from) / (cue.to - cue.from)) : 0; return { key: cue.spot, el: spot, fx: (cue.x0 ?? 0.5) + ((cue.x1 ?? cue.x0 ?? 0.5) - (cue.x0 ?? 0.5)) * p, write: Boolean(cue.write && p < 1) };
      }
      let best: Element | null = null, gap = Infinity;
      for (const c of home.querySelectorAll("[data-perch]")) { const r = c.getBoundingClientRect(); if (!r.width || r.top < 90 || r.top > vh - 60) continue; const d = Math.abs(r.top - vh * 0.42); if (d < gap - (c.getAttribute("data-perch") === key ? 90 : 0)) { gap = d; best = c; } }
      return best ? { key: best.getAttribute("data-perch")!, el: best, fx: Number(best.getAttribute("data-x") || 0.5), write: false } : null;
    };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const vh = innerHeight, goal = find(vh), base = home.getBoundingClientRect(); if (!goal) return;
      const r = goal.el.getBoundingClientRect(), tx = r.left - base.left + r.width * goal.fx, ty = r.top - base.top + (goal.write ? r.height * 0.82 : 0);
      if (goal.key !== key) { key = goal.key; sx = placed ? x : tx; sy = placed ? y : ty - 160; begun = now; length = clamp(Math.hypot(tx - sx, ty - sy) * 1.5, 320, 880); placed = true; }
      const p = calm ? 1 : clamp((now - begun) / length), e = ease(p), far = Math.hypot(tx - sx, ty - sy);
      x = sx + (tx - sx) * e; y = sy + (ty - sy) * e - Math.sin(Math.PI * p) * clamp(far * 0.28, 16, 130);
      const lean = p < 1 ? clamp((tx - sx) / 9, -26, 26) * Math.sin(Math.PI * p) : goal.write ? 24 + Math.sin(now / 55) * 6 : Math.sin(now / 900) * 2.5; tilt += (lean - tilt) * 0.25;
      const squash = p < 1 || calm ? 1 : 1 - Math.max(0, 1 - (now - begun - length) / 170) * 0.14;
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`; el.style.opacity = "1"; figure.style.transform = `translate(-50%, -100%) rotate(${tilt}deg) scale(${2 - squash}, ${squash})`;
      if (cap) cap.style.transform = `translateY(${p < 1 ? -9 * Math.sin(Math.PI * p) : 0}px)`;
      if (pupils) { const [mx, my] = p < 1 || goal.write || !mouse ? [r.left + r.width * goal.fx, r.top + 40] : mouse, a = Math.atan2(my - (base.top + y - 44), mx - (base.left + x)); pupils.style.transform = `translate(${Math.cos(a) * 2.6}px, ${Math.sin(a) * 3.4}px)`; }
    };
    addEventListener("pointermove", move, { passive: true }); raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); removeEventListener("pointermove", move); };
  }, [root, hero]);
  return <div ref={box} aria-hidden className="pointer-events-none absolute left-0 top-0 z-20 opacity-0 will-change-transform"><div className="absolute w-[44px] origin-bottom sm:w-[54px]"><MarkFigure className="mk w-full" /></div></div>;
}
