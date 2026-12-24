"use client";
import { PenLine, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useApi } from "../lib/hooks";
import type { Profile } from "../lib/types";
import { Notice, Spinner } from "./ui";

export const useWriter = () => useApi<{ available: boolean; name: string | null }>("ai").data;

/** The résumé as the model sees it: work and skills, without contact details. */
export function resumeFacts(profile: Profile): string {
  const lines = [profile.contact.name && `Name: ${profile.contact.name}`, ...profile.education.map((e) => `Education: ${[e.degree, e.school, e.end_year].filter(Boolean).join(", ")}`),
    ...profile.experience.flatMap((e) => [`Experience: ${e.title}${e.org ? ` at ${e.org}` : ""} (${[e.start, e.end].filter(Boolean).join(" to ")})`, ...e.bullets.map((b) => `- ${b}`)]),
    ...profile.projects.flatMap((p) => [`Project: ${p.name}`, ...p.bullets.map((b) => `- ${b}`)]), `Skills: ${profile.skills.map((s) => s.name).join(", ")}`];
  return lines.filter(Boolean).join("\n");
}

export function WriteButton({ task, profile, posting, bullet, onText, label }: { task: "letter" | "message" | "bullet"; profile: Profile; posting?: string; bullet?: string; onText: (t: string) => void; label: string }) {
  const writer = useWriter(), [busy, setBusy] = useState(false), [error, setError] = useState(""), abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  if (!writer?.available) return null;
  const go = async () => {
    abort.current = new AbortController(); setBusy(true); setError("");
    try {
      const response = await fetch("/api/ai", { method: "POST", signal: abort.current.signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ task, resume: resumeFacts(profile), posting, bullet }) });
      if (!response.ok || !response.body) throw new Error((await response.json().catch(() => null))?.error || "That didn't work. Try again.");
      const reader = response.body.getReader(), decoder = new TextDecoder();
      let text = "";
      for (;;) { const { done, value } = await reader.read(); if (done) break; text += decoder.decode(value, { stream: true }); onText(text); }
      if (!text.trim()) throw new Error("The model returned nothing. Try again.");
    } catch (e) { if (!abort.current?.signal.aborted) setError(e instanceof Error ? e.message : "That didn't work. Try again."); } finally { setBusy(false); }
  };
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-3">
        {busy ? <button className="btn btn-line !min-h-[34px] !px-3.5 !text-[13.5px]" onClick={() => abort.current?.abort()}><Spinner size={14} />Writing<Square size={11} fill="currentColor" aria-label="Stop" /></button> : <button className="btn btn-line !min-h-[34px] !px-3.5 !text-[13.5px]" onClick={go}><PenLine size={14} />{label}</button>}
        <span className="text-[13px] text-ink-3">Sends your work history{posting ? " and this posting" : ""} to {writer.name}, without contact details.</span>
      </div>
      {error && <Notice tone="bad">{error}</Notice>}
    </div>
  );
}
