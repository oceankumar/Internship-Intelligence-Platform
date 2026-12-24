"""Turn a raw job posting into structured, comparable facts.

Everything here is read from the posting itself. When a posting does not state
something (pay, visa policy, years of experience) the field stays None and the UI
says so; nothing is guessed.
"""

from __future__ import annotations

import html
import re
from collections import Counter
from datetime import datetime, timezone

from .geo import COUNTRIES, infer_countries, parse_location
from .roles import classify_title
from .taxonomy import LOW_SIGNAL, find_skills

_BLOCK = re.compile(r"<\s*(?:br|/p|/div|/li|/h[1-6]|/ul|/ol|/tr|hr|/section)[^>]*>", re.I)
_LI = re.compile(r"<\s*li[^>]*>", re.I)
_HEAD = re.compile(r"<\s*h[1-6][^>]*>", re.I)
_TAG = re.compile(r"<[^>]{0,2000}>")
_SCRIPT = re.compile(r"<(script|style)\b.*?</\1\s*>", re.I | re.S)


def html_to_text(raw: str) -> str:
    text = raw or ""
    if "&lt;" in text and "<" not in text:
        text = html.unescape(text)
    text = _SCRIPT.sub(" ", text)
    text = _LI.sub("\n• ", text)
    text = _HEAD.sub("\n\n", text)
    text = _BLOCK.sub("\n", text)
    text = html.unescape(_TAG.sub("", text)).replace("\xa0", " ").replace("\u200b", "")
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.splitlines()]
    out: list[str] = []
    for line in lines:
        if line in {"•", "-", "·"}:
            continue
        if line or (out and out[-1]):
            out.append(line)
    return "\n".join(out).strip()


_SECTIONS = [
    ("nice", re.compile(r"nice[ -]to[ -]have|preferred|bonus|plus(es)?\b|good to have|desirable|extra credit|brownie|even better|ideally|stand out|great if|would be (a )?(plus|great)", re.I)),
    ("need", re.compile(r"requirement|qualification|what (we|you)('| a)?re? (looking|need|bring)|you (have|bring|are|might|may|should|will need|'ll need)|who you are|must[ -]have|about you|your (profile|background|experience|skills)|skills|experience|eligib|what we look|ideal candidate|we('| a)re looking|what it takes|you.ll (have|bring|need)|minimum|basic", re.I)),
    ("do", re.compile(r"responsibilit|what you.?ll|you will|you'll|the role|about the (role|job|position|opportunity|internship|team)|day[ -]to[ -]day|duties|job description|key (tasks|activities)|in this role|your (role|mission|impact)|what will you|overview|position summary", re.I)),
    ("perks", re.compile(r"benefit|perk|what we offer|compensation|salary|pay range|why (join|work|us)|we offer|equal opportunit|accommodation|privacy|disclaimer|eeo", re.I)),
    ("company", re.compile(r"about (us|the company|[A-Z][\w&.]+( [A-Z][\w&.]+)?$)|who we are|our (company|mission|story|values|culture)|company (description|overview)", re.I)),
]


def _heading(line: str) -> str | None:
    clean = line.strip(" :*#•-–")
    if not clean or line.startswith("•") or len(clean) > 75 or (clean.endswith((".", ",", ";")) and len(clean) > 30):
        return None
    if not (line.rstrip().endswith(":") or len(clean.split()) <= 8):
        return None
    name = next((name for name, pattern in _SECTIONS if pattern.search(clean)), None)
    # "5+ years of experience" and "Strong SQL skills" are requirements, not headings.
    if name and not line.rstrip().endswith(":") and (re.search(r"\d", clean) or any(m.skill not in LOW_SIGNAL for m in find_skills(clean))):
        return None
    return name


def sections(text: str) -> list[tuple[str, str]]:
    current, blocks = "intro", []
    for line in text.splitlines():
        found = _heading(line)
        if found:
            current = found
            continue
        if line.strip():
            blocks.append((current, line))
    return blocks


_NICE_INLINE = re.compile(r"\b(nice to have|a plus|is a plus|bonus|preferred|good to have|ideally|desirable|advantageous|not required)\b", re.I)


