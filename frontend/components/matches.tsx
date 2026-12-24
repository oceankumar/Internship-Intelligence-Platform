"use client";
import { ArrowUpRight, Pencil, Search, SlidersHorizontal } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { elsewhere, hoursAgo, MODES, number, TYPES } from "../lib/format";
import { emptyPrefs, useSaved, useSearch } from "../lib/store";
import type { Job, Match } from "../lib/types";
import { JobDetail, JobRow } from "./job";
import { guessPrefs, PrefsForm } from "./prefs";
import { Upload } from "./start";
import { Notice, Page, Spinner } from "./ui";

const PAGE = 30;
const FILTERS = [["fit", "Good fit"], ["remote", "Remote"], ["week", "This week"], ["pay", "Shows pay"]] as const;
const none = { remote: false, week: false, pay: false, fit: false };
const region = (code: string) => new Intl.DisplayNames(["en"], { type: "region" }).of(code) || code;

export function NeedResume({ title, lead }: { title: string; lead: string }) {
  const { setProfile, setPrefs } = useSaved();
  return <Page title={title} lead={lead}><Upload onProfile={(p) => { setProfile(p); setPrefs(guessPrefs(p, emptyPrefs)); }} /></Page>;
}

export function Matches() {
  const { ready, profile, prefs, setPrefs, hide, unhide, lastVisit } = useSaved();
  const { jobs, data, loading, error, live, liveCount, run, drop, put } = useSearch();
  const [editing, setEditing] = useState(false), [newest, setNewest] = useState(false), [query, setQuery] = useState(""), [open, setOpen] = useState<string | null>(null), [showing, setShowing] = useState(false), [shown, setShown] = useState(PAGE), [undo, setUndo] = useState<Match | null>(null), [only, setOnly] = useState(none), [filtering, setFiltering] = useState(false);
  const scroll = useRef(0);
  useEffect(() => { if (ready && profile && !editing) run(); }, [ready, profile, prefs, editing, run]);
  useEffect(() => { setShown(PAGE); }, [query, only, newest, data]);
  useEffect(() => { if (!undo) return; const t = setTimeout(() => setUndo(null), 7000); return () => clearTimeout(t); }, [undo]);
  const list = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean), now = Date.now() / 1000;
    const out = jobs.filter((j) => {
      if ((only.remote && j.mode !== "remote") || (only.week && !(j.posted && now - j.posted < 7 * 86400)) || (only.pay && !j.pay_label) || (only.fit && j.score < 64)) return false;
      const hay = `${j.title} ${j.company} ${j.places.join(" ")} ${j.need.join(" ")} ${j.nice.join(" ")}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
    return newest ? out.sort((a, b) => (b.posted || 0) - (a.posted || 0)) : out;
  }, [jobs, only, query, newest]);
  const current = list.find((j) => j.id === open) || jobs.find((j) => j.id === open) || list[0];

  if (!ready) return <div className="mx-auto max-w-[1240px] px-5 pt-14 sm:px-8"><div className="skeleton h-10 w-72" /></div>;
  if (!profile) return <NeedResume title="Start with your resume" lead="Everything here is built from it." />;
  if (editing) return <Page title="Edit your search"><PrefsForm profile={profile} prefs={prefs} onChange={setPrefs} /><button className="btn btn-ink mt-11 !min-h-[50px] !px-7 !text-[16px]" disabled={!prefs.titles.length} onClick={() => { setEditing(false); setOpen(null); window.scrollTo(0, 0); }}>Show matches</button></Page>;

  const openJob = (id: string) => { scroll.current = window.scrollY; setOpen(id); setShowing(true); if (window.innerWidth < 1024) window.scrollTo(0, 0); else document.getElementById("detail")?.scrollTo(0, 0); };
  const back = () => { setShowing(false); requestAnimationFrame(() => window.scrollTo(0, scroll.current)); };
  const dismiss = (job: Match) => { const i = list.findIndex((j) => j.id === job.id); hide(job.id); drop(job.id); setUndo(job); setOpen(list[i + 1]?.id || list[i - 1]?.id || null); if (showing) back(); };
  const similar = (job: Job) => { const known = jobs.find((j) => j.id === job.id); if (known) openJob(known.id); else window.open(job.url, "_blank", "noopener"); };
  const good = (data?.stats.good || 0) + jobs.filter((j) => j.live && j.score >= 64).length;
  const country = prefs.countries.length === 1 ? region(prefs.countries[0]) : "", filtered = Boolean(query) || Object.values(only).some(Boolean);
  const search = [prefs.titles.slice(0, 1).join("") + (prefs.titles.length > 1 ? ` +${prefs.titles.length - 1}` : ""), prefs.types.map((t) => TYPES[t].toLowerCase()).join(" or "), [...prefs.cities, ...prefs.countries.map(region)].join(", ") || "anywhere", prefs.modes.map((m) => MODES[m].toLowerCase()).join(" or ")].filter(Boolean).join(" · ");

  const active = Object.values(only).filter(Boolean).length + Number(newest);
  const chip = "chip !min-h-9 !px-3.5 !text-[14px]";
  return (
    <div className="mx-auto max-w-[1240px] lg:grid lg:h-[calc(100dvh-4rem)] lg:grid-cols-[410px_1fr] lg:gap-12 lg:px-8">
      <section aria-label="Matches" className={`pane lg:overflow-y-auto ${showing ? "hidden lg:block" : ""}`}>
        <div className="px-5 pb-5 pt-8 sm:px-8 lg:px-3 lg:pt-7">
          <div className="flex items-center justify-between gap-3">
            <h1 className="whitespace-nowrap text-[25px] sm:text-[28px] font-bold leading-tight tracking-[-0.03em]">{data ? <>{number(good)} good {good === 1 ? "match" : "matches"}</> : "Finding matches"}</h1>
            <button className="btn btn-line btn-sm shrink-0" onClick={() => setEditing(true)}><Pencil size={14} />Edit search</button>
          </div>
          <p className="mt-1.5 truncate text-ink-2" title={prefs.titles.join(", ")}>{search}</p>
          {error && <div className="mt-5"><Notice tone="bad" action={<button className="btn btn-line" onClick={() => run(true)}>Try again</button>}>{error}</Notice></div>}
        </div>
        <div className="z-10 border-b border-line bg-paper px-5 pb-4 sm:px-8 lg:sticky lg:top-0 lg:px-3 lg:pt-2">
          <div className="flex gap-2">
            <label className="flex min-w-0 flex-1 items-center gap-2.5 rounded-full border border-line-2 px-4 focus-within:border-ink"><Search size={16} className="shrink-0 text-ink-3" /><input type="search" aria-label="Filter matches" placeholder="Search matches" className="min-w-0 flex-1 bg-transparent py-2 outline-none placeholder:text-ink-3 focus-visible:outline-none" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
            <button className="btn btn-line shrink-0" aria-expanded={filtering} onClick={() => setFiltering(!filtering)}><SlidersHorizontal size={15} />Filters{active > 0 && <span className="tabular-nums">({active})</span>}</button>
          </div>
          {filtering && <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Quick filters">{FILTERS.map(([key, label]) => <button key={key} className={chip} aria-pressed={only[key]} onClick={() => setOnly({ ...only, [key]: !only[key] })}>{label}</button>)}<button className={chip} aria-pressed={newest} onClick={() => setNewest(!newest)}>Newest first</button></div>}
        </div>
        <p className="flex items-center justify-between gap-3 px-5 pt-3.5 text-[13.5px] text-ink-3 sm:px-8 lg:px-3" aria-live="polite"><span>% shows how well each job fits your resume</span>{live === "loading" && <span className="inline-flex shrink-0 items-center gap-1.5"><Spinner size={12} />Searching live</span>}</p>
        <div className="px-2 pt-2 sm:px-5 lg:px-0">
            {loading && !jobs.length ? <div aria-label="Loading matches">{Array.from({ length: 7 }, (_, i) => <div key={i} className="grid grid-cols-[3.4rem_1fr] gap-3 px-3 py-4"><div className="skeleton h-6" /><div className="grid gap-2"><div className="skeleton h-4 w-4/5" /><div className="skeleton h-3.5 w-1/2" /></div></div>)}</div> : list.slice(0, shown).map((job) => <JobRow key={job.id} job={job} active={current?.id === job.id} onOpen={() => openJob(job.id)} isNew={Boolean(lastVisit && job.posted && job.posted * 1000 > lastVisit)} />)}
            {data && !loading && !list.length && <p className="px-3 py-8 text-ink-2">{filtered ? <>Nothing matches those filters. <button className="btn btn-line btn-sm mt-4 !flex" onClick={() => { setQuery(""); setOnly(none); }}>Clear filters</button></> : "No open roles fit this search yet. Loosen it below."}</p>}
            {list.length > shown ? <button className="btn btn-line mx-3 my-4" onClick={() => setShown(shown + PAGE)}>Show {Math.min(PAGE, list.length - shown)} more</button> : data && (
              <div className="grid gap-8 px-3 py-8">
                <p className="text-[14px] text-ink-3">{number(data.stats.scanned)} roles scored, updated {hoursAgo(data.stats.built_at)}. {live === "done" ? (liveCount ? `${liveCount} more found live.` : "Nothing newer found live.") : live === "error" ? "Live search didn’t respond." : ""}{profile.sample && " Using a sample resume."}</p>
                {data.widen.length > 0 && <div><h2 className="font-semibold">Loosen the search</h2><ul className="mt-3 grid gap-2">{data.widen.map((w) => <li key={w.label}><button className="flex min-h-11 w-full items-center justify-between gap-3 rounded-full border border-line-2 px-4 text-left font-medium hover:border-ink-3" onClick={() => { setPrefs(w.patch); setOpen(null); window.scrollTo(0, 0); document.querySelector(".pane")?.scrollTo(0, 0); }}><span>{w.label}</span><span className="text-ink-3">{number(w.gain)} more</span></button></li>)}</ul></div>}
                <div><h2 className="font-semibold">Same search elsewhere</h2><ul className="mt-3 flex flex-wrap gap-2">{elsewhere(prefs.titles[0] || "", country, prefs.types.includes("internship")).map((s) => <li key={s.name}><a className="btn btn-line btn-sm" href={s.url} target="_blank" rel="noopener">{s.name}<ArrowUpRight size={13} /></a></li>)}</ul></div>
              </div>
            )}
        </div>
      </section>
      <section id="detail" aria-label="Selected job" className={`pane px-5 pb-10 pt-4 sm:px-8 lg:overflow-y-auto lg:pl-0 lg:pr-5 lg:pt-7 ${showing ? "" : "hidden lg:block"}`}>
          {current ? <JobDetail job={current} onBack={back} onHide={() => dismiss(current)} onOpenSimilar={similar} /> : loading && <div className="grid gap-4"><div className="skeleton h-10 w-3/4" /><div className="skeleton h-5 w-1/2" /></div>}
      </section>
      {undo && <div role="status" className="fixed inset-x-4 bottom-20 z-40 mx-auto flex w-fit items-center gap-4 rounded-full bg-ink px-5 py-2.5 text-paper md:bottom-6">Hidden<button className="font-semibold underline underline-offset-4" onClick={() => { unhide(undo.id); put(undo); setOpen(undo.id); setUndo(null); }}>Undo</button></div>}
    </div>
  );
}
