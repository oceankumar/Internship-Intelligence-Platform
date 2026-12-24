"""The matching engine.

Every posting in the index is scored against one person in two passes:

1. Recall, vectorised over the whole index: role-family fit, embedding similarity
   between resume passages and postings, BM25 on the wanted titles, hard constraints.
2. Precision on the best few thousand: requirement-by-requirement skill coverage with
   transfer credit, seniority, location, visa and graduation rules.

Scores are deterministic, and each comes back with the parts that produced it.
"""

from __future__ import annotations

import time
from dataclasses import dataclass, field

import numpy as np

from .embedder import Embedder
from .geo import COUNTRIES, parse_location
from .index import LEVELS, MODES, ROLE_IDS, TYPES, Index
from .roles import ROLES, classify_title, similarity
from .taxonomy import LOW_SIGNAL, SOFT, canonical, transfer

WEIGHTS = {"skills": 34, "role": 28, "semantic": 16, "level": 13, "location": 9}
POOL = 2600
ROLE_CAP = 0.4
# Calibrated on the live index: roughly its 20th percentile and its best matches.
SEMANTIC_FLOOR, SEMANTIC_RANGE = 0.22, 0.52


@dataclass(slots=True)
class Person:
    """What the matcher needs to know, distilled from the resume and stated preferences."""

    skills: dict[str, int]
    targets: dict[str, float]
    titles: list[str] = field(default_factory=list)
    vectors: np.ndarray | None = None
    chunks: list[dict] = field(default_factory=list)
    seniority: str = "student"
    years: float = 0.0
    grad_year: int | None = None
    types: list[str] = field(default_factory=list)
    countries: list[str] = field(default_factory=list)
    cities: list[str] = field(default_factory=list)
    modes: list[str] = field(default_factory=list)
    needs_visa: bool = False
    home: str | None = None
    closest: dict[str, tuple[float, str | None]] = field(default_factory=dict)

    def nearest(self, skill: str) -> tuple[float, str | None]:
        """Best related skill this person has. Remembered, because postings ask for the same things."""
        found = self.closest.get(skill)
        if found is None:
            found = max(((transfer(mine, skill), mine) for mine in self.skills), key=lambda x: x[0], default=(0.0, None))
            self.closest[skill] = found
        return found


def make_person(profile: dict, prefs: dict, embedder: Embedder | None) -> Person:
    skills = {canonical(s["name"]): int(s.get("strength", 1)) for s in profile.get("skills", [])}
    for name in prefs.get("extra_skills") or []:
        skills.setdefault(canonical(name), 1)
    for name in prefs.get("removed_skills") or []:
        skills.pop(canonical(name), None)
    titles = [t.strip() for t in prefs.get("titles") or [] if t.strip()][:6]
    targets: dict[str, float] = {}
    for title in titles:
        for rid, confidence in classify_title(title):
            targets[rid] = max(targets.get(rid, 0), min(1.0, confidence / 0.95))
    if not targets:
        for s in (profile.get("suggested") or [])[:3]:
            targets[s["id"]] = max(0.55, min(1.0, s["score"] + 0.2))
    chunks = (profile.get("chunks") or [])[:12]
    texts = [c["text"] for c in chunks]
    if titles:
        core = ", ".join(s for s in list(skills)[:14] if s not in SOFT)
        texts = [f"{t}. Skills: {core}" if core else t for t in titles] + texts
        chunks = [{"label": t, "kind": "title", "text": t} for t in titles] + chunks
    vectors = embedder.encode([t[:900] for t in texts]) if embedder and texts else None
    return Person(
        skills=skills, targets=targets, titles=titles, vectors=vectors, chunks=chunks, seniority=prefs.get("seniority") or profile.get("seniority") or "student", years=(profile.get("professional_months") or 0) / 12,
        grad_year=profile.get("grad_year"), types=prefs.get("types") or [], countries=[c for c in prefs.get("countries") or [] if c in COUNTRIES], cities=[c.lower() for c in prefs.get("cities") or []],
        modes=prefs.get("modes") or [], needs_visa=bool(prefs.get("needs_visa")), home=(profile.get("contact") or {}).get("country"))


# How suitable each posting level is for each kind of candidate.
_LEVEL_FIT = {
    "student": {"intern": 1.0, "entry": 0.72, "mid": 0.32, "senior": 0.05, "lead": 0.02},
    "entry": {"intern": 0.74, "entry": 1.0, "mid": 0.58, "senior": 0.12, "lead": 0.04},
    "mid": {"intern": 0.12, "entry": 0.62, "mid": 1.0, "senior": 0.62, "lead": 0.3},
    "senior": {"intern": 0.02, "entry": 0.2, "mid": 0.72, "senior": 1.0, "lead": 0.85},
}