def split_skills(title: str, text: str) -> tuple[list[str], list[str]]:
    need: Counter[str] = Counter()
    nice: Counter[str] = Counter()
    for skill in {m.skill for m in find_skills(title)}:
        need[skill] += 3
    for section, line in sections(text):
        if section in {"perks", "company"}:
            continue
        weight = {"need": 2, "nice": 2, "do": 1, "intro": 0.5}[section]
        # Long paragraphs mix must-haves and nice-to-haves, so they are judged sentence by sentence.
        for part in re.split(r"(?<=[.;])\s+(?=[A-Z])", line) if len(line) > 180 else [line]:
            optional = section == "nice" or _NICE_INLINE.search(part)
            stated = weight if section != "intro" or not re.search(r"require|must|experience|proficien|knowledge|skills", part, re.I) else 2
            for skill in {m.skill for m in find_skills(part)}:
                (nice if optional else need)[skill] += stated
    required = [s for s, w in need.most_common() if w >= 1][:16]
    return required, [s for s, _ in nice.most_common() if s not in required][:10]


_YEARS = re.compile(
    r"(?<![\d.$])(\d{1,2})(?:\s*(?:\+|plus))?(?:\s*(?:-|–|to)\s*(\d{1,2})\s*\+?)?\s*(?:\+\s*)?(years?|yrs?|months?)\b(?!\s*(?:old|ago|in business|of age|history|warranty|vesting))(?P<tail>[^.\n]{0,60})", re.I)


def experience_years(text: str) -> tuple[float | None, float | None]:
    """Smallest stated experience requirement that reads as a requirement."""
    best: tuple[float, float | None] | None = None
    for m in _YEARS.finditer(text):
        around = text[max(0, m.start() - 60) : m.start()].lower() + m.group("tail").lower()
        if not re.search(r"experience|exp\b|work(ed|ing)|background|track record|industry|professional|hands-on|relevant", around):
            continue
        if re.search(r"we have|our (team|company)|founded|over the (last|past)|for (over|more than)|contract|duration|program|internship of", around) and "experience" not in around:
            continue
        scale = 12 if m.group(3).lower().startswith("month") else 1
        low, high = int(m.group(1)) / scale, int(m.group(2)) / scale if m.group(2) else None
        if low > 20:
            continue
        if best is None or low < best[0]:
            best = (round(low, 1), round(high, 1) if high and high >= low else None)
    return best or (None, None)


_INTERN = re.compile(r"\bintern(s|ship|ships)?\b|\bco-?op\b|working student|werkstudent|\bpraktik|summer (analyst|associate)|industrial trainee|stagiaire|\bstage\b(?= )|student (researcher|worker)|apprentice", re.I)
_LEVELS = [
    ("exec", re.compile(r"\b(vp|vice president|chief|head of|c[teofm]o|president|general manager|director)\b", re.I)),
    ("lead", re.compile(r"\b(staff|principal|lead(?! gen)|manager|architect|distinguished|fellow)\b", re.I)),
    ("senior", re.compile(r"\b(senior|sr\.?|snr|iii|iv|expert|experienced)\b", re.I)),
    ("entry", re.compile(r"\b(junior|jr\.?|entry[ -]level|new ?grad(uate)?s?|graduate|fresher|early career|trainee|associate|sde[ -]?(1|i)|university grad|campus|apprentice|engineer (i|1)|analyst (i|1)|2027 (start|grad)|2026 (start|grad))\b", re.I)),
]
_NOT_LEAD = re.compile(r"(product|account|project|program|community|social media|customer success|marketing|office|relationship|partner|content|campaign|brand|operations) manager", re.I)


def level_of(title: str, years: float | None, hint: str = "") -> str:
    # A board's own label only counts when the title doesn't contradict it. "Internal Audit" is not an intern.
    senior = any(name != "entry" and p.search(title) for name, p in _LEVELS) and not _NOT_LEAD.search(title)
    if _INTERN.search(title) or (_INTERN.search(hint) and not senior):
        return "intern"
    for name, pattern in _LEVELS:
        if pattern.search(title):
            if name == "lead" and not re.search(r"\b(staff|principal|lead|architect|distinguished)\b", title, re.I) and _NOT_LEAD.search(title):
                continue  # a product manager manages a product, not people
            if name == "entry" and years is not None and years >= 4:
                break
            return name
    lowered = hint.lower()
    if re.search(r"entry|junior|graduate", lowered):
        return "entry"
    if re.search(r"senior|director|lead|executive", lowered) and years is None:
        return "senior"
    if years is not None:
        return "entry" if years <= 1 else "mid" if years < 5 else "senior"
    return "mid"


