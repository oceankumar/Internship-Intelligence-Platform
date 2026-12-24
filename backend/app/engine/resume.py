"""Résumé understanding: file -> text -> structured, evidence-backed profile.

Nothing is written to disk or logged; the parsed profile goes back to the browser.
"""

from __future__ import annotations

import io
import re
from collections import defaultdict
from datetime import date

from .geo import parse_location
from .roles import ROLES, classify_title
from .taxonomy import LOW_SIGNAL, SKILLS, SOFT, find_skills

MAX_PAGES = 12
MAX_CHARS = 60_000


class ResumeError(ValueError):
    """Message is safe to show to the person uploading."""


def extract_text(data: bytes, filename: str = "") -> tuple[str, list[str], int]:
    """(text, hyperlinks, page count) for PDF, DOCX or plain text."""
    name = filename.lower()
    if data.startswith(b"%PDF-") or name.endswith(".pdf"):
        return _pdf(data)
    if data.startswith(b"PK") or name.endswith(".docx"):
        return _docx(data)
    if data.startswith(b"\xd0\xcf\x11\xe0") or name.endswith(".doc"):
        raise ResumeError("Old .doc files can't be read. Save it as PDF or DOCX and try again.")
    try:
        text = data.decode("utf-8")
    except UnicodeDecodeError:
        text = data.decode("latin-1")
    if text and sum(c.isprintable() or c.isspace() for c in text) / len(text) < 0.9:
        raise ResumeError("That file type isn't supported. Upload a PDF, DOCX or TXT résumé.")
    return text[:MAX_CHARS], [], 1


def _pdf(data: bytes) -> tuple[str, list[str], int]:
    from pypdf import PdfReader

    try:
        reader = PdfReader(io.BytesIO(data))
        if reader.is_encrypted and not reader.decrypt(""):
            raise ResumeError("This PDF is password-protected. Upload an unlocked copy.")
        pages, links = [], []
        for page in reader.pages[:MAX_PAGES]:
            pages.append(page.extract_text() or "")
            for ref in page.get("/Annots") or []:
                action = (ref.get_object() or {}).get("/A") or {}
                uri = action.get_object().get("/URI") if hasattr(action, "get_object") else action.get("/URI")
                if uri:
                    links.append(str(uri))
        count = len(reader.pages)
    except ResumeError:
        raise
    except Exception as exc:
        raise ResumeError("This PDF couldn't be read. Try exporting it again, or paste the text instead.") from exc
    text = "\n".join(pages)
    if len(re.sub(r"\s", "", text)) < 80:
        raise ResumeError("This PDF looks like a scan with no selectable text. Export it from your editor, or paste the text instead.")
    return text[:MAX_CHARS], links, count


def _docx(data: bytes) -> tuple[str, list[str], int]:
    import zipfile

    from docx import Document
    from docx.table import Table
    from docx.text.paragraph import Paragraph

    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            if sum(i.file_size for i in archive.infolist()) > 60_000_000:
                raise ResumeError("That document is too large to read safely.")
        document = Document(io.BytesIO(data))
        lines = []
        for block in document.element.body.iterchildren():
            if block.tag.endswith("}p"):
                p = Paragraph(block, document)
                bullet = p.style is not None and "list" in (p.style.name or "").lower()
                lines.append(("• " if bullet and p.text.strip() else "") + p.text)
            elif block.tag.endswith("}tbl"):
                for row in Table(block, document).rows:
                    lines.append("  ".join(dict.fromkeys(c.text.strip() for c in row.cells if c.text.strip())))
        links = [r.target_ref for r in document.part.rels.values() if "hyperlink" in r.reltype]
    except ResumeError:
        raise
    except Exception as exc:
        raise ResumeError("This DOCX couldn't be read. Try saving it as PDF, or paste the text instead.") from exc
    return "\n".join(lines)[:MAX_CHARS], links, max(1, round(sum(map(len, lines)) / 3000))


# --- structure --------------------------------------------------------------------------

