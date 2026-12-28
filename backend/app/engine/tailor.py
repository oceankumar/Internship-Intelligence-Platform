"""Resume edits a person can keep or dismiss one by one.

Every edit rewords, reorders or surfaces something already in the resume. Nothing here adds an
employer, a date, a number or a skill the person hasn't shown or confirmed.
"""

from __future__ import annotations

import io
import re

from .resume import _BULLET, _heading_of, _join_wrapped, split_sections
from .taxonomy import LOW_SIGNAL, SOFT, find_skills

_PAST = {"building": "built", "writing": "wrote", "leading": "led", "running": "ran", "making": "made", "doing": "did", "teaching": "taught", "selling": "sold", "driving": "drove", "getting": "got", "setting": "set", "cutting": "cut", "finding": "found",
         "keeping": "kept", "taking": "took", "giving": "gave", "overseeing": "oversaw", "growing": "grew", "speaking": "spoke", "holding": "held", "putting": "put", "bringing": "brought", "buying": "bought", "dealing": "dealt", "handling": "handled"}


def past(gerund: str) -> str:
    word = gerund.lower()
    if word in _PAST:
        return _PAST[word]
    stem = word[:-3]
    if len(stem) > 2 and stem[-1] == stem[-2] and stem[-1] not in "sl":
        return stem + "ed"  # planning -> planned
    if stem.endswith("y") and stem[-2:-1] not in "aeiou":
        return stem[:-1] + "ied"
    return stem + "ed"


_LEAD = re.compile(r"^(?:was |were )?(?:responsible for|tasked with|in charge of|involved in|worked on|duties included|accountable for)\s+(?P<rest>.+)$", re.I)
_FILLER = [(re.compile(p, re.I), r) for p, r in ((r"\bin order to\b", "to"), (r"\butili[sz]ed\b", "used"), (r"\butili[sz]ing\b", "using"), (r"\b(?:successfully|effectively|basically|actively)\s+", ""), (r"\ba (?:wide )?(?:variety|range) of\s+", ""), (r"\bas well as\b", "and"), (r"\bdue to the fact that\b", "because"))]


def stronger(line: str) -> tuple[str, str] | None:
    """(better line, why) for a weak bullet, or None when it already reads well."""
    text, why = line, []
    if m := _LEAD.match(text):
        rest = m.group("rest")
        first, _, tail = rest.partition(" ")
        opener = text[: m.start("rest")].strip().lower()
        if re.fullmatch(r"[A-Za-z]{3,}ing", first) and tail:
            text = past(first).capitalize() + " " + tail
        elif opener.startswith("worked"):
            text = "Developed " + rest
        else:
            text = "Owned " + rest
        why.append("Opens with what you did")
    for pattern, replacement in _FILLER:
        text = pattern.sub(replacement, text)
    text = re.sub(r"\s{2,}", " ", text).strip()
    if text[:1].islower():
        text = text[0].upper() + text[1:]
    if text == line:
        return None
    return text, why[0] if why else "Same meaning, fewer words"


def tidy(text: str) -> str:
    """One bullet per line, so an edit can point at a whole sentence."""
    out: list[str] = []
    block: list[str] = []

    def flush() -> None:
        out.extend(_join_wrapped(block))
        block.clear()

    for raw in text.splitlines():
        line = re.sub(r"[ \t]+", " ", raw.replace("\xa0", " ").replace("\u200b", "")).strip()
        if not line:
            continue
        if _heading_of(line):
            flush()
            out.append(line)
        else:
            block.append(line)
    flush()
    return "\n".join(out)


_SPELL = {"k8s": "kubernetes", "js": "javascript", "ts": "typescript", "ml": "machine learning", "gcp": "google cloud", "nlp": "natural language processing"}


def _same_word(a: str, b: str) -> bool:
    """Two spellings of one term (Postgres / PostgreSQL), not merely related ones (Jest / unit testing)."""
    x, y = (re.sub(r"[^a-z0-9+#]", "", _SPELL.get(s.lower(), s.lower())) for s in (a, b))
    return x != y and min(len(x), len(y)) >= 3 and (x.startswith(y) or y.startswith(x)) and abs(len(x) - len(y)) <= 4 or (x == y and a.lower() != b.lower())


