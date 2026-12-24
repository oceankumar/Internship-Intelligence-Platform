"use client";
import { ArrowUpRight, Check, CircleAlert, CircleX, Plus, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { mySkills } from "../lib/api";
import { plural, SENIORITY } from "../lib/format";
import { useApi } from "../lib/hooks";
import { emptyPrefs, useSaved, useSearch } from "../lib/store";
import type { Check as Finding, Options, Profile } from "../lib/types";
import { useWriter, WriteButton } from "./ai";
import { Bars } from "./bars";
import { NeedResume } from "./matches";
import { guessPrefs } from "./prefs";
import { Upload } from "./start";
import { CopyButton, Page, TagInput } from "./ui";

export function ResumeReport() {
  const { ready, profile, prefs, setProfile, setPrefs, wipe } = useSaved(), { data, run } = useSearch();
  const [replacing, setReplacing] = useState(false), [erase, setErase] = useState(false);
  useEffect(() => { if (ready && profile) run(); }, [ready, profile, prefs, run]);
  if (!ready) return null;
  if (!profile) return <NeedResume title="See how your résumé reads" lead="Get a score with specific fixes, and the skills that would open the most roles." />;
  const { review } = profile, gaps = data?.gaps;
  return (
    <Page title={profile.contact.name ? `${profile.contact.name}’s résumé` : "Your résumé"} lead={`${SENIORITY[profile.seniority]}, ${plural(profile.words, "word")}, ${plural(profile.pages, "page")}.${profile.sample ? " This is a sample." : ""}`} actions={<button className="btn btn-line" onClick={() => setReplacing(!replacing)}>{replacing ? "Keep this one" : "Replace résumé"}</button>}>
      {replacing && <div className="mb-8 max-w-[520px]"><Upload compact onProfile={(p) => { setProfile(p); setPrefs(guessPrefs(p, emptyPrefs)); setReplacing(false); }} /></div>}
      <div className="grid gap-x-14 gap-y-12 lg:grid-cols-[1fr_400px]">
        <section>
          <div className="flex items-center gap-5"><p className="text-[56px] font-extrabold leading-none tracking-tight tabular-nums"><span className={review.score >= 75 ? "hl" : ""}>{review.score}</span></p><div><h2 className="text-[20px] font-bold">{review.score >= 85 ? "Reads well. A few touches left." : review.score >= 65 ? "Solid, with clear things to fix" : "Worth an hour of work before you apply"}</h2><p className="text-ink-2">Out of 100, from {review.checks.length} checks. The biggest gains come first.</p></div></div>
          <ul className="mt-6 divide-y divide-line border-y border-line">{review.checks.map((c) => <CheckRow key={c.id} check={c} profile={profile} />)}</ul>
        </section>
        <div className="grid h-fit gap-12">
          <section>
            <h2 className="text-[20px] font-bold">Learn this next</h2>
            <p className="mt-1 text-ink-2">{gaps ? `From ${plural(gaps.pool, "role")} like the ones you want${gaps.scope === "worldwide" ? ", in every country" : ""}.` : "Reading what employers ask for."}</p>
            {!gaps ? <div className="skeleton mt-4 h-48" /> : gaps.learn.length ? (
              <ol className="mt-4 grid gap-4">{gaps.learn.slice(0, 5).map((g) => (
                <li key={g.skill} className="grid grid-cols-[1fr_auto] items-start gap-3"><div><p className="font-semibold">{g.skill}</p><p className="text-[14.5px] text-ink-2">{g.unlocks > 0 ? <>Would turn <b className="font-semibold text-ink">{plural(g.unlocks, "more role")}</b> into good matches. </> : ""}Asked for in {g.jobs}{g.related ? `, and ${g.related} gives you a head start` : ""}.</p></div>{g.learn && <a className="link inline-flex items-center gap-0.5 text-[14px]" href={g.learn} target="_blank" rel="noopener" aria-label={`Start learning ${g.skill}`}>Start<ArrowUpRight size={14} /></a>}</li>))}</ol>
            ) : <p className="mt-4">You already cover what these roles ask for most.</p>}
          </section>
          {gaps && gaps.demand.length > 3 && <Bars title="What these roles ask for" note="Share of postings. Marked skills are on your résumé." unit="%" rows={gaps.demand.slice(0, 12).map((d) => ({ label: d.skill, value: d.share, mark: d.have ? "have" : "missing", hint: `${d.skill}: ${d.jobs} of ${gaps.pool} postings. ${d.have ? "On your résumé" : "Not on your résumé"}` }))} />}
        </div>
      </div>
      <SkillEditor profile={profile} />
      <section className="mt-14 border-t border-line pt-6"><h2 className="text-[18px] font-bold">Your data</h2><p className="mt-1 max-w-[60ch] text-ink-2">Everything lives in this browser. Deleting removes your résumé, preferences and tracker, and can&rsquo;t be undone.</p>
        {erase ? <div className="mt-3 flex gap-2"><button className="btn border-miss text-miss hover:bg-miss-soft" onClick={() => { wipe(); setErase(false); }}>Yes, delete everything</button><button className="btn btn-quiet" onClick={() => setErase(false)}>Cancel</button></div> : <button className="btn btn-line mt-3" onClick={() => setErase(true)}>Delete my data</button>}
      </section>
    </Page>
  );
}

function CheckRow({ check, profile }: { check: Finding; profile: Profile }) {
  const Icon = check.status === "pass" ? Check : check.status === "warn" ? CircleAlert : CircleX, writer = useWriter();
  const canFix = writer?.available && (check.id === "impact" || check.id === "verbs");
  return (
    <li className="grid grid-cols-[1.6rem_1fr_auto] gap-x-2 py-4">
      <Icon size={18} className={`mt-[3px] ${check.status === "pass" ? "text-ok" : "text-miss"}`} aria-label={{ pass: "Good", warn: "Could be better", fail: "Needs work" }[check.status]} />
      <div className="min-w-0"><h3 className="font-semibold">{check.title}</h3><p className="text-[15px] text-ink-2">{check.detail}</p>
        {check.examples.length > 0 && <ul className="mt-2.5 grid gap-2.5">{check.examples.map((e) => <Example key={e} text={e} profile={canFix ? profile : null} />)}</ul>}</div>
      <span className="text-[14px] tabular-nums text-ink-3">{Math.round(check.earned)} of {check.weight}</span>
    </li>
  );
}
function Example({ text, profile }: { text: string; profile: Profile | null }) {
  const [better, setBetter] = useState("");
  return (
    <li className="border-l-2 border-miss/50 pl-3 text-[14.5px]"><p>{text}</p>
      {profile && <div className="mt-1.5"><WriteButton task="bullet" profile={profile} bullet={text} onText={setBetter} label="Suggest rewrites" /></div>}
      {better && <ul className="mt-2 grid gap-2">{better.split("\n").filter((l) => l.trim()).map((l) => <li key={l} className="flex items-start justify-between gap-3 rounded-lg bg-sunk px-3 py-2"><span>{l}</span><CopyButton text={l} /></li>)}</ul>}
    </li>
  );
}

function SkillEditor({ profile }: { profile: Profile }) {
  const { prefs, setPrefs } = useSaved(), { data: options } = useApi<Options>("options");
  const mine = mySkills(profile, prefs), known = new Map(profile.skills.map((s) => [s.name, s]));
  const remove = (name: string) => setPrefs(prefs.extra_skills.includes(name) ? { extra_skills: prefs.extra_skills.filter((s) => s !== name) } : { removed_skills: [...prefs.removed_skills, name] });
  const add = (names: string[]) => { const name = names.at(-1); if (name) setPrefs(known.has(name) ? { removed_skills: prefs.removed_skills.filter((s) => s !== name) } : { extra_skills: [...new Set([...prefs.extra_skills, name])] }); };
  const groups: [string, string, string[]][] = [
    ["Used in your work", "These count the most.", mine.filter((s) => (known.get(s)?.strength || 0) > 1)],
    ["Listed only", "Mention where you used them and they count for more.", mine.filter((s) => (known.get(s)?.strength || 1) === 1)],
  ];
  return (
    <section className="mt-14 border-t border-line pt-8"><h2 className="text-[20px] font-bold">Skills used for matching</h2><p className="mt-1 text-ink-2">Missing one, or see one that&rsquo;s wrong? Fix it here and your <Link className="link" href="/matches">matches</Link> update.</p>
      <div className="mt-6 grid gap-10 md:grid-cols-2">{groups.map(([title, note, items]) => items.length > 0 && <div key={title}><h3 className="font-semibold">{title}</h3><p className="text-[14px] text-ink-3">{note}</p><ul className="mt-3 flex flex-wrap gap-1.5">{items.map((s) => <li key={s} title={known.get(s)?.proof || undefined} className="inline-flex items-center gap-1 rounded-md border border-line-2 bg-sheet py-1 pl-2.5 pr-1 text-[14px] font-medium">{s}<button className="rounded p-0.5 text-ink-3 hover:text-ink" aria-label={`Remove ${s}`} onClick={() => remove(s)}><X size={14} /></button></li>)}</ul></div>)}</div>
      <div className="mt-6 max-w-md"><TagInput label="Add a skill" value={[]} onChange={add} options={(options?.skills || []).filter((s) => !mine.includes(s))} placeholder="Type a skill" free max={1} /></div>
      {prefs.removed_skills.length > 0 && <p className="mt-3 flex flex-wrap items-center gap-2 text-[14px] text-ink-3">Removed: {prefs.removed_skills.map((s) => <button key={s} className="inline-flex items-center gap-1 underline underline-offset-4 hover:text-ink" onClick={() => setPrefs({ removed_skills: prefs.removed_skills.filter((x) => x !== s) })}><Plus size={12} />{s}</button>)}</p>}
    </section>
  );
}
