"""Market picture computed from the live index."""

from __future__ import annotations

import time
from collections import Counter
from statistics import median

from .engine.geo import COUNTRIES
from .engine.index import Index
from .engine.roles import ROLES
from .engine.taxonomy import LOW_SIGNAL


def insights(index: Index, role: str = "", country: str = "", kind: str = "") -> dict:
    jobs = [j for j in index.jobs if (not role or any(r[0] == role and r[1] > 0.6 for r in j["roles"])) and (not country or country in j["countries"]) and (not kind or j["type"] == kind)]
    described = [j for j in jobs if len(j["need"]) >= 2]
    skills = Counter(s for j in described for s in j["need"] if s not in LOW_SIGNAL)
    roles = Counter(j["roles"][0][0] for j in jobs if j["roles"])
    now, weeks = time.time(), [0] * 8
    for j in jobs:
        if j["posted"] and 0 <= (age := int((now - j["posted"]) // 604800)) < 8:
            weeks[7 - age] += 1

    def pay(period: str, currency: str, rows: list[dict]) -> dict | None:
        values = [(j["pay"]["min"] + (j["pay"].get("max") or j["pay"]["min"])) / 2 for j in rows if j["pay"] and j["pay"]["period"] == period and j["pay"]["currency"] == currency]
        return {"median": round(median(values)), "count": len(values), "currency": currency, "period": period} if len(values) >= 8 else None

    interns = [j for j in jobs if j["type"] == "internship"]
    return {
        "total": len(jobs), "internships": len(interns), "described": len(described), "companies": len({j["company"].lower() for j in jobs}),
        "skills": [{"name": s, "count": n, "share": round(100 * n / max(len(described), 1))} for s, n in skills.most_common(16)],
        "roles": [{"id": r, "name": ROLES[r].label, "count": n} for r, n in roles.most_common(14)],
        "countries": [{"code": c, "name": COUNTRIES[c], "count": n} for c, n in Counter(c for j in jobs if len(j["countries"]) <= 5 for c in j["countries"]).most_common(10)],
        "companies_top": [{"name": c, "count": n} for c, n in Counter(j["company"] for j in (interns if len(interns) >= 20 else jobs)).most_common(10)],
        "modes": dict(Counter(j["mode"] for j in jobs)), "levels": dict(Counter(j["level"] for j in jobs)), "weeks": weeks,
        "intern_pay": pay("hour", "USD", interns), "pay": pay("year", "USD", [j for j in jobs if j["level"] in {"entry", "mid"}]), "with_pay": sum(bool(j["pay"]) for j in jobs),
    }