def suggest(text: str, profile: dict, job: dict | None = None, own: list[str] | None = None) -> list[dict]:
    """Edits for a tidy resume. With a job, they aim at that job; without one, they fix weak writing."""
    sections = split_sections(text)
    place = {line: name for name, lines in sections.items() for line in lines}
    asked = [s for s in [*job["need"], *job["nice"]] if s not in SOFT] if job else []
    wording: dict[str, str] = {}
    if job:
        for m in find_skills(job.get("text") or ""):
            wording.setdefault(m.skill, (job["text"])[m.start : m.end])
    edits: list[dict] = []

    def add(kind: str, before: str, after: str, why: str, check: bool = False) -> None:
        if before != after and not any(e["before"] == before and before for e in edits):
            edits.append({"id": f"e{len(edits) + 1}", "kind": kind, "before": before, "after": after, "why": why, "check": check})

    strength = {s["name"]: s["strength"] for s in profile["skills"]}
    have = [s for s in asked if s in strength]
    # Summary: say plainly which of the asked-for skills they bring.
    summary = sections.get("summary") or []
    if job and have:
        said = {m.skill for m in find_skills(" ".join(summary))}
        proven = sorted((s for s in have if s not in said and s not in LOW_SIGNAL), key=lambda s: -strength[s])[:3]
        if proven:
            names = proven[0] if len(proven) == 1 else ", ".join(proven[:-1]) + " and " + proven[-1]
            if summary:
                last = summary[-1]
                add("summary", last, last.rstrip(". ") + f". Hands-on with {names}.", "Puts the skills this job asks for up front")
    for line in text.splitlines():
        section, bullet = place.get(line), _BULLET.match(line)
        body = line[bullet.end() :] if bullet else line
        prefix = line[: bullet.end()] if bullet else ""
        if section in {"experience", "projects", "leadership", "achievements", "publications"} and (bullet or len(body) > 60):
            better, why, check = body, None, False
            if found := stronger(body):
                better, why = found
                check = better.startswith(("Developed ", "Owned "))
            for m in reversed(find_skills(better)):
                want, mine = wording.get(m.skill), better[m.start : m.end]
                if want and want.lower() != mine.lower() and _same_word(want, mine):
                    better = better[: m.start] + want + better[m.end :]
                    why = why or f"Uses the posting's own word, {want}"
            if why:
                add("bullet", line, prefix + better, why, check)
    # Skills: what the job wants first, plus skills their own work proves but the list leaves out.
    lines = [line for line in sections.get("skills") or [] if "," in line]
    listed = {m.skill for line in sections.get("skills") or [] for m in find_skills(line, trusted=True)}
    extra = [s for s in asked if s not in listed and strength.get(s, 0) >= 2] + [s for s in own or [] if s not in listed]
    for i, line in enumerate(lines):
        label, _, rest = line.rpartition(":")
        items = [x.strip() for x in (rest or line).split(",") if x.strip()]
        wanted = [x for x in items if any(m.skill in asked for m in find_skills(x, trusted=True))]
        ordered = wanted + [x for x in items if x not in wanted] if job else items
        added = list(dict.fromkeys(extra)) if i == 0 else []
        why = "Adds skills your own work already shows" if added else "Skills this job asks for come first"
        add("skills", line, (label + ": " if label else "") + ", ".join(ordered[: len(wanted)] + added + ordered[len(wanted) :]), why)
    return edits


def apply(text: str, edits: list[dict]) -> str:
    lines = text.splitlines()
    for edit in edits:
        if edit["before"] in lines:
            lines[lines.index(edit["before"])] = edit["after"]
    return "\n".join(lines)


# --- Word files: only the words change ---------------------------------------------------

def _rewrite(paragraph, after: str) -> None:
    """Replace just the characters that differ, leaving every run's font, size and colour alone."""
    runs = paragraph.runs
    before = "".join(r.text for r in runs)
    head = 0
    while head < min(len(before), len(after)) and before[head] == after[head]:
        head += 1
    tail = 0
    while tail < min(len(before), len(after)) - head and before[-1 - tail] == after[-1 - tail]:
        tail += 1
    start, end, fresh, position = head, len(before) - tail, after[head : len(after) - tail], 0
    placed = False
    for run in runs:
        text, a = run.text, position
        b = position = a + len(text)
        if b < start or a > end or (a == b):
            continue
        left, right = text[: max(0, start - a)], text[max(0, end - a) :] if end < b else ""
        if not placed and a <= start <= b:
            run.text, placed = left + fresh + right, True
        elif placed:
            run.text = right if end > a else text


