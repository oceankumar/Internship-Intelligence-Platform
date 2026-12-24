import type { Prefs, Profile } from "./types";

export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

const LIMIT = 20_000;

/** Every endpoint only reads or computes, so a request that stalls is safe to send again, once. */
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const last = attempt > 0, limit = AbortSignal.timeout(LIMIT);
    try {
      const response = await fetch(`/api/${path}`, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, limit]) : limit });
      const body = await response.json().catch(() => null);
      if (response.ok) return body as T;
      if (response.status < 502 || last) throw new ApiError(body?.error || "Something went wrong. Try again in a moment.", response.status);
    } catch (error) {
      if (init?.signal?.aborted || error instanceof ApiError) throw error;
      if (last) throw new ApiError("The server didn't answer. Check your connection and try again.", 0);
    }
  }
}

export const post = <T,>(path: string, body: unknown, signal?: AbortSignal) =>
  api<T>(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });

/** Only what matching needs leaves the browser: never the name, email, phone or full résumé text. */
export function slim(profile: Profile) {
  return {
    skills: profile.skills.map(({ name, strength }) => ({ name, strength })),
    chunks: profile.chunks.map((c) => ({ ...c, label: c.label.slice(0, 300), text: c.text.slice(0, 1200) })),
    suggested: profile.suggested.map(({ id, score }) => ({ id, score })),
    seniority: profile.seniority, professional_months: profile.professional_months, grad_year: profile.grad_year, contact: { country: profile.contact.country },
  };
}
export function slimForKit(profile: Profile) {
  return {
    ...slim(profile),
    experience: profile.experience.map(({ title, org, bullets }) => ({ title: title.slice(0, 300), org, bullets: bullets.map((b) => b.slice(0, 900)) })),
    projects: profile.projects.map(({ name, bullets }) => ({ name, bullets: bullets.map((b) => b.slice(0, 900)) })),
    education: profile.education.map(({ degree, school }) => ({ degree, school })),
  };
}
export const mySkills = (profile: Profile, prefs: Prefs) =>
  [...new Set([...profile.skills.map((s) => s.name), ...prefs.extra_skills])].filter((s) => !prefs.removed_skills.includes(s));
