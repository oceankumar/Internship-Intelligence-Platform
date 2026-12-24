"""What to learn next: a counterfactual over the postings this person is aiming at."""

from __future__ import annotations

from collections import Counter

from .index import Index
from .matcher import WEIGHTS, Person
from .roles import ROLES
from .taxonomy import LOW_SIGNAL, SKILLS, learn_url, transfer

GOOD = 64


def skill_gaps(index: Index, person: Person, ranked: list[tuple]) -> dict:
    """Demand among relevant postings, and how many would become good matches with one more skill."""
    results = [{"need": index.jobs[i]["need"], "score": detail["score"], "parts": detail["parts"]} for _, i, detail in ranked[:1500]]
    usable = [r for r in results if len(r["need"]) >= 2 and r["parts"]["level"] >= 40]
    # Read demand from the closest roles first; only widen when there are too few of them.
    for closeness in (95, 85, 70, 55):
        pool = [r for r in usable if r["parts"]["role"] >= closeness][:900]
        if len(pool) >= 60:
            break
    demand = Counter(s for r in pool for s in r["need"] if s not in LOW_SIGNAL)
    weights = index.skill_weight
    # A web developer should not be told to learn CNC machining because one posting mentioned it.
    used = Counter(SKILLS[s].category for s, n in person.skills.items() if n >= 2 and s in SKILLS)
    field = {SKILLS[s].category for r in person.targets for s in ROLES[r].skills if s in SKILLS} | {c for c, n in used.items() if n >= 2}
    items = []
    for skill, count in demand.most_common(40):
        owned = skill in person.skills
        related = None if owned else max(((transfer(m, skill), m) for m in person.skills), default=(0, None))
        gain = lifted = 0
        if not owned:
            for r in pool:
                if skill not in r["need"]:
                    continue
                total = sum(weights.get(s, 0.8) * (1 if i < 6 else 0.65) for i, s in enumerate(r["need"]))
                weight = weights.get(skill, 0.8) * (1 if r["need"].index(skill) < 6 else 0.65)
                added = WEIGHTS["skills"] * weight * (0.9 - (related[0] if related else 0)) / total
                lifted += added
                gain += r["score"] < GOOD <= r["score"] + added
        items.append({"skill": skill, "category": SKILLS[skill].category, "share": round(100 * count / max(len(pool), 1)), "jobs": count, "have": owned, "strength": person.skills.get(skill, 0),
                      "related": related[1] if related and related[0] else None, "unlocks": gain, "lift": round(lifted / count, 1) if not owned else 0, "learn": None if owned else learn_url(skill)})
    core = {s for r in person.targets for s in ROLES[r].skills}

    def value(item: dict) -> float:
        """Roles gained, doubled when the skill builds on the target role or on work already done."""
        builds = item["skill"] in core or any(n >= 2 and transfer(s, item["skill"]) for s, n in person.skills.items())
        return (item["unlocks"] * 3 + item["jobs"] * item["lift"] / 4) * (2.5 if builds else 1)

    missing = sorted((i for i in items if not i["have"] and i["jobs"] >= 2 and i["category"] in field), key=lambda i: (-value(i), i["skill"]))
    return {"pool": len(pool), "demand": items[:18], "learn": spread(missing)[:6]}


def spread(ranked: list[dict]) -> list[dict]:
    """C++, C and Rust open the same doors: suggest the best one, then something different."""
    picked: list[dict] = []
    for item in ranked:
        if not any(transfer(p["skill"], item["skill"]) >= 0.4 for p in picked):
            picked.append(item)
    return picked
