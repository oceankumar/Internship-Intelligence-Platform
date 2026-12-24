"use client";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, ApiError, mySkills } from "../lib/api";
import { number, plural, SENIORITY } from "../lib/format";
import { useApi } from "../lib/hooks";
import { emptyPrefs, useSaved } from "../lib/store";
import type { Profile, Status } from "../lib/types";
import { guessPrefs, PrefsForm } from "./prefs";
import { Notice, Score, Spinner } from "./ui";

const SAMPLES = [["fullstack", "Developer"], ["data", "Data analyst"], ["growth", "Marketer"]] as const;

export function Start() {
  const saved = useSaved(), router = useRouter(), { data } = useApi<Status>("status");
  const [draft, setDraft] = useState<Profile | null>(null);
  useEffect(() => { router.prefetch("/matches"); }, [router]);
  const accept = (profile: Profile) => { saved.setProfile(profile); saved.setPrefs(guessPrefs(profile, emptyPrefs)); setDraft(profile); window.scrollTo(0, 0); };
  if (draft) return <Confirm profile={draft} onBack={() => setDraft(null)} onGo={() => router.push("/matches")} />;
  return (
    <div className="mx-auto max-w-[720px] px-5 pt-10 sm:px-8 sm:pt-20">
      <h1 className="text-[42px] font-extrabold leading-[1.05] tracking-[-0.035em] sm:text-[62px]">Your résumé, read against {data ? <span className="hl hl-draw whitespace-nowrap">{number(data.jobs)} open roles</span> : <span className="whitespace-nowrap">every open role</span>}</h1>
      <p className="mb-9 mt-5 text-[18px] text-ink-2 sm:text-[19px]">See which internships and jobs fit you, and why.</p>
      <Upload onProfile={accept} samples />
      {saved.ready && saved.profile && <Link href="/matches" className="btn btn-ink mt-6">Back to {saved.profile.contact.name ? `${saved.profile.contact.name.split(" ")[0]}’s` : "your"} matches<ArrowRight size={16} /></Link>}
      <section aria-label="How scores work" className="mt-20 border-t border-line pt-10 sm:mt-24">
        <h2 className="text-[23px] font-bold tracking-[-0.02em]">Every job gets a match score</h2>
        <div className="mt-6 grid gap-x-9 gap-y-5 sm:grid-cols-[auto_1fr]">
          <Score value={86} verdict="strong" size="lg" />
          <div><p className="text-[18px] leading-[1.9] sm:text-[19px]">&ldquo;Build interfaces in <span className="hl">React</span> and <span className="hl">TypeScript</span>, ship with <span className="hl hl-near">Kubernetes</span>, and keep our <span className="hl-miss">Terraform</span> tidy.&rdquo;</p>
            <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[14.5px] text-ink-2"><li><span className="hl">Yellow</span> you have it</li><li><span className="hl hl-near">Blue</span> you know something close</li><li><span className="hl-miss">Underlined</span> missing</li></ul></div>
        </div>
        <p className="mt-6 text-ink-2">86% means the job fits your résumé 86 out of 100, based on your skills, experience, role and location. The higher the number, the closer you are to what they asked for.</p>
      </section>
    </div>
  );
}

