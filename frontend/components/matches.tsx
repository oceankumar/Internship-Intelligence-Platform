"use client";
import { ArrowUpRight, Pencil, RefreshCw, Search, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { elsewhere, hoursAgo, MODES, number, plural, TYPES } from "../lib/format";
import { emptyPrefs, useSaved, useSearch } from "../lib/store";
import type { Job, Match } from "../lib/types";
import { JobDetail, JobRow } from "./job";
import { guessPrefs, PrefsForm } from "./prefs";
import { Upload } from "./start";
import { Notice, Page, Spinner } from "./ui";

type Sort = "best" | "new" | "pay";
const DAY = 86400;
const PAGE = 40;

export function NeedResume({ title, lead }: { title: string; lead: string }) {
  const { setProfile, setPrefs } = useSaved();
  return <Page narrow title={title} lead={lead}><Upload onProfile={(p) => { setProfile(p); setPrefs(guessPrefs(p, emptyPrefs)); }} /></Page>;
}

export function Matches() {
  const { ready, profile, prefs, setPrefs, hide, unhide, lastVisit } = useSaved();
  const { jobs, data, loading, error, live, liveCount, run, drop, put } = useSearch();
  const [editing, setEditing] = useState(false), [sort, setSort] = useState<Sort>("best"), [query, setQuery] = useState(""), [open, setOpen] = useState<string | null>(null), [showing, setShowing] = useState(false), [shown, setShown] = useState(PAGE), [undo, setUndo] = useState<Match | null>(null);
  const [only, setOnly] = useState({ remote: false, week: false, pay: false, fit: false });
  const listTop = useRef<HTMLDivElement>(null), scroll = useRef(0);

  useEffect(() => { if (ready && profile && !editing) run(); }, [ready, profile, prefs, editing, run]);
  useEffect(() => { setShown(PAGE); }, [query, only, sort, data]);
  useEffect(() => { if (!undo) return; const t = setTimeout(() => setUndo(null), 7000); return () => clearTimeout(t); }, [undo]);

  const list = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean), now = Date.now() / 1000;
    const out = jobs.filter((j) => {
      if (only.remote && j.mode !== "remote") return false;
      if (only.week && !(j.posted && now - j.posted < 7 * DAY)) return false;
      if (only.pay && !j.pay_label) return false;
      if (only.fit && j.score < 64) return false;
      const hay = `${j.title} ${j.company} ${j.places.join(" ")} ${j.need.join(" ")} ${j.nice.join(" ")}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
    if (sort === "new") out.sort((a, b) => (b.posted || 0) - (a.posted || 0));
    if (sort === "pay") out.sort((a, b) => Number(Boolean(b.pay_label)) - Number(Boolean(a.pay_label)) || b.score - a.score);
    return out;
  }, [jobs, only, query, sort]);
  const current = list.find((j) => j.id === open) || jobs.find((j) => j.id === open) || list[0];

  if (!ready) return <Loading />;
  if (!profile) return <NeedResume title="Add your résumé to see matches" lead="It takes one upload. Everything after that is built from it." />;
  if (editing) return (
    <Page narrow title="Edit your search" lead="Matches update when you close this."><PrefsForm profile={profile} prefs={prefs} onChange={setPrefs} />
      <button className="btn btn-ink mt-8 !min-h-[46px] !px-6" disabled={!prefs.titles.length} onClick={() => { setEditing(false); setOpen(null); }}>Show matches</button></Page>
  );
  const openJob = (id: string) => { scroll.current = window.scrollY; setOpen(id); setShowing(true); if (window.innerWidth < 1024) window.scrollTo(0, 0); else document.getElementById("detail")?.scrollTo(0, 0); };
  const back = () => { setShowing(false); requestAnimationFrame(() => window.scrollTo(0, scroll.current)); };
  const dismiss = (job: Match) => { const i = list.findIndex((j) => j.id === job.id); hide(job.id); drop(job.id); setUndo(job); setOpen(list[i + 1]?.id || list[i - 1]?.id || null); if (showing) back(); };
  const similar = (job: Job) => { const known = jobs.find((j) => j.id === job.id); if (known) openJob(known.id); else window.open(job.url, "_blank", "noopener"); };
  const good = (data?.stats.good || 0) + jobs.filter((j) => j.live && j.score >= 64).length;
  const country = prefs.countries.length === 1 ? new Intl.DisplayNames(["en"], { type: "region" }).of(prefs.countries[0]) || "" : "";
  const filters: [keyof typeof only, string][] = [["fit", "Good fit"], ["remote", "Remote"], ["week", "This week"], ["pay", "Shows pay"]];

  return (
    <div className="mx-auto max-w-[1320px] lg:px-6">
      <div className={`px-4 pb-4 pt-6 sm:px-6 lg:px-0 ${showing ? "hidden lg:block" : ""}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[27px] font-bold leading-tight sm:text-[32px]">{data ? <>{number(good)} good {good === 1 ? "match" : "matches"} for you</> : "Finding your matches"}</h1>
            <p className="mt-1.5 text-[15px] text-ink-2" aria-live="polite">
              {data ? <>Scored {number(data.stats.scanned)} roles, refreshed {hoursAgo(data.stats.built_at)}. {live === "loading" ? <span className="inline-flex items-center gap-1.5"><Spinner size={13} />Searching the web for more</span> : live === "done" ? (liveCount ? <span className="font-semibold text-ink">{plural(liveCount, "more role")} found live just now.</span> : "Live search found nothing new.") : live === "error" ? "Live search didn’t respond this time." : ""}</> : "Comparing your résumé with every open role."}
            </p>
          </div>
          <div className="flex gap-2"><button className="btn btn-quiet !px-2.5" aria-label="Refresh matches" onClick={() => run(true)} disabled={loading}><RefreshCw size={17} className={loading ? "spin" : ""} /></button><button className="btn btn-line" onClick={() => setEditing(true)}><Pencil size={15} />Edit search</button></div>
        </div>
        <button className="mt-3 text-left text-[15px] leading-relaxed text-ink-2 hover:text-ink" onClick={() => setEditing(true)} aria-label="Edit search">
          <b className="font-semibold text-ink">{prefs.titles.join(", ")}</b>. {prefs.types.map((t) => TYPES[t]).join(", ") || "Any type"}. {[...prefs.cities, ...prefs.countries.map((c) => new Intl.DisplayNames(["en"], { type: "region" }).of(c))].join(", ") || "Anywhere"}{prefs.modes.length > 0 && `. ${prefs.modes.map((m) => MODES[m]).join(", ")}`}
          {profile.sample && <span className="ml-2 text-ink-3">Using a sample résumé.</span>}
        </button>
      </div>
      {error && <div className="px-4 pb-4 sm:px-6 lg:px-0"><Notice tone="bad" action={<button className="btn btn-line" onClick={() => run(true)}>Try again</button>}>{error}</Notice></div>}
      <div className="lg:grid lg:grid-cols-[430px_1fr] lg:gap-5 lg:pb-6">
        <section ref={listTop} aria-label="Matches" className={`${showing ? "hidden lg:block" : ""}`}>
          <div className="border-y border-line bg-sheet lg:rounded-t-[14px] lg:border-x">
            <div className="flex items-center gap-2 px-4 pt-3 sm:px-5"><Search size={16} className="shrink-0 text-ink-3" /><input type="search" aria-label="Filter by title, company or skill" placeholder="Filter by title, company or skill" className="min-w-0 flex-1 bg-transparent py-1 outline-none placeholder:text-ink-3" value={query} onChange={(e) => setQuery(e.target.value)} />
              <select aria-label="Sort by" className="cursor-pointer bg-transparent text-right text-[14px] font-medium" value={sort} onChange={(e) => setSort(e.target.value as Sort)}><option value="best">Best match</option><option value="new">Newest</option><option value="pay">Pay shown first</option></select></div>
            <div className="flex gap-1.5 overflow-x-auto px-4 py-3 sm:px-5" role="group" aria-label="Quick filters">{filters.map(([key, label]) => <button key={key} className="chip !min-h-[30px] shrink-0 !px-2.5 !text-[13.5px]" aria-pressed={only[key]} onClick={() => setOnly({ ...only, [key]: !only[key] })}>{label}</button>)}</div>
          </div>
          <div className="border-b border-line bg-sheet lg:max-h-[calc(100dvh-7.5rem)] lg:overflow-y-auto lg:rounded-b-[14px] lg:border-x">
            {loading && !jobs.length ? <Rows /> : list.slice(0, shown).map((job) => <JobRow key={job.id} job={job} active={current?.id === job.id} onOpen={() => openJob(job.id)} isNew={Boolean(lastVisit && job.posted && job.posted * 1000 > lastVisit)} />)}
            {!loading && !error && data && !list.length && <div className="px-5 py-10 text-center"><p className="font-semibold">{jobs.length ? "Nothing matches those filters" : "No open roles fit this search yet"}</p><p className="mt-1 text-ink-2">{jobs.length ? "Clear a filter to see the rest." : "Loosen it below, or change what you’re looking for."}</p>{jobs.length > 0 && <button className="btn btn-line mt-4" onClick={() => { setQuery(""); setOnly({ remote: false, week: false, pay: false, fit: false }); }}>Clear filters</button>}</div>}
            {list.length > shown && <div className="p-4"><button className="btn btn-line w-full" onClick={() => setShown(shown + PAGE)}>Show {Math.min(PAGE, list.length - shown)} more</button></div>}
            {data && list.length <= shown && (
              <div className="grid gap-6 border-t border-line px-5 py-6">
                {data.widen.length > 0 && <div><h2 className="font-bold">Loosen the search</h2><div className="mt-2.5 grid gap-2">{data.widen.map((w) => <button key={w.label} className="flex items-center justify-between gap-3 rounded-lg border border-line-2 px-3.5 py-2.5 text-left font-medium hover:border-ink-3 hover:bg-sunk" onClick={() => { setPrefs(w.patch); setOpen(null); }}><span>{w.label}</span><span className="shrink-0 text-[14px] text-ink-2">{number(w.gain)} more</span></button>)}</div></div>}
                <div><h2 className="font-bold">Same search elsewhere</h2><p className="mt-0.5 text-[14px] text-ink-2">These sites have no public feed, so check them directly.</p><ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">{elsewhere(prefs.titles[0] || "", country, prefs.types.includes("internship")).map((s) => <li key={s.name}><a className="link inline-flex items-center gap-1" href={s.url} target="_blank" rel="noopener">{s.name}<ArrowUpRight size={14} /></a></li>)}</ul></div>
              </div>
            )}
          </div>
        </section>
        <section id="detail" aria-label="Selected job" className={`sheet px-4 py-6 max-lg:rounded-none max-lg:border-x-0 sm:px-8 sm:py-8 lg:sticky lg:top-[4.5rem] lg:max-h-[calc(100dvh-5.5rem)] lg:overflow-y-auto ${showing ? "" : "hidden lg:block"}`}>
          {current ? <JobDetail job={current} onBack={back} onHide={() => dismiss(current)} onOpenSimilar={similar} /> : loading ? <div className="grid gap-4"><div className="skeleton h-9 w-3/4" /><div className="skeleton h-5 w-1/2" /><div className="skeleton mt-6 h-40" /></div> : <p className="py-16 text-center text-ink-2">Pick a role to see how it fits. <Link className="link" href="/check">Or check one you found yourself.</Link></p>}
        </section>
      </div>
      {undo && <div role="status" className="fixed inset-x-4 bottom-20 z-40 mx-auto flex w-fit max-w-full items-center gap-4 rounded-xl bg-ink px-4 py-2.5 text-paper shadow-sheet md:bottom-6"><span className="truncate">Hidden. We&rsquo;ll show fewer like it.</span><button className="font-semibold underline underline-offset-4" onClick={() => { unhide(undo.id); put(undo); setOpen(undo.id); setUndo(null); }}>Undo</button><button aria-label="Dismiss" onClick={() => setUndo(null)}><X size={16} /></button></div>}
    </div>
  );
}

const Rows = () => <div aria-label="Loading matches">{Array.from({ length: 8 }, (_, i) => <div key={i} className="grid grid-cols-[46px_1fr] gap-3 border-b border-line px-5 py-4"><div className="skeleton h-6" /><div className="grid gap-2"><div className="skeleton h-4 w-4/5" /><div className="skeleton h-3.5 w-1/2" /></div></div>)}</div>;
const Loading = () => <div className="mx-auto max-w-[1320px] px-6 py-10"><div className="skeleton h-9 w-72" /><div className="skeleton mt-4 h-5 w-96 max-w-full" /></div>;