_HEADINGS = {
    "summary": r"(professional |career |executive )?(summary|profile|objective)|about( me)?|career objective",
    "education": r"education(al)?( qualifications?| background| details)?|academics?( background| details| qualifications)?|qualifications",
    "experience": r"(work|professional|employment|industry|relevant|internship|career)?\s*(experience|history|employment)s?|internships?|work|experience (and|&) internships?",
    "projects": r"((key|academic|personal|selected|technical|notable|side|major|relevant)\s+)?projects?( work| experience)?|portfolio|open[ -]source( contributions?)?",
    "skills": r"((technical|core|key|professional|relevant|soft|hard)\s+)?(skills?|competenc(y|ies)|expertise|proficienc(y|ies)|tech(nical)? stack|toolkit|technologies)( ?(&|and|/) ?(tools|interests|technologies|abilities|expertise|languages|certifications))?|tools( and technologies)?|areas of expertise",
    "certifications": r"(licenses? (&|and) )?certifications?( (&|and) (courses?|training|licenses?))?|courses?( ?work)?|relevant coursework|training",
    "achievements": r"(honou?rs?|awards?|achievements?|accomplishments?|recognitions?|scholarships?)( ?(&|and|/) ?(honou?rs?|awards?|achievements?|recognitions?|certifications?))?",
    "leadership": r"leadership( experience)?|positions? of responsibilit(y|ies)|extra[ -]?curriculars?( activities)?|activities|volunteer(ing)?( experience| work)?|clubs?|involvement|responsibilities",
    "publications": r"publications?|research( experience| work| papers?)?|papers",
    "other": r"languages|interests|hobbies|references|personal details|declaration",
}
_HEADING_RE = [(name, re.compile(rf"^(?:{p})$", re.I)) for name, p in _HEADINGS.items()]
_BULLET = re.compile(r"^\s*(?:[•●▪■◦‣∙·*○❖➢✓►]|[-–—]\s|\uf0b7|\uf0a7|\x7f|o\s(?=[A-Z]))\s*")


def _heading_of(line: str) -> str | None:
    clean = re.sub(r"^[^\w]+|[^\w)]+$", "", line).strip()
    if re.fullmatch(r"(?:[A-Z] ){3,}[A-Z]", clean):  # "E D U C A T I O N"
        clean = clean.replace(" ", "")
    if not 3 < len(clean) < 48 or _BULLET.match(line):
        return None
    for name, pattern in _HEADING_RE:
        if pattern.match(clean):
            return name
    return None


def split_sections(text: str) -> dict[str, list[str]]:
    found: dict[str, list[str]] = defaultdict(list)
    current = "header"
    for raw in text.splitlines():
        line = re.sub(r"[ \t]+", " ", raw.replace("\u200b", "").replace("\xa0", " ")).strip()
        if not line:
            continue
        heading = _heading_of(line)
        if heading:
            current = heading
            found.setdefault(current, [])
            continue
        inline = re.match(r"^(skills|technical skills|education|languages)\s*[:\-–]\s+(.+)$", line, re.I)
        if inline and current == "header":
            found[_heading_of(inline.group(1)) or current].append(inline.group(2))
            continue
        found[current].append(line)
    return dict(found)


def _is_header(line: str, following: str | None) -> bool:
    """A new project / job line sitting directly under the previous entry's last bullet."""
    if line[:1].islower() or len(line) > 130 or line.endswith((".", ";")):
        return False
    if _DATE_SPAN.search(line) or re.search(r"\s[|–—]\s|\s-\s|\s\|", line):
        return True
    words = re.findall(r"[A-Za-z][\w'’-]*", line)
    capital = sum(w[0].isupper() for w in words if len(w) > 3) / max(1, sum(len(w) > 3 for w in words))
    return bool(following and _BULLET.match(following)) and len(words) <= 12 and capital >= 0.6


def _join_wrapped(lines: list[str]) -> list[str]:
    """PDF text breaks bullets across lines and sometimes orphans the bullet glyph; repair both."""
    fixed: list[str] = []
    pending = False
    for line in lines:
        if re.fullmatch(r"[•●▪■◦‣∙·*❖➢✓►\uf0b7\uf0a7\x7f]", line.strip()):
            pending = True
            continue
        fixed.append("• " + line if pending and not _BULLET.match(line) else line)
        pending = False
    out: list[str] = []
    for i, line in enumerate(fixed):
        following = fixed[i + 1] if i + 1 < len(fixed) else None
        bullet = _BULLET.match(line)
        if bullet:
            out.append("• " + line[bullet.end() :].strip())
        elif out and out[-1].startswith("• ") and (line[:1].islower() or line[:1] in "(,&%+" or (not out[-1].endswith((".", ";")) and len(out[-1]) > 60 and not _is_header(line, following))):
            out[-1] = (out[-1][:-1] if out[-1].endswith("-") and line[:1].islower() else out[-1] + " ") + line
        else:
            out.append(line)
    return out