export function Upload({ onProfile, samples }: { onProfile: (p: Profile) => void; samples?: boolean }) {
  const [busy, setBusy] = useState(""), [error, setError] = useState(""), [over, setOver] = useState(false), [pasting, setPasting] = useState(false), [text, setText] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const run = async (label: string, job: () => Promise<Profile>) => {
    setBusy(label); setError("");
    try { onProfile(await job()); } catch (e) { setError(e instanceof ApiError ? e.message : "Couldn't read that. Try again."); } finally { setBusy(""); }
  };
  const send = (body: Blob | string, name: string) => api<Profile>(`resume?filename=${encodeURIComponent(name.replace(/^.*(\.\w+)$/, "resume$1"))}`, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body });
  const pick = (f?: File | null) => {
    if (!f) return;
    if (f.size > 4_000_000) return setError("That file is over 4 MB. Export a smaller PDF and try again.");
    run("Reading your résumé", () => send(f, f.name));
  };
  return (
    <section aria-label="Add your résumé">
      {pasting ? (
        <form onSubmit={(e) => { e.preventDefault(); run("Reading your résumé", () => send(text, "resume.txt")); }}>
          <label htmlFor="paste" className="mb-2 block font-semibold">Paste your résumé</label>
          <textarea id="paste" autoFocus className="field h-60 resize-y" value={text} onChange={(e) => setText(e.target.value)} />
          <div className="mt-3 flex gap-2"><button className="btn btn-ink" disabled={!!busy || text.trim().length < 60}>{busy ? <><Spinner />{busy}</> : "Continue"}</button><button type="button" className="btn btn-quiet" onClick={() => setPasting(false)}>Upload a file instead</button></div>
        </form>
      ) : (
        <>
          <button type="button" disabled={!!busy} onClick={() => file.current?.click()} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files[0]); }}
            className={`flex w-full flex-col items-center justify-center gap-1.5 rounded-2xl px-4 py-14 transition-colors ${over ? "bg-mark text-[var(--on-mark)]" : "bg-sunk hover:bg-line"}`}>
            <span className="flex items-center gap-2.5 text-[20px] font-bold">{busy && <Spinner size={20} />}{busy || "Drop your résumé"}</span>
            <span className={over ? "" : "text-ink-3"}>{busy ? "A second or two" : "or choose a PDF, Word or text file"}</span>
          </button>
          <input ref={file} type="file" className="sr-only" tabIndex={-1} aria-label="Résumé file" accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-line btn-sm" onClick={() => setPasting(true)}>Paste text</button>
            {samples && <><span className="ml-1 mr-0.5 text-ink-3">or try a sample</span>{SAMPLES.map(([id, label]) => <button key={id} type="button" className="btn btn-quiet btn-sm" disabled={!!busy} onClick={() => run("Loading the sample", () => api<Profile>(`samples/${id}`))}>{label}</button>)}</>}
          </div>
          <p className="mt-4 text-[14px] text-ink-3">Your résumé isn&rsquo;t stored on a server.</p>
        </>
      )}
      {error && <div className="mt-4"><Notice tone="bad">{error}</Notice></div>}
    </section>
  );
}

function Confirm({ profile, onBack, onGo }: { profile: Profile; onBack: () => void; onGo: () => void }) {
  const { prefs, setPrefs } = useSaved(), first = profile.contact.name?.split(" ")[0];
  return (
    <form className="rise mx-auto max-w-[720px] px-5 pt-8 sm:px-8 sm:pt-16" onSubmit={(e) => { e.preventDefault(); onGo(); }}>
      <h1 className="text-[34px] font-bold leading-[1.1] tracking-[-0.03em] sm:text-[44px]">{first ? `${first}, what are you looking for?` : "What are you looking for?"}</h1>
      <p className="mb-11 mt-3 text-[17px] text-ink-2">We read you as {{ student: "a student", entry: "a new graduate", mid: "mid-level", senior: "senior" }[profile.seniority]}{profile.grad_year ? `, class of ${profile.grad_year}` : ""}, with {plural(mySkills(profile, prefs).length, "skill")}. Change anything that&rsquo;s off.<span className="sr-only"> {SENIORITY[profile.seniority]}</span></p>
      <PrefsForm profile={profile} prefs={prefs} onChange={setPrefs} />
      <div className="mt-11 flex flex-wrap items-center gap-2"><button className="btn btn-ink !min-h-[50px] !px-7 !text-[16px]" disabled={!prefs.titles.length}>Find my matches</button><button type="button" className="btn btn-quiet" onClick={onBack}>Use another résumé</button></div>
      {!prefs.titles.length && <p className="mt-3 text-miss">Add at least one job title.</p>}
    </form>
  );
}
