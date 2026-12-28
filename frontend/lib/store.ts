"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { ApiError, post, slim } from "./api";
import { dropOriginal } from "./files";
import type { Job, Match, MatchResponse, Prefs, Profile, Stage, Tracked, Version } from "./types";

export const emptyPrefs: Prefs = { titles: [], types: ["internship"], countries: [], cities: [], modes: [], needs_visa: false, seniority: null, extra_skills: [], removed_skills: [] };

interface Saved {
  profile: Profile | null; prefs: Prefs; tracked: Record<string, Tracked>; hidden: string[]; visit: number; lastVisit: number; ready: boolean;
  setProfile: (p: Profile) => void; updateProfile: (p: Profile) => void; keepVersion: (id: string, v: Version) => void; setPrefs: (p: Partial<Prefs>) => void; track: (job: Job & { score?: number }, stage?: Stage) => void; untrack: (id: string) => void;
  patchTracked: (id: string, patch: Partial<Pick<Tracked, "stage" | "note" | "follow">>) => void; hide: (id: string) => void; unhide: (id: string) => void; restore: (t: Record<string, Tracked>) => void; wipe: () => void;
}

/** Everything personal lives here, in localStorage, and nowhere else. */
export const useSaved = create<Saved>()(
  persist(
    (set) => ({
      profile: null, prefs: emptyPrefs, tracked: {}, hidden: [], visit: 0, lastVisit: 0, ready: false,
      setProfile: (profile) => set((s) => ({ profile, prefs: { ...s.prefs, extra_skills: [], removed_skills: [], seniority: null } })),
      updateProfile: (profile) => set({ profile }),
      keepVersion: (id, version) => set((s) => s.tracked[id] ? { tracked: { ...s.tracked, [id]: { ...s.tracked[id], version, updated: Date.now() } } } : {}),
      setPrefs: (patch) => set((s) => ({ prefs: { ...s.prefs, ...patch } })),
      track: (full, stage = "saved") => set((s) => {
        // Keep the listing, not the description or the score breakdown: browser storage is small.
        const { id, title, company, url, source, also, places, countries, worldwide, mode, type, level, years, years_max, need, nice, pay_label, posted, deadline, degrees, grad, visa, season, thin, openings, role, score } = full;
        const job = { id, title, company, url, source, also, places, countries, worldwide, mode, type, level, years, years_max, need, nice, pay_label, posted, deadline, degrees, grad, visa, season, thin, openings, role, score };
        const now = Date.now(), old = s.tracked[job.id];
        return { tracked: { ...s.tracked, [job.id]: old ? { ...old, stage, updated: now } : { job, stage, added: now, updated: now, note: "", follow: "" } } };
      }),
      untrack: (id) => set((s) => { const tracked = { ...s.tracked }; delete tracked[id]; return { tracked }; }),
      patchTracked: (id, patch) => set((s) => s.tracked[id] ? { tracked: { ...s.tracked, [id]: { ...s.tracked[id], ...patch, updated: Date.now() } } } : {}),
      hide: (id) => set((s) => ({ hidden: [...s.hidden.filter((h) => h !== id), id].slice(-500) })),
      unhide: (id) => set((s) => ({ hidden: s.hidden.filter((h) => h !== id) })),
      restore: (tracked) => set((s) => ({ tracked: { ...s.tracked, ...tracked } })),
      wipe: () => { useSearch.getState().reset(); dropOriginal(); set({ profile: null, prefs: emptyPrefs, tracked: {}, hidden: [], lastVisit: 0 }); },
    }),
    {
      name: "internai.v4", version: 1,
      partialize: ({ profile, prefs, tracked, hidden, visit, lastVisit }) => ({ profile, prefs, tracked, hidden, visit, lastVisit }),
      // Hydrated from Shell after mount, so server and client render the same first frame.
      skipHydration: true,
    },
  ),
);

let hydrating = false;
export async function hydrate() {
  if (hydrating) return;
  hydrating = true;
  await useSaved.persist.rehydrate();
  const { visit, lastVisit } = useSaved.getState(), now = Date.now();
  // A visit ends after half an hour away; "new" means posted since the one before.
  useSaved.setState({ ready: true, visit: now, lastVisit: now - visit > 30 * 60_000 ? visit : lastVisit });
}

interface Search {
  key: string; jobs: Match[]; data: MatchResponse | null; loading: boolean; error: string; live: "idle" | "loading" | "done" | "error"; liveCount: number;
  run: (force?: boolean) => Promise<void>; drop: (id: string) => void; put: (job: Match) => void; reset: () => void;
}

const rank = (job: Match) => job.score + (job.posted ? 0.6 * Math.exp(-(Date.now() / 1000 - job.posted) / 86400 / 45) : 0);
let controller: AbortController | null = null;

export const useSearch = create<Search>()((set, get) => ({
  key: "", jobs: [], data: null, loading: false, error: "", live: "idle", liveCount: 0,
  reset: () => { controller?.abort(); set({ key: "", jobs: [], data: null, loading: false, error: "", live: "idle", liveCount: 0 }); },
  drop: (id) => set((s) => ({ jobs: s.jobs.filter((j) => j.id !== id) })),
  put: (job) => set((s) => ({ jobs: merge(s.jobs.filter((j) => j.id !== job.id), [job]) })),
  run: async (force = false) => {
    const { profile, prefs, hidden, tracked } = useSaved.getState();
    if (!profile) return;
    const key = JSON.stringify([prefs, profile.words, profile.skills.length, profile.contact.name]);
    if (!force && key === get().key && !get().error) return;
    controller?.abort();
    controller = new AbortController();
    const { signal } = controller;
    set({ key, loading: true, error: "", live: "loading", liveCount: 0, ...(get().data ? {} : { jobs: [] }) });
    const body = { profile: slim(profile), prefs, hidden: hidden.slice(-500), liked: Object.keys(tracked).slice(-200) };
    // The crawl answers in milliseconds; the live web search joins in when it lands.
    const live = post<{ jobs: Match[] }>("live", body, signal).then((r) => r.jobs, (e) => { if (signal.aborted) throw e; return null; });
    live.catch(() => {});
    try {
      const data = await post<MatchResponse>("match", body, signal);
      set({ data, jobs: data.jobs, loading: false });
      const found = await live;
      if (signal.aborted) return;
      const known = new Set(data.jobs.map((j) => j.id));
      const fresh = (found || []).filter((j) => !known.has(j.id));
      set((s) => ({ jobs: merge(s.jobs, fresh), live: found ? "done" : "error", liveCount: fresh.length }));
    } catch (error) {
      if (signal.aborted) return;
      set({ loading: false, live: "idle", error: error instanceof ApiError ? error.message : "Something went wrong. Try again." });
    }
  },
}));

/** Slot new jobs into an already ranked list without disturbing its order. */
function merge(ranked: Match[], extra: Match[]): Match[] {
  let floor = Infinity;
  const keyed = ranked.map((job) => ({ job, key: (floor = Math.min(floor, rank(job))) }));
  return [...keyed, ...extra.map((job) => ({ job, key: rank(job) }))].sort((a, b) => b.key - a.key).map((k) => k.job);
}