def job_type(title: str, hint: str = "") -> str:
    blob = f"{title} {hint}".lower()
    if re.search(r"\bpart[ -]?time\b", blob):
        return "part-time"
    if re.search(r"\b(contract(or)?|freelance|temporary|fixed[ -]term|temp|consultant contract)\b", blob):
        return "contract"
    return "full-time"


_CUR = {"$": "USD", "₹": "INR", "€": "EUR", "£": "GBP", "inr": "INR", "rs": "INR", "rs.": "INR", "usd": "USD", "eur": "EUR", "gbp": "GBP", "cad": "CAD", "aud": "AUD", "sgd": "SGD", "ca$": "CAD", "c$": "CAD", "a$": "AUD", "s$": "SGD", "us$": "USD", "chf": "CHF"}
_AMOUNT = r"(\d{1,3}(?:,\d{2,3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s*(k|lpa|lakhs?|lacs?)?"
_PAY = re.compile(
    rf"(?P<cur>ca\$|us\$|c\$|a\$|s\$|[$₹€£]|\b(?:inr|usd|eur|gbp|cad|aud|sgd|chf|rs\.?))\s*{_AMOUNT}(?:\s*(?:-|–|—|to|and)\s*(?:(?:ca\$|us\$|[$₹€£])|(?:inr|usd|eur|gbp|rs\.?))?\s*{_AMOUNT})?"
    r"(?P<tail>[^\n]{0,45})", re.I)
_TO_USD = {"USD": 1, "INR": 0.0117, "EUR": 1.13, "GBP": 1.32, "CAD": 0.72, "AUD": 0.65, "SGD": 0.77, "CHF": 1.22}


def parse_pay(text: str) -> dict | None:
    for m in _PAY.finditer(text):
        before, tail = text[max(0, m.start() - 70) : m.start()].lower(), m.group("tail").lower()
        window = before + " " + tail
        if not re.search(r"salary|compensation|pay\b|stipend|range|per (hour|year|month|annum|week)|/ ?(hr|hour|yr|year|mo|month|week)|annual|hourly|base|lpa|lakh|wage|ote|ctc", window + (m.group(3) or "")):
            continue
        if re.search(r"raised|funding|revenue|valuation|billion|million|\barr\b|series [a-e]\b|401|bonus of|reimburse|allowance|stipend for|budget", window) and not re.search(r"salary|per hour|hourly|base", window):
            continue

        def amount(value: str | None, unit: str | None) -> float | None:
            if not value:
                return None
            number, unit = float(value.replace(",", "")), (unit or "").lower()
            return number * 1000 if unit == "k" else number * 100_000 if unit.startswith(("l",)) else number

        low, high = amount(m.group(2), m.group(3)), amount(m.group(4), m.group(5))
        if m.group(5) and not m.group(3) and low and low < 1000:
            low = amount(m.group(2), m.group(5))
        if not low:
            continue
        near = tail[:32] + " " + before[-40:]
        if re.search(r"hour|/ ?hr|hourly", near):
            period = "hour"
        elif re.search(r"month|/ ?mo\b", near):
            period = "month"
        elif re.search(r"per week|/ ?week|weekly", near):
            period = "week"
        else:
            period = "hour" if low < 200 else "month" if low < 12_000 and m.group("cur") != "₹" else "year"
        currency = _CUR.get(m.group("cur").lower(), "USD")
        if not sane_pay(low, high, currency, period):
            continue
        return {"min": low, "max": high if high and high >= low else None, "currency": currency, "period": period}
    return None


def sane_pay(low: float, high: float | None, currency: str, period: str) -> bool:
    yearly = low * {"hour": 2080, "week": 52, "month": 12, "year": 1}[period] * _TO_USD.get(currency, 1)
    return 500 <= yearly <= 1_500_000 and (not high or high <= low * 8)


