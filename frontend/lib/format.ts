import type { Job, JobType, Seniority, Stage, Verdict } from "./types";

export const TYPES: Record<JobType, string> = { internship: "Internship", "full-time": "Full-time", "part-time": "Part-time", contract: "Contract" };
export const MODES: Record<string, string> = { remote: "Remote", hybrid: "Hybrid", onsite: "On-site", unknown: "Setup not stated" };
export const LEVELS: Record<string, string> = { intern: "Internship", entry: "Entry level", mid: "Mid level", senior: "Senior", lead: "Lead" };
export const SENIORITY: Record<Seniority, string> = { student: "Student", entry: "New graduate", mid: "2–5 years", senior: "5+ years" };
export const STAGES: Record<Stage, string> = { saved: "Saved", applied: "Applied", interview: "Interviewing", offer: "Offer", closed: "Closed" };
export const VERDICTS: Record<Verdict, string> = { strong: "Strong match", good: "Good match", stretch: "Stretch", "long shot": "Long shot" };
/** The same thresholds the matching engine uses. */
export const MEANING: Record<Verdict, string> = { strong: "a strong match", good: "a good match", stretch: "a stretch", "long shot": "a long shot" };
export const SOURCES: Record<string, string> = { greenhouse: "Greenhouse", lever: "Lever", ashby: "Ashby", smartrecruiters: "SmartRecruiters", keka: "Keka", workable: "Workable", simplify: "Simplify tracker", himalayas: "Himalayas", remotive: "Remotive", remoteok: "Remote OK", jobicy: "Jobicy", arbeitnow: "Arbeitnow", weworkremotely: "We Work Remotely", hackernews: "Hacker News", pasted: "Pasted by you" };

export const number = (n: number) => n.toLocaleString("en-US");
export const plural = (n: number, one: string, many = one + "s") => `${number(n)} ${n === 1 ? one : many}`;

export function ago(seconds: number | null, verb = ""): string {
  if (!seconds) return "";
  const days = Math.floor((Date.now() / 1000 - seconds) / 86400);
  const text = days <= 0 ? "today" : days === 1 ? "yesterday" : days < 14 ? `${days} days ago` : days < 60 ? `${Math.round(days / 7)} weeks ago` : `${Math.round(days / 30)} months ago`;
  return verb ? `${verb} ${text}` : text;
}
export function hoursAgo(seconds: number): string {
  const minutes = Math.max(0, Math.round((Date.now() / 1000 - seconds) / 60));
  return minutes < 2 ? "just now" : minutes < 60 ? `${minutes} min ago` : minutes < 60 * 36 ? `${plural(Math.round(minutes / 60), "hour")} ago` : `${Math.round(minutes / 1440)} days ago`;
}
export function place(job: Pick<Job, "places" | "mode" | "openings">): string {
  const first = (job.places[0] || "").replace(/^In-Office$/i, "");
  const more = job.places.length > 1 ? ` +${job.places.length - 1}` : "";
  return (first || MODES[job.mode]) + more;
}
export const day = (seconds: number) => new Date(seconds * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** The same search on sites that don't offer a public API, opened in a new tab. */
export function elsewhere(title: string, country: string, intern: boolean) {
  const q = encodeURIComponent(intern && !/intern/i.test(title) ? `${title} intern` : title), where = encodeURIComponent(country);
  const slug = title.toLowerCase().replace(/\b(intern|internship)\b/g, "").trim().replace(/[^a-z0-9]+/g, "-");
  return [
    { name: "LinkedIn", url: `https://www.linkedin.com/jobs/search/?keywords=${q}&location=${where}&f_TPR=r604800` },
    ...(country === "India" || !country ? [{ name: "Internshala", url: `https://internshala.com/internships/${slug}-internship/` }, { name: "Naukri", url: `https://www.naukri.com/${slug}${intern ? "-internship" : ""}-jobs` }] : []),
    { name: "Indeed", url: `https://${country === "India" ? "in" : "www"}.indeed.com/jobs?q=${q}&l=${where}` },
    { name: "Google Jobs", url: `https://www.google.com/search?q=${q}+jobs+${where}&udm=8` },
  ];
}