_MONTHS = {m: i + 1 for i, m in enumerate("jan feb mar apr may jun jul aug sep oct nov dec".split())}
_M = r"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?,?"
_POINT = rf"(?:(?:{_M}\s*)?['’]?\d{{2,4}}|\d{{1,2}}[/.]\d{{4}})"
_NOW = r"(?:present|current|now|ongoing|today|till date|to date)"
_DATE_SPAN = re.compile(rf"(?P<a>(?:{_M}\s*['’]?\d{{2,4}}|\d{{1,2}}[/.]\d{{4}}|\b(?:19|20)\d{{2}}|{_M}(?=\s*(?:-|–|—|to))))\s*(?:-|–|—|to|until)\s*(?P<b>{_POINT}|{_NOW})", re.I)
_SINGLE = re.compile(rf"\b{_M}\s*['’]?(?:20)?\d{{2}}\b", re.I)


def _month_index(value: str, fallback_year: int | None = None, end: bool = False) -> int | None:
    value = value.strip().lower()
    if re.fullmatch(_NOW, value):
        return date.today().year * 12 + date.today().month - 1
    if m := re.fullmatch(r"(\d{1,2})[/.](\d{4})", value):
        return int(m.group(2)) * 12 + min(max(int(m.group(1)), 1), 12) - 1
    month = next((n for key, n in _MONTHS.items() if value.startswith(key)), None)
    year = re.search(r"\d{4}|\d{2}(?!\d)", value)
    y = int(year.group()) if year else fallback_year
    if y is None:
        return None
    if y < 100:
        y += 2000 if y < 60 else 1900
    if not 1960 < y < 2045:
        return None
    return y * 12 + (month - 1 if month else (11 if end else 0))


