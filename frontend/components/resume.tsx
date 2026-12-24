"use client";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { mySkills } from "../lib/api";
import { plural } from "../lib/format";
import { useApi } from "../lib/hooks";
import { emptyPrefs, useSaved, useSearch } from "../lib/store";
import type { Check, Options, Profile } from "../lib/types";
import { useWriter, WriteButton } from "./ai";
import { NeedResume } from "./matches";
import { guessPrefs } from "./prefs";
import { Upload } from "./start";
import { CopyButton, Page, TagInput } from "./ui";

export function ResumeReport() {
  const { ready, profile, prefs, setProfile, setPrefs, wipe } = useSaved(), { data, run } = useSearch();
  const [replacing, setReplacing] = useState(false), [erase, setErase] = useState(false);
  useEffect(() => { if (ready && profile) run(); }, [ready, profile, prefs, run]);
  if (!ready) return null;
  if (!profile) return <NeedResume title="Upload your resume" lead="We’ll show you what to fix, how it scores, and which skills to learn next." />;
  if (replacing) return <Page title="Replace your resume" actions={<button className="btn btn-quiet" onClick={() => setReplacing(false)}>Cancel</button>}><Upload onProfile={(p) => { setProfile(p); setPrefs(guessPrefs(p, emptyPrefs)); setReplacing(false); }} /></Page>;
  const { score, checks } = profile.review, fix = checks.filter((c) => c.status !== "pass"), passed = checks.filter((c) => c.status === "pass"), gaps = data?.gaps;
  return (
    <Page title={fix.length ? `${plural(fix.length, "thing")} to fix` : "Your resume reads well"} actions={<button className="btn btn-line" onClick={() => setReplacing(true)}>Replace resume</button>} lead={<><span className="font-semibold text-ink"><span className={score >= 75 ? "hl" : ""}>{score}</span> out of 100</span>{profile.sample ? ", for the sample resume" : ""}.</>}>
      <div className="grid gap-16">
        <section aria-label="Findings">
          {fix.length > 0 && <ul className="grid gap-9">{fix.map((c) => <Finding key={c.id} check={c} profile={profile} />)}</ul>}
          <details className={`more ${fix.length ? "mt-8" : ""}`}><summary>{plural(passed.length, "check")} passed</summary><ul className="mt-3 grid gap-2 text-ink-2">{passed.map((c) => <li key={c.id}><b className="font-semibold text-ink">{c.title}.</b> {c.detail}</li>)}</ul></details>
        </section>
        <section><h2 className="text-[23px] font-bold tracking-[-0.02em]">Learn next</h2>
          {!gaps ? <div className="skeleton mt-5 h-28" /> : gaps.learn.length ? <>
            <ol className="mt-4 divide-y divide-line">{gaps.learn.slice(0, 3).map((g) => <li key={g.skill} className="flex items-center justify-between gap-5 py-3"><p><b className="font-semibold">{g.skill}</b> <span className="text-ink-2">{g.unlocks > 0 ? `turns ${plural(g.unlocks, "more role")} into good matches` : `is asked for in ${plural(g.jobs, "role")}`}</span></p>{g.learn && <a className="btn btn-line btn-sm shrink-0" href={g.learn} target="_blank" rel="noopener" aria-label={`Start learning ${g.skill}`}>Start</a>}</li>)}</ol>
            <p className="mt-2 text-[14px] text-ink-3">Based on {plural(gaps.pool, "role")} like the ones you want{gaps.scope === "worldwide" ? ", in every country" : ""}.</p>
          </> : <p className="mt-3 text-ink-2">You already cover what these roles ask for most.</p>}
        </section>
        <Skills profile={profile} />
        <section className="border-t border-line pt-7"><p className="text-ink-2">{erase ? "This removes your resume, preferences and tracker, and can’t be undone." : "Everything is kept in this browser."}</p>
          <div className="mt-4 flex gap-2">{erase ? <><button className="btn btn-sm border-miss text-miss" onClick={() => { wipe(); setErase(false); }}>Yes, delete everything</button><button className="btn btn-quiet btn-sm" onClick={() => setErase(false)}>Cancel</button></> : <button className="btn btn-line btn-sm" onClick={() => setErase(true)}>Delete my data</button>}</div></section>
      </div>
    </Page>
  );
}

function Finding({ check, profile }: { check: Check; profile: Profile }) {
  const writer = useWriter(), canFix = writer?.available && (check.id === "impact" || check.id === "verbs");
  return (
    <li><h2 className="text-[19px] font-bold">{check.title}</h2><p className="mt-1 text-ink-2">{check.detail}</p>
      {check.examples.length > 0 && <ul className="mt-3 grid gap-2">{check.examples.map((e) => <Example key={e} text={e} profile={canFix ? profile : null} />)}</ul>}</li>
  );
}
function Example({ text, profile }: { text: string; profile: Profile | null }) {
  const [better, setBetter] = useState("");
  return (
    <li><span className="hl-miss">{text}</span>
      {profile && <div className="mt-1.5"><WriteButton task="bullet" profile={profile} bullet={text} onText={setBetter} label="Suggest rewrites" /></div>}
      {better && <ul className="mt-2 grid gap-2">{better.split("\n").filter((l) => l.trim()).map((l) => <li key={l} className="flex items-start justify-between gap-3"><span>{l}</span><CopyButton text={l} /></li>)}</ul>}
    </li>
  );
}

function Skills({ profile }: { profile: Profile }) {
  const { prefs, setPrefs } = useSaved(), { data: options } = useApi<Options>("options"), [editing, setEditing] = useState(false);
  const mine = mySkills(profile, prefs), known = new Map(profile.skills.map((s) => [s.name, s])), used = (s: string) => (known.get(s)?.strength || 1) > 1;
  const sorted = [...mine].sort((a, b) => Number(used(b)) - Number(used(a)));
  const remove = (name: string) => setPrefs(prefs.extra_skills.includes(name) ? { extra_skills: prefs.extra_skills.filter((s) => s !== name) } : { removed_skills: [...prefs.removed_skills, name] });
  const add = (names: string[]) => { const name = names.at(-1); if (name) setPrefs(known.has(name) ? { removed_skills: prefs.removed_skills.filter((s) => s !== name) } : { extra_skills: [...new Set([...prefs.extra_skills, name])] }); };
  return (
    <section><div className="flex items-center justify-between gap-4"><h2 className="text-[23px] font-bold tracking-[-0.02em]">Your skills</h2><button className="btn btn-line btn-sm" onClick={() => setEditing(!editing)}>{editing ? "Done" : "Edit"}</button></div>
      <p className="mt-1 text-ink-3"><span className="hl">Marked</span> ones are used in your work and count for more.</p>
      {editing ? <>
        <ul className="mt-5 flex flex-wrap gap-2">{sorted.map((s) => <li key={s} className="inline-flex items-center gap-1 rounded-full bg-sunk py-1.5 pl-3.5 pr-2 text-[15px] font-medium">{s}<button className="rounded-full p-0.5 text-ink-3 hover:text-ink" aria-label={`Remove ${s}`} onClick={() => remove(s)}><X size={14} /></button></li>)}</ul>
        <div className="mt-7 max-w-sm"><TagInput label="Add a skill" value={[]} onChange={add} options={(options?.skills || []).filter((s) => !mine.includes(s))} placeholder="Type a skill" free max={1} /></div>
      </> : <p className="mt-4 text-[16.5px] leading-[2.05]">{sorted.map((s, i) => <span key={s}>{i > 0 && ", "}<span className={used(s) ? "hl" : ""}>{s}</span></span>)}</p>}
    </section>
  );
}
