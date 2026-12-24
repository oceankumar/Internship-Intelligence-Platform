"""Résumé review: concrete, checkable findings, each tied to the line that caused it."""

from __future__ import annotations

import re

from .taxonomy import SOFT

_STRONG = set("""built designed developed launched led shipped created implemented improved increased reduced automated wrote delivered architected optimised optimized migrated scaled
engineered deployed analysed analyzed researched trained modelled modeled negotiated closed grew managed organised organized founded mentored taught published presented won secured generated drove
established integrated refactored tested documented introduced streamlined cut saved ran booked tracked compared scraped solved added raised coordinated produced edited configured planned forecasted audited
conducted executed collaborated spearheaded initiated accelerated boosted doubled eliminated resolved crafted prototyped programmed simulated fabricated calculated evaluated identified recruited hosted""".split())
_WEAK = re.compile(r"^(responsible for|worked on|helped( with| to)?|assisted( with| in)?|involved in|participated in|was part of|duties included|tasked with|handled|did|learn(ed|t)( about)?|gained|exposure to|familiar with)\b", re.I)
_BUZZ = re.compile(r"\b(hard[- ]?working|team player|go-getter|self[- ]motivated|quick learner|fast learner|detail[- ]oriented|passionate|synergy|results[- ]driven|dynamic individual|out[- ]of[- ]the[- ]box|highly motivated)\b", re.I)
_NUMBER = re.compile(r"\d")


def review(profile: dict) -> dict:
    bullets = [b for e in profile["experience"] for b in e["bullets"]] + [b for p in profile["projects"] for b in p["bullets"]]
    contact, skills, early = profile["contact"], profile["skills"], profile["seniority"] in {"student", "entry"}
    checks: list[dict] = []

    def add(key: str, title: str, ratio: float, weight: int, good: str, fix: str, examples: list[str] | None = None) -> None:
        ratio = max(0.0, min(1.0, ratio))
        status = "pass" if ratio >= 0.85 else "warn" if ratio >= 0.45 else "fail"
        checks.append({"id": key, "title": title, "status": status, "weight": weight, "earned": round(weight * ratio, 1), "detail": good if status == "pass" else fix, "examples": (examples or [])[:3] if status != "pass" else []})

    unmeasured = [b for b in bullets if not _NUMBER.search(b)]
    share = 1 - len(unmeasured) / len(bullets) if bullets else 0
    add("impact", "Results with numbers", share / 0.75 if bullets else 0, 22, f"{len(bullets) - len(unmeasured)} of {len(bullets)} bullet points include a number.",
        f"Only {len(bullets) - len(unmeasured)} of {len(bullets)} bullet points include a number. Add scale, speed, money or users wherever you know them." if bullets else "No bullet points were found under experience or projects. Describe what you did in short bullets.", unmeasured)

    def opening(b: str) -> str:
        return (re.findall(r"[A-Za-z]+", b) or [""])[0].lower()

    weak = [b for b in bullets if _WEAK.search(b)]
    strong = sum(opening(b) in _STRONG or opening(b).endswith("ed") for b in bullets if b not in weak)
    add("verbs", "Strong opening verbs", strong / len(bullets) / 0.95 if bullets else 0, 12, "Most bullet points open with what you did.", "Start each bullet with an action you took, such as built, cut or led.", weak or [b for b in bullets if opening(b) not in _STRONG])

    listed = [s for s in skills if s["name"] not in SOFT]
    proven = [s for s in listed if s["strength"] >= 2]
    unproven = [s["name"] for s in listed if s["strength"] == 1]
    add("evidence", "Skills backed by work", (len(proven) / len(listed)) / 0.75 if listed else 0, 16, f"{len(proven)} of {len(listed)} skills show up in your experience or projects.",
        f"Only {len(proven)} of {len(listed)} skills appear in your experience or projects. Mention these where you used them, or drop them: {', '.join(unproven[:8])}." if listed else "No recognisable skills were found. Add a skills section that uses the names employers use.")
    add("depth", "Enough skills to search on", len(listed) / 10, 10, f"{len(listed)} specific skills found.", f"Only {len(listed)} specific skills found. Name your tools, languages and methods.")

    present = {"Email": contact["email"], "Phone": contact["phone"], "LinkedIn": contact["linkedin"]}
    gone = [k for k, v in present.items() if not v]
    add("contact", "Contact details", 1 - len(gone) / 3, 10, "Email, phone and LinkedIn are all there.", f"Missing: {', '.join(gone)}.")
    technical = any(s["category"] in {"language", "frontend", "backend", "ml", "data", "mobile"} for s in proven or listed)
    if technical:
        add("links", "Proof of work", 1 if contact["github"] or contact["links"] else 0.2, 6, "A GitHub or portfolio link is included.", "Add a GitHub or portfolio link. For technical roles it is often opened first.")

    wanted = {"education": "Education", "skills": "Skills"} | ({} if profile["experience"] else {"projects": "Projects"} if early else {"experience": "Experience"})
    absent = [label for key, label in wanted.items() if key not in profile["sections"]]
    add("sections", "Standard sections", 1 - len(absent) / len(wanted), 8, "Section headings are ones hiring software recognises.", f"Couldn't find: {', '.join(absent)}. Use plain headings so hiring software can file each part correctly.")

    undated = [e["title"] for e in profile["experience"] if not e["start"]]
    if profile["experience"]:
        add("dates", "Readable dates", 1 - len(undated) / len(profile["experience"]), 6, "Every role has dates that can be read.", "Write dates like “Jan 2026 - Jun 2026” for each role.", undated)

    limit = 1 if early else 2
    words = profile["words"]
    length = 1.0 if 250 <= words <= 480 * limit + 250 and profile["pages"] <= limit + (0 if early else 1) else 0.6 if 150 <= words <= 1200 else 0.3
    add("length", "Length", length, 6, f"{words} words is a comfortable length.", f"{words} words over {profile['pages']} page{'s' if profile['pages'] != 1 else ''}. " + ("Add detail about what you built and what changed." if words < 250 else f"Aim for {limit} page{'s' if limit > 1 else ''}."))
    buzz = list(dict.fromkeys(m.group(0).lower() for m in _BUZZ.finditer(profile["text"])))
    add("plain", "Plain wording", 1 - len(buzz) / 4, 4, "No filler phrases.", f"Cut filler such as {', '.join(buzz[:4])}, and show it with an example.")

    total = round(100 * sum(c["earned"] for c in checks) / sum(c["weight"] for c in checks))
    checks.sort(key=lambda c: -(c["weight"] - c["earned"]))
    return {"score": total, "checks": checks, "proven": [s["name"] for s in proven], "unproven": unproven}