def target_vector(targets: dict[str, float]) -> np.ndarray:
    return np.array([max((conf * similarity(t, rid) for t, conf in targets.items()), default=0.0) for rid in ROLE_IDS], dtype=np.float32)


def skill_fit(person: Person, need: list[str], nice: list[str], weights: dict[str, float]) -> tuple[float, dict]:
    """Weighted share of the stated requirements this person covers, with partial credit."""
    have, near, missing, total, earned = [], [], [], 0.0, 0.0
    for rank, skill in enumerate(need):
        weight = weights.get(skill, 0.8) * (1.0 if rank < 6 else 0.65)
        total += weight
        strength = person.skills.get(skill)
        if strength:
            have.append(skill)
            earned += weight * (0.86, 0.95, 1.0)[min(strength, 3) - 1]
            continue
        best, via = person.nearest(skill)
        if best:
            near.append({"skill": skill, "via": via})
            earned += weight * best
        else:
            missing.append(skill)
    bonus = [s for s in nice if s in person.skills]
    score = earned / total if total else 0.0
    if nice:
        score = min(1.0, score + 0.06 * len(bonus) / len(nice))
    return score, {"have": have, "near": near, "missing": missing, "bonus": bonus}


def score_job(job: dict, person: Person, role_fit: float, semantic: float, weights: dict[str, float], now: float) -> dict:
    cautions: list[str] = []
    skills, detail = skill_fit(person, job["need"], job["nice"], weights)
    hard = [s for s in job["need"] if s not in LOW_SIGNAL]
    assumed = len(hard) < 2
    if assumed:
        # Too little is stated to judge skills, so lean on what this kind of role usually needs.
        core = [s for rid, _ in job["roles"][:1] for s in ROLES[rid].skills]
        guess, _ = skill_fit(person, core, [], weights)
        skills = 0.35 * skills + 0.5 * guess if hard else 0.8 * guess
    level = _LEVEL_FIT[person.seniority][job["level"]]
    if job["years"] is not None:
        gap = job["years"] - person.years
        if person.seniority in {"student", "entry"} and job["years"] <= 1:
            level = max(level, 0.85)
        elif gap > 1:
            level *= max(0.15, 1 - 0.28 * gap)
    if person.types and job["type"] in person.types and job["type"] != "internship" and person.seniority == "student":
        level = max(level, 0.85 if job["level"] == "entry" else level)

    if job["mode"] == "remote" and not person.countries and person.home and job["countries"] and not job["worldwide"] and person.home not in job["countries"]:
        location = 0.3
        where = [COUNTRIES[c] for c in job["countries"][:2]]
        cautions.append(f"Remote, but only for people in {' and '.join(where)}")
    elif job["mode"] == "remote" and (job["worldwide"] or not person.countries or set(person.countries) & set(job["countries"])):
        location = 1.0
    elif not person.countries and not person.cities:
        location = 0.8
    elif person.cities and set(person.cities) & set(job["cities"]):
        location = 1.0
    elif set(person.countries) & set(job["countries"]):
        location = 0.72 if person.cities and job["cities"] else 0.92
    elif not job["countries"]:
        location = 0.4
        cautions.append("Doesn't say which countries it hires in, so check before applying")
    else:
        location = 0.1

    parts = {"skills": skills, "role": role_fit, "semantic": semantic, "level": level, "location": location}
    score = sum(WEIGHTS[k] * v for k, v in parts.items())
    ceiling = 100.0
    if role_fit < ROLE_CAP:
        ceiling = 56
    elif role_fit < 0.6:
        ceiling = 74
    if assumed:
        ceiling = min(ceiling, 78)
        cautions.append("The posting lists few or no skills, so this score leans on the title" if job["thin"] else "Few specific skills are stated, so skill fit is an estimate")
    if job["years"] is not None and job["years"] - person.years >= 2 and person.seniority in {"student", "entry"}:
        ceiling = min(ceiling, 58)
        cautions.append(f"Asks for {job['years']:g}+ years of experience")
    elif level < 0.4:
        ceiling = min(ceiling, 60)
    if person.needs_visa and job["visa"] == "no" and person.home not in job["countries"]:
        ceiling = min(ceiling, 42)
        cautions.append("Says it does not sponsor visas")
    if job["grad"] and person.grad_year and person.grad_year not in job["grad"] and job["level"] in {"intern", "entry"} and abs(min(job["grad"], key=lambda y: abs(y - person.grad_year)) - person.grad_year) >= 1:
        ceiling = min(ceiling, 68)
        cautions.append(f"Mentions graduating in {' or '.join(map(str, job['grad'][:3]))}; your resume says {person.grad_year}")
    if job["degrees"] == ["PhD"] and person.seniority in {"student", "entry"}:
        ceiling = min(ceiling, 55)
        cautions.append("Aimed at PhD candidates")
    if job["deadline"] and 0 < job["deadline"] - now < 7 * 86400:
        cautions.append("Closes within a week")
    final = round(min(score, ceiling))
    return {"score": final, "verdict": verdict(final), "parts": {k: round(v * 100) for k, v in parts.items()}, "assumed": assumed, "cautions": cautions, **detail}