def edit_docx(data: bytes, edits: list[dict]) -> tuple[bytes, int]:
    """(new file, how many edits landed). Tables, columns and text boxes are searched too."""
    from docx import Document
    from docx.text.paragraph import Paragraph

    document = Document(io.BytesIO(data))
    ns = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}p"
    clean = lambda s: re.sub(r"\s+", " ", _BULLET.sub("", s)).strip()  # noqa: E731
    wanted = {clean(e["before"]): clean(e["after"]) for e in edits if e["before"]}
    done = set()
    for element in document.element.body.iter(ns):
        paragraph = Paragraph(element, document)
        raw = "".join(r.text for r in paragraph.runs)
        key = clean(raw)
        if key in wanted and key not in done:
            at = raw.find(key)
            _rewrite(paragraph, raw[:at] + wanted[key] + raw[at + len(key) :] if at >= 0 else wanted[key])
            done.add(key)
    out = io.BytesIO()
    document.save(out)
    return out.getvalue(), len(done)


def make_docx(text: str) -> bytes:
    """A clean single-column Word file from resume text, using real headings and lists."""
    from docx import Document
    from docx.shared import Pt, RGBColor

    document = Document()
    for section in document.sections:
        section.left_margin = section.right_margin = Pt(54)
        section.top_margin = section.bottom_margin = Pt(46)
    normal = document.styles["Normal"]
    normal.font.name, normal.font.size, normal.paragraph_format.space_after = "Calibri", Pt(10.5), Pt(3)
    for i, line in enumerate(x for x in text.splitlines() if x.strip()):
        if i == 0:
            run = document.add_paragraph().add_run(line)
            run.bold, run.font.size = True, Pt(20)
        elif _heading_of(line):
            heading = document.add_heading(line.title() if line.isupper() else line, level=2)
            for run in heading.runs:
                run.font.name, run.font.size, run.font.color.rgb = "Calibri", Pt(12.5), RGBColor(0x14, 0x16, 0x18)
        elif bullet := _BULLET.match(line):
            document.add_paragraph(line[bullet.end() :], style="List Bullet")
        else:
            document.add_paragraph(line)
    out = io.BytesIO()
    document.save(out)
    return out.getvalue()


# --- first resume from a few answers -------------------------------------------------------

def draft(answers: dict) -> str:
    """Resume text from the builder's questions. Rough notes become bullets; facts stay the person's own."""
    def bullets(notes: str) -> list[str]:
        out = []
        for part in re.split(r"\n+|(?<=[a-z0-9])[.;]\s+", notes.strip()):
            part = re.sub(r"^(?:i|we)\s+(?:have\s+)?(?:also\s+)?", "", _BULLET.sub("", part).strip(" .;-"), flags=re.I)
            part = re.sub(r"\bmy\b", "a", part) if part.lower().startswith("made my") else part
            if len(part) > 2:
                part = re.sub(r"^made\b", "Built", part, flags=re.I)
                better = stronger(part)
                part = better[0] if better else part
                out.append("• " + part[0].upper() + part[1:])
        return out

    get = lambda key: str(answers.get(key) or "").strip()  # noqa: E731
    skills = [s.strip() for s in re.split(r"[,\n]", get("skills")) if s.strip()]
    lines = [get("name") or "Your name", " | ".join(x for x in (get("city"), get("phone"), get("email"), get("link")) if x)]
    if get("target"):
        known = f", with hands-on work in {', '.join(skills[:3])}" if len(skills) >= 2 else ""
        lines += ["SUMMARY", f"Looking for a role as {'an' if get('target')[:1].lower() in 'aeiou' else 'a'} {get('target')}{known}."]
    if get("study"):
        lines += ["EDUCATION", *[x.strip() for x in get("study").splitlines() if x.strip()]]
    for key, heading in (("work", "EXPERIENCE"), ("projects", "PROJECTS")):
        items = [i for i in answers.get(key) or [] if (i.get("title") or i.get("notes") or "").strip()]
        if items:
            lines.append(heading)
            for item in items:
                lines.append(" | ".join(x for x in ((item.get("title") or "").strip(), (item.get("org") or "").strip(), (item.get("dates") or "").strip()) if x))
                lines += bullets(item.get("notes") or "")
    if skills:
        lines += ["SKILLS", ", ".join(skills)]
    return "\n".join(x for x in lines if x)
