"use client";
import { ArrowRight, FileUp, Lock } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, ApiError, mySkills } from "../lib/api";
import { hoursAgo, number, plural, SENIORITY } from "../lib/format";
import { useApi } from "../lib/hooks";
import { emptyPrefs, useSaved } from "../lib/store";
import type { Profile, Status } from "../lib/types";
import { guessPrefs, PrefsForm } from "./prefs";
import { Notice, Spinner } from "./ui";

const SAMPLES = [["fullstack", "Full-stack student"], ["data", "Data student"], ["growth", "Marketing graduate"]] as const;

export function Start() {
  const saved = useSaved(), router = useRouter();
  const [draft, setDraft] = useState<Profile | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const accept = (profile: Profile) => {
    saved.setProfile(profile);
    saved.setPrefs(guessPrefs(profile, emptyPrefs));
    setDraft(profile);
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
  };
  useEffect(() => { router.prefetch("/matches"); }, [router]);

  return (
    <div ref={top} className="mx-auto max-w-[1120px] px-4 sm:px-6">
      {draft ? <Confirm profile={draft} onBack={() => setDraft(null)} onGo={() => router.push("/matches")} /> : (
        <>
          <section className="grid items-start gap-x-14 gap-y-8 py-10 sm:py-16 lg:grid-cols-[1fr_440px]">
            <div className="lg:pt-6">
              <Headline />
              <p className="mt-5 max-w-[48ch] text-[17.5px] leading-relaxed text-ink-2">Upload it once and say what you&rsquo;re after. InternAI ranks internships and jobs by how well they fit, and marks up every posting so you can see why.</p>
            </div>
            <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
              {saved.ready && saved.profile && (
                <Link href="/matches" className="sheet mb-4 flex items-center justify-between gap-3 px-4 py-3 font-semibold transition-colors hover:border-ink-3">
                  <span>Back to {saved.profile.contact.name ? `${saved.profile.contact.name.split(" ")[0]}’s` : "your"} matches</span><ArrowRight size={18} />
                </Link>
              )}
              <Upload onProfile={accept} />
            </div>
            <Example />
          </section>
          <Facts />
        </>
      )}
    </div>
  );
}

function Headline() {
  const { data } = useApi<Status>("status");
  return (
    <h1 className="text-[40px] font-extrabold leading-[1.06] tracking-[-0.03em] sm:text-[56px]">
      Your résumé, read against {data ? <span className="hl hl-draw whitespace-nowrap">{number(data.jobs)} open roles</span> : <span className="whitespace-nowrap">every open role</span>}
    </h1>
  );
}

export function Upload({ onProfile, compact }: { onProfile: (p: Profile) => void; compact?: boolean }) {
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
    <section className="sheet p-5 shadow-sheet sm:p-6" aria-label="Add your résumé">
      {pasting ? (
        <form onSubmit={(e) => { e.preventDefault(); run("Reading your résumé", () => send(text, "resume.txt")); }}>
          <label htmlFor="paste" className="mb-2 block font-semibold">Paste your résumé text</label>
          <textarea id="paste" autoFocus className="field h-60 resize-y leading-relaxed" value={text} onChange={(e) => setText(e.target.value)} />
          <div className="mt-3 flex gap-2"><button className="btn btn-ink" disabled={!!busy || text.trim().length < 60}>{busy ? <><Spinner />{busy}</> : "Read it"}</button><button type="button" className="btn btn-quiet" onClick={() => setPasting(false)}>Upload a file instead</button></div>
        </form>
      ) : (
        <>
          <button type="button" disabled={!!busy} onClick={() => file.current?.click()} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files[0]); }}
            className={`flex w-full flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-4 text-center transition-colors ${compact ? "py-8" : "py-12"} ${over ? "border-ink bg-mark-soft" : "border-line-2 hover:border-ink-3 hover:bg-sunk"}`}>
            {busy ? <Spinner size={28} /> : <FileUp size={28} strokeWidth={1.7} />}
            <span className="text-[18px] font-bold">{busy || "Drop your résumé here"}</span>
            <span className="text-[14px] text-ink-2">{busy ? "This takes a second or two" : "or choose a file: PDF, DOCX or TXT, up to 4 MB"}</span>
          </button>
          <input ref={file} type="file" className="sr-only" tabIndex={-1} aria-label="Résumé file" accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
          <button type="button" className="link mt-3 text-[14.5px]" onClick={() => setPasting(true)}>Paste text instead</button>
        </>
      )}
      {error && <div className="mt-4"><Notice tone="bad">{error}</Notice></div>}
      {!compact && !pasting && (
        <div className="mt-5 border-t border-line pt-4">
          <p className="text-[14.5px] font-semibold">No résumé handy? Try it as a</p>
          <div className="mt-2 flex flex-wrap gap-2">{SAMPLES.map(([id, label]) => <button key={id} type="button" className="chip" disabled={!!busy} onClick={() => run("Loading the sample", () => api<Profile>(`samples/${id}`))}>{label}</button>)}</div>
        </div>
      )}
      <p className="mt-4 flex gap-2 text-[13.5px] text-ink-3"><Lock size={15} className="mt-0.5 shrink-0" />Read in memory and not stored on a server. Your profile stays in this browser until you delete it.</p>
    </section>
  );
}