def verdict(score: float) -> str:
    return "strong" if score >= 78 else "good" if score >= 64 else "stretch" if score >= 48 else "long shot"


def freshness(posted: np.ndarray, now: float) -> np.ndarray:
    age = np.clip((now - posted) / 86400, 0, 400)
    return np.where(posted > 0, np.exp(-age / 45), 0.35).astype(np.float32)


class Matcher:
    def __init__(self, index: Index, embedder: Embedder | None):
        self.index, self.embedder = index, embedder

    # -- semantic ------------------------------------------------------------------
    def semantic(self, vectors: np.ndarray, person: Person) -> tuple[np.ndarray, np.ndarray]:
        """(0..1 similarity, index of the resume passage that matched best) per posting."""
        if person.vectors is None or not len(person.vectors):
            return np.full(len(vectors), 0.5, dtype=np.float32), np.zeros(len(vectors), dtype=np.int32)
        sims = vectors @ person.vectors.T
        k = min(3, sims.shape[1])
        top = -np.partition(-sims, k - 1, axis=1)[:, :k]
        blended = 0.55 * top.max(1) + 0.45 * top.mean(1)
        return np.clip((blended - SEMANTIC_FLOOR) / SEMANTIC_RANGE, 0, 1), sims.argmax(1)

    def _feedback(self, liked: list[str], hidden: list[str]) -> np.ndarray:
        """Rocchio-style nudge: more like what was saved, less like what was dismissed."""
        shift = np.zeros(len(self.index), dtype=np.float32)
        for ids, sign in ((liked, 3.0), (hidden, -4.0)):
            rows = [self.index.by_id[i] for i in ids[-40:] if i in self.index.by_id]
            if rows:
                centre = self.index.vectors[rows]
                sims = np.sort(self.index.vectors @ centre.T, axis=1)[:, -3:].mean(1)
                shift += sign * np.clip((sims - 0.45) / 0.4, 0, 1)
        return shift

    def allowed(self, person: Person) -> np.ndarray:
        """Hard constraints the person stated. Unknown facts pass; contradictions do not."""
        ix = self.index
        mask = ~ix.flagged
        if person.types:
            mask &= np.isin(ix.type, [TYPES.index(t) for t in person.types if t in TYPES])
        if person.modes:
            mask &= np.isin(ix.mode, [MODES.index(m) for m in person.modes if m in MODES] + [MODES.index("unknown")])
        if person.countries:
            inside = np.zeros(len(ix), dtype=bool)
            for code in person.countries:
                if code in ix.country:
                    inside |= ix.country[code]
            mask &= inside | (ix.world & (ix.mode == 0)) | (~ix.placed & np.isin(ix.mode, [0, 3]))
        return mask

    # -- public --------------------------------------------------------------------
    def rank(self, person: Person, liked: list[str] = (), hidden: list[str] = (), floor: float = 0.0) -> tuple[list[tuple], dict]:
        """(rank, index, detail) for the best candidates. `floor` skips roles too far from the target."""
        ix, now, started = self.index, time.time(), time.perf_counter()
        role = np.minimum((ix.roles * target_vector(person.targets)).max(1) / 0.95, 1.0)
        semantic, _ = self.semantic(ix.vectors, person)
        lexical = ix.lexical(" ".join(person.titles)) if person.titles else np.zeros(len(ix), dtype=np.float32)
        lexical = lexical / (lexical.max() or 1)
        fit = np.array([_LEVEL_FIT[person.seniority][lvl] for lvl in LEVELS], dtype=np.float32)[ix.level]
        fresh = freshness(ix.posted, now)
        nudge = self._feedback(list(liked), list(hidden))
        coarse = 0.42 * role + 0.26 * semantic + 0.12 * lexical + 0.14 * fit + 0.06 * fresh + nudge / 100
        mask = self.allowed(person)
        for job_id in hidden:
            if job_id in ix.by_id:
                mask[ix.by_id[job_id]] = False
        eligible = int(mask.sum())
        candidates = np.flatnonzero(mask & (role >= floor))
        if len(candidates) > POOL:
            candidates = candidates[np.argpartition(-coarse[candidates], POOL)[:POOL]]
        rows = []
        for i in candidates.tolist():
            detail = score_job(ix.jobs[i], person, float(role[i]), float(semantic[i]), ix.skill_weight, now)
            # Freshness and wording only break ties: together they stay under one point.
            rows.append((detail["score"] + 0.6 * float(fresh[i]) + 0.35 * float(lexical[i]) + float(nudge[i]), i, detail))
        rows.sort(key=lambda r: -r[0])
        return rows, {"scanned": len(ix), "eligible": eligible, "scored": len(rows), "ms": round((time.perf_counter() - started) * 1000)}

    def count(self, person: Person, least: int, liked: list[str] = (), hidden: list[str] = ()) -> int:
        """How many roles score at least `least`, without preparing any of them for display."""
        # Below this role fit the score is capped at 56, so those can't count towards a good match.
        rows, _ = self.rank(person, liked, hidden, floor=ROLE_CAP if least > 56 else 0.0)
        return sum(r[2]["score"] >= least for r in rows)

    def match(self, person: Person, liked: list[str] = (), hidden: list[str] = (), limit: int = 400) -> tuple[list[dict], dict]:
        rows, stats = self.rank(person, liked, hidden)
        return [self.present(i, detail, person) for _, i, detail in diversify(rows, self.index.jobs)[:limit]], stats

    def present(self, i: int, detail: dict, person: Person) -> dict:
        job = public_job(self.index.jobs[i])
        job["places"] = nearest_first(job["places"], person)
        reachable = [c for c in person.countries if c in self.index.jobs[i]["countries"]]
        job["countries"] = list(dict.fromkeys([*reachable, *job["countries"]]))[:6]
        return job | detail | {"proof": proof(person, self.index.vectors[i])}

    def score_external(self, jobs: list[dict], person: Person) -> list[dict]:
        """Score postings that are not in the index: live results, or one the user pasted."""
        from .embedder import job_text
        from .index import role_matrix

        if not jobs:
            return []
        now = time.time()
        vectors = self.embedder.encode([job_text(j) for j in jobs]) if self.embedder else np.zeros((len(jobs), self.index.vectors.shape[1]), dtype=np.float32)
        role = np.minimum((role_matrix(jobs) * target_vector(person.targets)).max(1) / 0.95, 1.0)
        semantic, _ = self.semantic(vectors, person)
        out = []
        for i, job in enumerate(jobs):
            detail = score_job(job, person, float(role[i]), float(semantic[i]), self.index.skill_weight, now)
            out.append(public_job(job) | detail | {"proof": proof(person, vectors[i])})
        return sorted(out, key=lambda j: -j["score"])

    def similar(self, job_id: str, limit: int = 6) -> list[dict]:
        i = self.index.by_id.get(job_id)
        if i is None:
            return []
        sims = self.index.vectors @ self.index.vectors[i]
        out = []
        for j in np.argsort(-sims)[: limit * 6].tolist():
            job = self.index.jobs[j]
            if j != i and job["company"] != self.index.jobs[i]["company"] and job["type"] == self.index.jobs[i]["type"] and job["company"] not in {o["company"] for o in out}:
                out.append(public_job(job))
        return out[:limit]


