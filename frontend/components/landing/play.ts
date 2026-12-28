"use client";
import { type RefObject, useEffect, useState } from "react";

export const still = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
export const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n));
/** 0 to 1 as time passes from `from` to `to`. */
export const part = (t: number, from: number, to: number) => clamp((t - from) / (to - from));
export const ease = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

/** Milliseconds into a looping scene. Runs only while the scene is on screen; shows the ending when motion is reduced. */
export function usePlay(ref: RefObject<HTMLElement | null>, length: number, loop = true): number {
  const [t, setT] = useState(0);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    if (still()) { setT(length - 1); return; }
    let raf = 0, last = 0, at = 0, drawn = 0;
    const tick = (now: number) => { at += last ? Math.min(now - last, 100) : 0; last = now; if (at >= length) at = loop ? 0 : length; if (now - drawn > 48) { drawn = now; setT(at); } if (loop || at < length) raf = requestAnimationFrame(tick); };
    const eye = new IntersectionObserver(([e]) => { cancelAnimationFrame(raf); last = 0; if (e.isIntersecting) raf = requestAnimationFrame(tick); }, { threshold: 0.25 });
    eye.observe(el); return () => { eye.disconnect(); cancelAnimationFrame(raf); };
  }, [ref, length, loop]);
  return t;
}

/** Shared with the character, which has to act in time with the hero without re-rendering it. */
export const stage = { t: 0, start: 0 };