function Confirm({ profile, onBack, onGo }: { profile: Profile; onBack: () => void; onGo: () => void }) {
  const { prefs, setPrefs } = useSaved();
  const skills = mySkills(profile, prefs), first = profile.contact.name?.split(" ")[0];
  const edu = profile.education.find((e) => e.degree || e.school);
  return (
    <div className="grid gap-10 py-10 sm:py-14 lg:grid-cols-[1fr_340px]">
      <form className="rise" onSubmit={(e) => { e.preventDefault(); onGo(); }}>
        <h1 className="text-[32px] font-extrabold leading-tight tracking-[-0.02em] sm:text-[40px]">{first ? `${first}, what are you looking for?` : "What are you looking for?"}</h1>
        <p className="mb-8 mt-2 text-[16.5px] text-ink-2">Filled in from {profile.sample ? "the sample résumé" : "your résumé"}. Change anything that&rsquo;s off.</p>
        <PrefsForm profile={profile} prefs={prefs} onChange={setPrefs} />
        <div className="mt-9 flex flex-wrap items-center gap-3"><button className="btn btn-ink !min-h-[48px] !px-6 !text-[16px]" disabled={!prefs.titles.length}>Find my matches<ArrowRight size={18} /></button><button type="button" className="btn btn-quiet" onClick={onBack}>Use a different résumé</button></div>
        {!prefs.titles.length && <p className="mt-3 text-[14px] text-miss">Add at least one job title.</p>}
      </form>
      <aside className="sheet h-fit p-5 lg:mt-3">
        <h2 className="text-[17px] font-bold">What we read</h2>
        <dl className="mt-4 grid gap-4 text-[14.5px]">
          <div><dt className="text-ink-3">Stage</dt><dd className="font-medium">{SENIORITY[profile.seniority]}{profile.grad_year ? `, class of ${profile.grad_year}` : ""}</dd></div>
          {edu && <div><dt className="text-ink-3">Education</dt><dd className="font-medium">{edu.degree || edu.school}</dd></div>}
          {profile.experience[0] && <div><dt className="text-ink-3">Latest role</dt><dd className="font-medium">{profile.experience[0].title}{profile.experience[0].org && `, ${profile.experience[0].org}`}</dd></div>}
          <div><dt className="mb-1.5 text-ink-3">{plural(skills.length, "skill")}. <span className="hl">Marked</span> ones are used in your work.</dt>
            <dd className="leading-[1.9]">{profile.skills.filter((s) => skills.includes(s.name)).slice(0, 24).map((s, i) => <span key={s.name}>{i > 0 && ", "}<span className={s.strength > 1 ? "hl" : ""}>{s.name}</span></span>)}{skills.length > 24 && ` and ${skills.length - 24} more`}</dd></div>
        </dl>
      </aside>
    </div>
  );
}

function Example() {
  return (
    <figure className="sheet max-w-[560px] p-5 shadow-sheet sm:p-6">
      <figcaption className="mb-3 flex items-center justify-between gap-3 text-[13.5px] text-ink-3"><span>Example: a posting, marked up</span><span className="text-[22px] font-bold text-ink"><span className="hl">86</span></span></figcaption>
      <p className="text-[16px] leading-[1.85]">We&rsquo;re hiring an intern to build interfaces in <span className="hl">React</span> and <span className="hl">TypeScript</span>, backed by <span className="hl">REST APIs</span>. You&rsquo;ll ship with <span className="hl hl-near">Kubernetes</span> and keep our <span className="hl-miss">Terraform</span> tidy.</p>
      <Legend />
    </figure>
  );
}

export function Legend() {
  return (
    <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[13.5px] text-ink-2">
      <li><span className="hl">You have it</span></li><li><span className="hl hl-near">You have something close</span></li><li><span className="hl-miss">Missing</span></li>
    </ul>
  );
}

function Facts() {
  const { data } = useApi<Status>("status");
  const items = [
    ["Searched for real", data ? `${number(data.companies)} employers, read straight from their own job boards and ${data.feeds} public feeds. Last refreshed ${hoursAgo(data.built_at)}, with a live search on top.` : "Employers' own job boards and public feeds, with a live search on top."],
    ["Scored in the open", "Skills, role, level, location and meaning each add points you can inspect. When a posting leaves something out, we say so."],
    ["Useful after the match", "See which skill would open the most roles, which bullet to lead with, and where each application stands."],
  ];
  return <section className="grid gap-8 border-t border-line py-12 sm:grid-cols-3">{items.map(([title, text]) => <div key={title}><h2 className="text-[18px] font-bold">{title}</h2><p className="mt-1.5 text-ink-2">{text}</p></div>)}</section>;
}