def nearest_first(places: list[str], person: Person) -> list[str]:
    """Openings spread over many cities should lead with the one this person can take."""
    if len(places) < 2 or not (person.countries or person.cities):
        return places

    def key(place: str) -> int:
        codes, cities, _ = parse_location(place)
        return 0 if set(cities) & set(person.cities) else 1 if set(codes) & set(person.countries) else 2

    return sorted(places, key=key)


def proof(person: Person, vector: np.ndarray) -> dict | None:
    """The piece of the resume that best supports this application."""
    if person.vectors is None:
        return None
    usable = [k for k, c in enumerate(person.chunks) if c["kind"] in {"experience", "project"}]
    if not usable:
        return None
    sims = person.vectors[usable] @ vector
    best = int(sims.argmax())
    if sims[best] < 0.3:
        return None
    chunk = person.chunks[usable[best]]
    return {"label": chunk["label"], "kind": chunk["kind"]}


def diversify(rows: list[tuple], jobs: list[dict]) -> list[tuple]:
    """Stop one large employer from filling the page: from the third role on, each ranks a little lower."""
    seen: dict[str, int] = {}
    adjusted = []
    for rank, i, detail in rows:
        company = jobs[i]["company"].lower()
        repeats = seen.get(company, 0)
        seen[company] = repeats + 1
        adjusted.append((rank - min(3 * max(0, repeats - 1), 24), i, detail))
    adjusted.sort(key=lambda r: -r[0])
    return adjusted


_PUBLIC = ("id", "title", "company", "url", "source", "also", "places", "countries", "worldwide", "mode", "type", "level", "years", "years_max", "need", "nice", "pay", "pay_label", "posted", "deadline", "degrees", "grad", "visa", "season", "thin", "openings")


def public_job(job: dict) -> dict:
    out = {k: job.get(k) for k in _PUBLIC}
    out["countries"] = (job.get("countries") or [])[:6]
    out["role"] = ROLES[job["roles"][0][0]].label if job.get("roles") else None
    return out