def pay_label(pay: dict | None) -> str | None:
    if not pay:
        return None
    symbol = {"USD": "$", "INR": "₹", "EUR": "€", "GBP": "£", "CAD": "CA$", "AUD": "A$", "SGD": "S$"}.get(pay["currency"], pay["currency"] + " ")

    def short(value: float) -> str:
        if pay["currency"] == "INR" and value >= 100_000:
            return f"{value / 100_000:.1f}".rstrip("0").rstrip(".") + "L"
        if value >= 10_000:
            return f"{value / 1000:.0f}k"
        return f"{value:,.0f}" if value == int(value) else f"{value:,.2f}"

    low, high = short(pay["min"]), short(pay["max"]) if pay.get("max") else ""
    amount = symbol + low + (f"–{high}" if high and high != low else "")
    return f"{amount} / {pay['period']}"


_NO_VISA = re.compile(r"(not|unable to|cannot|can't|won't|does not|do not|will not)[^.\n]{0,50}(sponsor)|without (the need for |requiring )?(visa |employment )?sponsorship|no (visa )?sponsorship|(u\.?s\.?|united states) citizen(ship)?[^.\n]{0,30}(required|only)|must be (a )?(u\.?s\.? citizen|us person)|itar|security clearance", re.I)
_YES_VISA = re.compile(r"(we|will|can|do|able to|offer|provide)[^.\n]{0,30}(visa )?sponsor(ship)?|visa sponsorship (is )?(available|provided|offered)", re.I)
_GRAD = re.compile(r"(graduat\w*|class of|batch|degree by|passing out|pass-?out|expected)[^.\n]{0,60}", re.I)
_DEADLINE = re.compile(r"(?:appl(?:y|ications?)[^.\n]{0,40}(?:by|before|until|closes? on|close|deadline)|deadline)[^.\n]{0,20}?((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d{1,2},? 20\d\d)", re.I)


def degrees_of(text: str) -> list[str]:
    found = []
    if re.search(r"\bph\.?d\b|doctora", text, re.I):
        found.append("PhD")
    if re.search(r"\bmaster'?s?\b(?! data)|\bm\.?s\.?\b(?= (in|degree|or))|m\.?tech|\bmba\b", text, re.I):
        found.append("Master's")
    if re.search(r"bachelor|undergrad|\bb\.?s\.?\b(?= (in|degree|or))|b\.?tech|b\.?e\.?/|\bba/bs\b|bs/ms|pursuing (a|an|your) (degree|bachelor)", text, re.I):
        found.append("Bachelor's")
    return found


def remote_mode(location: str, title: str, text: str, hint: str = "") -> str:
    hint = hint.lower()
    if hint in {"remote", "hybrid", "onsite"}:
        return hint
    where = f"{location} {title}".lower()
    if "hybrid" in where:
        return "hybrid"
    if re.search(r"\bremote\b|work from home|\bwfh\b|anywhere|distributed", where):
        return "remote"
    head = text[:6000].lower()
    if re.search(r"\bhybrid\b", head) and re.search(r"hybrid (work|role|model|schedule|position|environment|office)|days? (a|per) week in|in[- ]office", head):
        return "hybrid"
    if re.search(r"(this|the) (role|position|internship|job) (is|can be) (fully |100% )?remote|fully remote (role|position|team)|100% remote", head):
        return "remote"
    return "onsite" if location.strip() else "unknown"


_EN = re.compile(r"\b(the|and|you|with|for|our|will|are|your|this|have|to|of)\b", re.I)


def is_english(text: str) -> bool:
    words = text.split()[:300]
    return len(words) < 12 or len(_EN.findall(" ".join(words))) / len(words) > 0.09


def clean_company(name: str) -> str:
    name = re.sub(r"\s+", " ", name).strip()
    name = re.sub(r"^(careers at|jobs at|join|work at)\s+", "", name, flags=re.I)
    name = re.sub(r"\s*[-–|(]?\s*\b(job board|careers?( page| site)?|early careers?( programs?)?|external|university( recruiting)?|campus|jobs|internships?)\)?$", "", name, flags=re.I)
    name = re.sub(r",?\s*\b(pvt|private)\b\.?\s*\b(ltd|limited)\b\.?$", "", name, flags=re.I)
    return name.strip(" -–|,")[:80]