def _span(line: str) -> tuple[int, int] | None:
    m = _DATE_SPAN.search(line)
    if not m:
        return None
    b = _month_index(m.group("b"), end=True)
    a = _month_index(m.group("a"), fallback_year=b // 12 if b else None)
    return (a, b) if a is not None and b is not None and 0 <= b - a < 600 else None


def _fmt(index: int) -> str:
    return f"{list(_MONTHS)[index % 12].title()} {index // 12}"


def _entries(lines: list[str]) -> list[dict]:
    """Group a section into entries: header lines followed by bullets."""
    entries: list[dict] = []
    for line in _join_wrapped(lines):
        is_bullet = line.startswith("• ")
        content = line[2:] if is_bullet else line
        if is_bullet or (entries and entries[-1]["bullets"] and len(content) > 95 and not _DATE_SPAN.search(content)):
            if not entries:
                entries.append({"head": [], "bullets": []})
            entries[-1]["bullets"].append(content)
        else:
            starts_new = not entries or entries[-1]["bullets"] or (len(entries[-1]["head"]) >= 2 and _DATE_SPAN.search(content) and any(_DATE_SPAN.search(h) for h in entries[-1]["head"]))
            if starts_new:
                entries.append({"head": [], "bullets": []})
            if len(content) > 110 and entries[-1]["head"]:
                entries[-1]["bullets"].append(content)
            else:
                entries[-1]["head"].append(content)
    return [e for e in entries if e["head"] or e["bullets"]]


_TITLE_WORD = re.compile(r"\b(intern|engineer|developer|analyst|manager|designer|scientist|lead|consultant|associate|assistant|researcher|head|founder|director|specialist|coordinator|executive|architect|trainee|officer|writer|editor|tutor|teacher|freelance|president|member|volunteer|ambassador|contributor|fellow|administrator|accountant|recruiter|marketer|programmer|sde)\b", re.I)


def _trim(part: str) -> str:
    part = part.strip(" ,·-–—")
    return part if part.count("(") == part.count(")") else part.strip("()").split("(")[0].strip(" ,")


def _experience(lines: list[str]) -> list[dict]:
    items = []
    for entry in _entries(lines):
        head = " | ".join(entry["head"])
        span = _span(head)
        clean = _SINGLE.sub(" ", _DATE_SPAN.sub(" ", head))
        parts = [_trim(p) for p in re.split(r"\s*[|•·]\s*|\s{2,}|\s[–—-]\s|\t|(?<=[a-z]),\s(?=[A-Z])|\s@\s|\sat\s(?=[A-Z])", clean)]
        parts = [p for p in parts if len(p) > 1]
        title = next((p for p in parts if _TITLE_WORD.search(p) and len(p) < 80), None)
        others = [p for p in parts if p != title]
        org = next((p for p in others if not re.fullmatch(r"(remote|hybrid|on-?site|full[- ]time|part[- ]time|internship)", p, re.I) and not (parse_location(p)[1] and len(p.split()) <= 4)), None)
        if not title and not org:
            continue
        items.append({"title": title or org or "", "org": org if title else None, "start": _fmt(span[0]) if span else None, "end": _fmt(span[1]) if span else None,
                      "months": span[1] - span[0] + 1 if span else None, "_span": span, "bullets": entry["bullets"][:12]})
    return items[:14]


_DEGREE = re.compile(r"\b(b\.?\s?tech|b\.?\s?e\b\.?|b\.?\s?sc|b\.?\s?s\b\.?|b\.?\s?a\b\.?|bba|bca|b\.?\s?com|b\.?\s?des|bachelor'?s?|m\.?\s?tech|m\.?\s?sc|m\.?\s?s\b\.?|mba|mca|m\.?\s?a\b\.?|master'?s?|ph\.?\s?d|doctorate|diploma|associate'?s? degree|undergraduate)(?![a-z])", re.I)
_SCHOOL = re.compile(r"\b(university|institute|college|school|academy|iit|nit|iiit|bits|polytechnic|universität|université)\b", re.I)


def _education(lines: list[str]) -> list[dict]:
    items: list[dict] = []
    for line in lines:
        line = _BULLET.sub("", line)
        degree, school = _DEGREE.search(line), _SCHOOL.search(line)
        if degree and degree.group().strip().lower() in {"be", "ba", "ma", "ms", "bs"} and not re.search(r"\b(BE|BA|MA|MS|BS)\b", line):
            degree = None
        if degree or school:
            fresh = not items or (degree and items[-1]["degree"]) or (school and items[-1]["school"])
            if fresh:
                items.append({"degree": None, "school": None, "end_year": None, "score": None})
            if degree:
                items[-1]["degree"] = re.split(r"\s{2,}|\||\s[–—]\s|(?:19|20)\d\d", line[degree.start():])[0].strip(" ,(-")[:110]
            if school and not items[-1]["school"]:
                part = next((p for p in re.split(r"\s{2,}|\||\s[–—-]\s|,\s", line) if _SCHOOL.search(p)), line)
                items[-1]["school"] = re.sub(r"\s*\(?\b(?:19|20)\d\d.*$", "", part).strip(" ,")[:110]
        if items:
            years = [int(y) for y in re.findall(r"\b((?:19|20)\d{2})\b", line)]
            if m := re.search(r"\b20\d\d\s*[-–]\s*(\d{2})\b(?!\d)", line):
                years.append(2000 + int(m.group(1)))
            if years:
                items[-1]["end_year"] = max(years + ([items[-1]["end_year"]] if items[-1]["end_year"] else []))
            if m := re.search(r"(?:c?gpa|grade|percentage|score)\s*[:\-–]?\s*(\d+(?:\.\d+)?\s*(?:/\s*\d+(?:\.\d+)?|%)?)", line, re.I):
                items[-1]["score"] = m.group(1).strip()
    return items[:5]


_EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+\w")
_PHONE = re.compile(r"(?<![\w/])(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,5}\)?[\s.-]?){1,3}\d{3,5}(?!\d)")
_URL = re.compile(r"(?:https?://)?(?:www\.)?((?:linkedin\.com/in|github\.com|gitlab\.com|leetcode\.com|kaggle\.com|behance\.net|dribbble\.com|medium\.com|codeforces\.com|x\.com|twitter\.com)/[\w@./%-]+|(?!b\.tech|m\.tech)[\w-]+\.(?:dev|me|io|tech|vercel\.app|netlify\.app|github\.io)(?:/[\w./-]*)?)", re.I)


def _contact(text: str, links: list[str]) -> dict:
    top = text[:1500]
    header = _EMAIL.sub(" ", "\n".join(text.splitlines()[:10]))
    urls = {m.group(1).rstrip("/.") for m in _URL.finditer(header)} | {m.group(1).rstrip("/.") for m in _URL.finditer(text) if "/" in m.group(1)} | {re.sub(r"^https?://(www\.)?", "", u).rstrip("/") for u in links if u.startswith("http")}
    email = _EMAIL.search(text)
    phone = next((m.group().strip() for m in _PHONE.finditer(top) if 9 <= len(re.sub(r"\D", "", m.group())) <= 14 and not re.search(r"(19|20)\d\d\s*[-–]\s*(19|20)\d\d", m.group())), None)
    name = None
    for line in text.splitlines()[:8]:
        candidate = re.split(r"\s[|•·]\s|\s{3,}|,", re.sub(r"\s+", " ", line).strip())[0].strip()
        words = candidate.split()
        if 1 < len(words) <= 5 and not re.search(r"[@\d/:]|resume|curriculum|vitae", candidate, re.I) and all(re.match(r"^[^\W\d_][\w.'’-]*$", w) for w in words) and not classify_title(candidate) and not _heading_of(candidate):
            name = candidate.title() if candidate.isupper() or candidate.islower() else candidate
            break
    countries, cities, _ = parse_location(" ".join(text.splitlines()[:8]))

    def pick(host: str) -> str | None:
        return next((u for u in sorted(urls, key=len) if u.lower().startswith(host)), None)

    own = [u for u in urls if not re.match(r"(linkedin|github|gitlab|leetcode|mailto|x\.com|twitter)", u, re.I)]
    return {"name": name, "email": email.group() if email else None, "phone": phone, "linkedin": pick("linkedin.com/in"), "github": pick("github.com"), "links": sorted(own, key=len)[:4],
            "city": cities[0].title() if cities else None, "country": countries[0] if countries else None}


_SECTOR_WORDS = {"operations", "finance", "sales", "marketing", "business", "people", "legal", "science", "mechanical", "security", "soft", "product"}


def _skills(sections: dict[str, list[str]]) -> list[dict]:
    """Every skill with proof: where it appears, and whether it was used or just listed."""
    record: dict[str, dict] = {}
    for section, lines in sections.items():
        joined = _join_wrapped(lines)
        for line in joined:
            employer_line = section == "experience" and not line.startswith("• ") and len(line) < 110
            for mention in {m.skill: m for m in find_skills(line, trusted=section == "skills")}.values():
                if employer_line and SKILLS[mention.skill].category in _SECTOR_WORDS:
                    continue  # "Northline Logistics" is an employer, not a logistics skill
                item = record.setdefault(mention.skill, {"name": mention.skill, "category": SKILLS[mention.skill].category, "count": 0, "places": [], "proof": None})
                item["count"] += 1
                if section not in item["places"]:
                    item["places"].append(section)
                if section in {"experience", "projects", "publications", "leadership"} and len(line) > 30 and (item["proof"] is None or (re.search(r"\d", line) and not re.search(r"\d", item["proof"]))):
                    item["proof"] = line.removeprefix("• ")[:240]
    for item in record.values():
        used = {"experience", "projects", "publications"} & set(item["places"])
        item["strength"] = 3 if "experience" in used or len(used) > 1 or (used and item["count"] >= 3) else 2 if used else 1
    return sorted(record.values(), key=lambda s: (s["name"] in SOFT, -s["strength"], -s["count"], s["name"]))


def _seniority(months: int, title_text: str, education: list[dict], today: date) -> str:
    grad = max((e["end_year"] for e in education if e["end_year"]), default=None)
    studying = grad is not None and (grad > today.year or (grad == today.year and today.month <= 5))
    if studying and months < 30:
        return "student"
    if months < 18:
        return "entry"
    if months < 60:
        return "mid"
    return "senior"


def parse_resume(text: str, links: list[str] | None = None, pages: int = 1) -> dict:
    today = date.today()
    sections = split_sections(text)
    experience = _experience(sections.get("experience", []))
    projects = []
    for entry in _entries(sections.get("projects", [])):
        name = re.split(r"\s[|–—]\s|\s{2,}|\s-\s|:\s", _DATE_SPAN.sub("", entry["head"][0]))[0].strip(" ,|-")[:80] if entry["head"] else entry["bullets"][0][:60]
        body = " ".join(entry["head"] + entry["bullets"])
        projects.append({"name": name, "bullets": entry["bullets"][:8], "skills": list(dict.fromkeys(m.skill for m in find_skills(body) if m.skill not in SOFT))[:10]})
    covered, professional = set(), set()
    for item in experience:
        if span := item.pop("_span"):
            months = set(range(span[0], span[1] + 1))
            covered |= months
            if not re.search(r"\bintern|trainee|volunteer|ambassador|member|student", item["title"], re.I):
                professional |= months
    education = _education(sections.get("education", []))
    skills = _skills(sections)
    contact = _contact(text, links or [])
    titles = " ".join(i["title"] for i in experience)
    return {
        "contact": contact, "summary": " ".join(sections.get("summary", []))[:600], "education": education, "experience": experience, "projects": projects[:10], "skills": skills,
        "months": len(covered), "professional_months": len(professional), "seniority": _seniority(len(professional), titles, education, today),
        "grad_year": max((e["end_year"] for e in education if e["end_year"]), default=None), "sections": [s for s in sections if s != "header"], "pages": pages, "words": len(text.split()),
        "suggested": suggest_roles(skills, experience, projects, sections), "chunks": chunks(sections, skills, experience, projects), "text": text,
    }


def suggest_roles(skills: list[dict], experience: list[dict], projects: list[dict], sections: dict[str, list[str]]) -> list[dict]:
    """Role families this résumé already supports, strongest first."""
    have = {s["name"]: s["strength"] for s in skills}
    votes: dict[str, float] = defaultdict(float)
    for i, item in enumerate(experience[:5]):
        for rid, confidence in classify_title(item["title"]):
            votes[rid] += confidence * (1.2 if i == 0 else 0.7)
    for line in (sections.get("header", [])[:4] + sections.get("summary", [])[:3]):
        for rid, confidence in classify_title(line[:120]):
            votes[rid] += confidence * 0.45
    scored = []
    for role in ROLES.values():
        core = [s for s in role.skills if s not in LOW_SIGNAL] or role.skills
        coverage = sum(min(have.get(s, 0), 3) / 3 for s in core) / len(core)
        present = [s for s in core if s in have]
        score = coverage * 1.6 + min(votes.get(role.id, 0), 1.6) * 0.7
        if len(present) >= 2 or votes.get(role.id, 0) > 0.6:
            scored.append((score, role, present))
    scored.sort(key=lambda x: -x[0])
    return [{"id": r.id, "title": r.label, "score": round(min(1.0, s / 2), 2), "because": because} for s, r, because in scored[:6] if s > 0.35]


def chunks(sections: dict, skills: list[dict], experience: list[dict], projects: list[dict]) -> list[dict]:
    """Pieces of the résumé that get embedded, so a match can point at the one that earned it."""
    out = []
    top = [s["name"] for s in skills if s["name"] not in SOFT][:22]
    if top:
        out.append({"label": "Skills overall", "kind": "skills", "text": "Skills: " + ", ".join(top)})
    if sections.get("summary"):
        out.append({"label": "Summary", "kind": "summary", "text": " ".join(sections["summary"])[:500]})
    for item in experience[:5]:
        label = item["title"] + (f" at {item['org']}" if item.get("org") else "")
        out.append({"label": label, "kind": "experience", "text": (label + ". " + " ".join(item["bullets"]))[:700]})
    for item in projects[:6]:
        out.append({"label": item["name"], "kind": "project", "text": (f"Project: {item['name']}. {', '.join(item['skills'])}. " + " ".join(item["bullets"]))[:700]})
    return out
