"use client";
import type { JobType, Mode, Options, Prefs, Profile, Seniority } from "../lib/types";
import { MODES, SENIORITY, TYPES } from "../lib/format";
import { useApi } from "../lib/hooks";
import { TagInput, Toggles } from "./ui";

/** Sensible starting preferences, read from the resume. Everything stays editable. */
export function guessPrefs(profile: Profile, current: Prefs): Prefs {
  const titles = profile.suggested.filter((s) => s.score >= 0.45).slice(0, 2).map((s) => s.title);
  return {
    ...current, titles: titles.length ? titles : profile.suggested.slice(0, 1).map((s) => s.title), types: profile.seniority === "student" ? ["internship"] : profile.seniority === "entry" ? ["full-time", "internship"] : ["full-time"],
    countries: profile.contact.country ? [profile.contact.country] : [], cities: [], modes: [], needs_visa: false, seniority: null, extra_skills: [], removed_skills: [],
  };
}

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Gurugram", "Noida", "Hyderabad", "Pune", "Chennai", "Kolkata", "Ahmedabad", "San Francisco", "New York", "Seattle", "Austin", "Boston", "London", "Berlin", "Munich", "Amsterdam", "Dublin", "Paris", "Singapore", "Toronto", "Vancouver", "Sydney", "Dubai", "Tokyo"];

export function PrefsForm({ profile, prefs, onChange }: { profile: Profile; prefs: Prefs; onChange: (p: Partial<Prefs>) => void }) {
  const { data: options } = useApi<Options>("options");
  const countries = options?.countries || [];
  const nameOf = (code: string) => countries.find((c) => c.code === code)?.name || new Intl.DisplayNames(["en"], { type: "region" }).of(code) || code;
  const extra = prefs.cities.length > 0 || prefs.modes.length > 0 || prefs.needs_visa;
  return (
    <div className="grid gap-9">
      <TagInput label="Job titles" value={prefs.titles} onChange={(titles) => onChange({ titles })} options={options?.titles || []} free max={5} placeholder="Data Analyst" suggestions={profile.suggested.map((s) => s.title)} />
      <Toggles<JobType> label="Type" options={Object.entries(TYPES) as [JobType, string][]} value={prefs.types} onChange={(types) => onChange({ types })} />
      <TagInput label="Countries" value={prefs.countries.map(nameOf)} onChange={(names) => onChange({ countries: names.map((n) => countries.find((c) => c.name === n)?.code || prefs.countries.find((c) => nameOf(c) === n)).filter((c): c is string => Boolean(c)) })}
        options={countries.map((c) => c.name)} placeholder="Anywhere" max={8} />
      <details className="more" open={extra || undefined}>
        <summary>More options</summary>
        <div className="mt-6 grid gap-9">
          <TagInput label="Cities to prefer" value={prefs.cities} onChange={(cities) => onChange({ cities })} options={CITIES} free placeholder="Any" max={6} />
          <Toggles<Mode> label="Work setup" options={(["remote", "hybrid", "onsite"] as Mode[]).map((m) => [m, MODES[m]])} value={prefs.modes} onChange={(modes) => onChange({ modes })} />
          <Toggles<Seniority> label="Where you are now" options={Object.entries(SENIORITY) as [Seniority, string][]} value={[prefs.seniority || profile.seniority]} onChange={(v) => onChange({ seniority: v.at(-1) || null })} />
          <label className="flex w-fit items-center gap-2.5"><input type="checkbox" className="size-4 accent-[var(--ink)]" checked={prefs.needs_visa} onChange={(e) => onChange({ needs_visa: e.target.checked })} />I need visa sponsorship to work abroad</label>
        </div>
      </details>
    </div>
  );
}
