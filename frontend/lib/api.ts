import type { Prefs, Profile } from "./types";

export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/${path}`, init);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError("Couldn't reach the server. Check your connection and try again.", 0);
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(body?.error || "Something went wrong. Try again in a moment.", response.status);
  return body as T;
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
