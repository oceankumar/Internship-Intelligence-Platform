export type JobType = "internship" | "full-time" | "part-time" | "contract";
export type Mode = "remote" | "hybrid" | "onsite";
export type Seniority = "student" | "entry" | "mid" | "senior";
export type Verdict = "strong" | "good" | "stretch" | "long shot";

export interface Skill { name: string; category: string; count: number; places: string[]; proof: string | null; strength: 1 | 2 | 3 }
export interface Check { id: string; title: string; status: "pass" | "warn" | "fail"; weight: number; earned: number; detail: string; examples: string[] }
export interface Profile {
  contact: { name: string | null; email: string | null; phone: string | null; linkedin: string | null; github: string | null; links: string[]; city: string | null; country: string | null };
  summary: string;
  education: { degree: string | null; school: string | null; end_year: number | null; score: string | null }[];
  experience: { title: string; org: string | null; start: string | null; end: string | null; months: number | null; bullets: string[] }[];
  projects: { name: string; bullets: string[]; skills: string[] }[];
  skills: Skill[];
  months: number; professional_months: number; seniority: Seniority; grad_year: number | null; pages: number; words: number;
  suggested: { id: string; title: string; score: number; because: string[] }[];
  chunks: { label: string; kind: string; text: string }[];
  text: string;
  review: { score: number; checks: Check[]; proven: string[]; unproven: string[] };
  sample: boolean;
}
export interface Prefs { titles: string[]; types: JobType[]; countries: string[]; cities: string[]; modes: Mode[]; needs_visa: boolean; seniority: Seniority | null; extra_skills: string[]; removed_skills: string[] }
export interface Parts { skills: number; role: number; semantic: number; level: number; location: number }
export interface Job {
  id: string; title: string; company: string; url: string; source: string; also: string[]; places: string[]; countries: string[]; worldwide: boolean;
  mode: Mode | "unknown"; type: JobType; level: string; years: number | null; years_max: number | null; need: string[]; nice: string[]; pay_label: string | null;
  posted: number | null; deadline: number | null; degrees: string[]; grad: number[]; visa: "yes" | "no" | null; season: string | null; thin: boolean; openings: number; role: string | null;
}
export interface Match extends Job {
  score: number; verdict: Verdict; parts: Parts; assumed: boolean; cautions: string[]; have: string[]; near: { skill: string; via: string }[]; missing: string[]; bonus: string[];
  proof: { label: string; kind: string } | null; live?: boolean; text?: string;
}
export interface GapItem { skill: string; category: string; share: number; jobs: number; have: boolean; strength: number; related: string | null; unlocks: number; lift: number; learn: string | null }
export interface MatchResponse {
  jobs: Match[]; stats: { scanned: number; eligible: number; scored: number; ms: number; good: number; strong: number; built_at: number };
  gaps: { pool: number; demand: GapItem[]; learn: GapItem[]; scope: "search" | "worldwide" }; widen: { label: string; patch: Partial<Prefs>; gain: number }[]; targets: { id: string; name: string }[];
}
export interface Mark { start: number; end: number; skill: string; kind: "have" | "near" | "missing" }
export interface Detail { job: Job | null; text: string; marks: Mark[]; similar: Job[] }
export interface Kit {
  lead: { text: string; kind: string; from: string; fit: number }[]; keywords: { covered: string[]; show_usage: string[]; related: { skill: string; via: string }[]; missing: string[] };
  questions: { skill: string | null; question: string; gap: boolean }[]; prepare: { skill: string; learn: string }[]; letter: string; message: string;
}
export type Stage = "saved" | "applied" | "interview" | "offer" | "closed";
export interface Version { name: string; text: string; saved: number; edits: number }
export interface Tracked { job: Job & { score?: number }; stage: Stage; added: number; updated: number; note: string; follow: string; version?: Version }
export interface Edit { id: string; kind: "summary" | "bullet" | "skills"; before: string; after: string; why: string; check: boolean }
export interface Tailored { text: string; edits: Edit[]; before: { ats: number; job?: Match }; after: { ats: number; job?: Match }; missing: string[]; job: { id: string; title: string; company: string; url: string; need: string[]; text: string } | null }
export interface Verdicted { status: "found" | "not-found" | "listing" | "short" | "unknown" | "no-link"; link: string | null; job: Job | null; seen: number; signs: { sign: string; why: string; quote: string }[] }
export interface Status {
  jobs: number; internships: number; companies: number; countries: number; built_at: number; raw: number; crawl_seconds: number; origin: string; skills: number; roles: number; boards: number; feeds: number;
  sources: { id: string; name: string; listed: number; seen: number; boards: number | null; failed: number }[];
}
export interface Options { titles: string[]; skills: string[]; countries: { code: string; name: string; jobs: number }[]; roles: { id: string; name: string }[] }
export interface Insights {
  total: number; internships: number; described: number; companies: number; skills: { name: string; count: number; share: number }[]; roles: { id: string; name: string; count: number }[];
  countries: { code: string; name: string; count: number }[]; companies_top: { name: string; count: number }[]; modes: Record<string, number>; levels: Record<string, number>; weeks: number[];
  intern_pay: Pay | null; pay: Pay | null; with_pay: number;
}
export interface Pay { median: number; count: number; currency: string; period: string }