SCAM = re.compile(r"registration fee|security deposit|pay(ment)? (to|for) (join|enrol|training)|certificate (fee|charges)|whatsapp (us|me|your)|telegram (channel|group)|earn (from home|daily)|no experience.{0,30}earn", re.I)
BLOCKED = {"unified mentor", "bharat intern", "internpe", "wake up whistle", "codsoft", "oasis infobyte", "cognifyz", "codeclause"}


def enrich(raw: dict) -> dict | None:
    """Raw adapter record -> index record, or None when it should not be listed."""
    title = re.sub(r"\s+", " ", html.unescape(raw["title"])).strip(" -–|")[:160]
    company = clean_company(html.unescape(raw.get("company") or ""))
    if len(title) < 3 or not company or not str(raw.get("url", "")).startswith("http") or company.lower() in BLOCKED:
        return None
    text = html_to_text(raw.get("html") or "") or (raw.get("text") or "")
    text = text[:14_000]
    if text and not is_english(text):
        return None
    places = [p.strip() for p in raw.get("locations") or [] if p and p.strip()]
    countries: dict[str, None] = dict.fromkeys(c for c in raw.get("countries") or [] if c in COUNTRIES)
    cities: dict[str, None] = {}
    worldwide = bool(raw.get("worldwide"))
    for place in places:
        codes, towns, world = parse_location(place)
        if not raw.get("countries"):
            countries.update(dict.fromkeys(codes))
        cities.update(dict.fromkeys(towns))
        worldwide |= world and not codes
    inferred = False
    if not countries and not worldwide:
        codes, towns = infer_countries(title, text)
        countries.update(dict.fromkeys(codes))
        cities.update(dict.fromkeys(towns))
        inferred = bool(codes)
    need, nice = split_skills(title, text)
    low, high = experience_years("\n".join(line for s, line in sections(text) if s not in {"company", "perks"}))
    if low is None and raw.get("years"):
        low, high = raw["years"]
    hint = raw.get("type_hint") or ""
    level = level_of(title, low, f"{raw.get('level_hint') or ''} {hint}")
    pay = raw.get("pay") or parse_pay(text)
    # Only sentences about graduating are searched, so "founded in 2027 Series B" noise never matches.
    grad = sorted({int(y) for m in _GRAD.finditer(text) for y in re.findall(r"\b(20[23]\d)\b", m.group())})
    visa = raw.get("visa")
    if visa is None and text:
        visa = "no" if _NO_VISA.search(text) else "yes" if _YES_VISA.search(text) else None
    deadline = raw.get("deadline")
    if not deadline and (m := _DEADLINE.search(text)):
        for fmt in ("%B %d %Y", "%b %d %Y"):
            try:
                deadline = int(datetime.strptime(m.group(1).replace(",", "").replace(".", ""), fmt).replace(tzinfo=timezone.utc).timestamp())
                break
            except ValueError:
                continue
    return {
        "title": title, "company": company, "url": raw["url"], "source": raw["source"], "board": raw.get("board"),
        "places": places[:8], "countries": list(countries)[:45], "cities": list(cities)[:10], "worldwide": worldwide, "inferred": inferred,
        "mode": remote_mode(" ".join(places), title, text, raw.get("mode") or ""),
        "type": "internship" if level == "intern" else job_type(title, hint), "level": level,
        "years": low, "years_max": high, "need": need, "nice": nice, "roles": [list(r) for r in classify_title(title)],
        "pay": pay, "pay_label": pay_label(pay), "posted": raw.get("posted"), "deadline": deadline,
        "degrees": raw.get("degrees") or degrees_of(text), "grad": grad[:4], "visa": visa, "season": raw.get("season"),
        "thin": len(text) < 280, "flag": bool(SCAM.search(text)), "text": text,
    }


_LEGAL = re.compile(r"\b(inc|llc|ltd|limited|pvt|private|corp|corporation|gmbh|co|plc|technologies|technology|labs|software)\b\.?", re.I)


def dedupe_key(job: dict) -> tuple[str, str]:
    company = re.sub(r"[^a-z0-9]", "", _LEGAL.sub("", job["company"].lower())) or job["company"].lower()
    title = re.sub(r"\(.*?\)|\b(20\d\d|summer|winter|fall|spring|remote|hybrid|onsite)\b", " ", job["title"].lower())
    return company, " ".join(re.findall(r"[a-z0-9+#]+", title))
