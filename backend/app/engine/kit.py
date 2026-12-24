"""Application kit: which bullets to lead with, which words to use, what to prepare."""

from __future__ import annotations

from .embedder import Embedder, job_text
from .review import _STRONG
from .taxonomy import LOW_SIGNAL, SKILLS, SOFT, learn_url

_ASK = {
    "language": "What is a {s} feature you rely on, and when does it cause trouble?", "frontend": "Walk me through a {s} component or page you built. What would you change now?",
    "backend": "How did you design and test the {s} part of a project? What failed first?", "database": "Describe a schema or query you improved with {s}.",
    "ml": "How did you know your {s} work was actually good? Which metric and baseline did you use?", "data": "Tell me about a decision that changed because of analysis you did with {s}.",
    "cloud": "How would you deploy a small service on {s} and keep the bill low?", "devops": "Something you shipped with {s} broke. How did you find out, and what did you do?",
    "design": "Show me a piece of {s} work and the feedback that changed it.", "marketing": "Which {s} campaign or idea of yours did not work, and what did you learn?",
    "sales": "Take me through a conversation where {s} got you from no to yes.", "finance": "Explain a {s} assumption you made and how sensitive the answer was to it.",
    "product": "Give an example of {s} where the data and the users disagreed.", "cs": "Explain {s} to a new teammate, then give an example of where you used it.",
}


def build_kit(profile: dict, job: dict, detail: dict, embedder: Embedder) -> dict:
    bullets = [{"text": b, "kind": "experience", "from": e["title"] + (f" at {e['org']}" if e.get("org") else "")} for e in profile["experience"] for b in e["bullets"]]
    bullets += [{"text": b, "kind": "project", "from": p["name"]} for p in profile["projects"] for b in p["bullets"]]
    lead = []
    if bullets:
        sims = embedder.encode([b["text"] for b in bullets]) @ embedder.encode([job_text(job)])[0]
        for i in (-sims).argsort()[:4].tolist():
            lead.append(bullets[i] | {"fit": round(float(max(0, min(1, (sims[i] - 0.1) / 0.5))) * 100)})
    strength = {s["name"]: s["strength"] for s in profile["skills"]}
    listed_only = [s for s in detail["have"] if strength.get(s) == 1 and s not in SOFT]
    missing = [s for s in detail["missing"] if s not in LOW_SIGNAL][:5]
    questions = []
    for skill in [s for s in detail["have"] if s not in LOW_SIGNAL][:4] + missing[:2]:
        template = _ASK.get(SKILLS[skill].category, "Tell me about a time you used {s}.") if skill in SKILLS else "Tell me about a time you used {s}."
        questions.append({"skill": skill, "question": template.format(s=skill), "gap": skill in missing})
    questions.append({"skill": None, "question": f"Why {job['company']}, and why this role now?", "gap": False})
    return {"lead": lead, "keywords": {"covered": detail["have"], "show_usage": listed_only, "related": detail["near"], "missing": missing}, "questions": questions,
            "prepare": [{"skill": s, "learn": learn_url(s)} for s in missing[:3]], "letter": letter(profile, job, detail, lead), "message": message(profile, job, detail, lead)}


def _join(items: list[str]) -> str:
    return items[0] if len(items) == 1 else ", ".join(items[:-1]) + " and " + items[-1] if items else ""


def _intro(profile: dict) -> str:
    edu = next((e for e in profile["education"] if e["degree"]), None)
    if edu and profile["seniority"] == "student":
        return f"I'm working towards my {edu['degree']}" + (f" at {edu['school']}" if edu["school"] and edu["school"] not in edu["degree"] else "")
    if profile["experience"]:
        first = profile["experience"][0]
        return f"I most recently worked as {first['title']}" + (f" at {first['org']}" if first.get("org") else "")
    return f"I completed my {edu['degree']}" if edu else "I'm getting in touch about this role"


def _did(bullet: dict) -> str:
    """Turn a résumé bullet into a first-person sentence, without changing what it claims."""
    text = bullet["text"].rstrip(". ")
    first = text.split()[0] if text.split() else ""
    where = f"As {bullet['from']}" if bullet["kind"] == "experience" else f"In my {bullet['from']} project"
    if first.lower() in _STRONG or (first.lower().endswith("ed") and first.isalpha()):
        return f"{where}, I {first.lower()}{text[len(first):]}."
    return f"{where}, my work included this: {text}."


def letter(profile: dict, job: dict, detail: dict, lead: list[dict]) -> str:
    """A plain draft assembled only from facts in the résumé and the posting."""
    skills = [s for s in detail["have"] if s not in LOW_SIGNAL][:4]
    lines = [f"Dear {job['company']} team,", "", f"I'd like to apply for the {job['title']} role. {_intro(profile)}" + (f", and I've worked with {_join(skills)}." if skills else ".")]
    if lead:
        other = next((b for b in lead[1:] if b["from"] != lead[0]["from"]), None)
        lines += ["", " ".join(_did(b) for b in (lead[0], other) if b)]
    if detail["near"]:
        n = detail["near"][0]
        lines += ["", f"The posting mentions {n['skill']}. I haven't listed it, but I've worked with {n['via']}, which is close, and I'd expect to pick it up quickly."]
    lines += ["", "I'd be glad to talk through any of this work. Thank you for reading.", "", "[Your name]"]
    return "\n".join(lines)


def message(profile: dict, job: dict, detail: dict, lead: list[dict]) -> str:
    skills = _join([s for s in detail["have"] if s not in LOW_SIGNAL][:3])
    proof = f" One relevant thing I've done: {lead[0]['text'].rstrip('. ')}." if lead else ""
    return f"Hi! I'm applying for {job['title']} at {job['company']}." + (f" I work with {skills}." if skills else "") + proof + " Is there anything you'd suggest I highlight? Thanks for your time."
