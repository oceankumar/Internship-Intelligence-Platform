"""Adapters for free, public, keyless job sources. Each yields plain raw records.

Public job-board APIs and feeds only, within each site's robots rules. Hosts that rate-limit or
challenge automated clients (The Muse, Workday) are deliberately not scraped.
"""

from __future__ import annotations

import asyncio
import html
import json
import re
import time
from collections import defaultdict
from datetime import datetime
from pathlib import Path
from urllib.parse import unquote

import httpx

from app.engine.geo import country_code
from app.engine.roles import classify_title

USER_AGENT = "InternAI-index/4.0 (+https://github.com/oceankumar/Internship-Intelligence-Platform)"
BOARDS: dict[str, list[str]] = json.loads((Path(__file__).parent / "boards.json").read_text())
NAMES = {
    "cred": "CRED", "paytm": "Paytm", "hevodata": "Hevo Data", "fampay": "FamPay", "indmoney": "INDmoney", "openai": "OpenAI", "1password": "1Password", "n8n": "n8n", "posthog": "PostHog",
    "langchain": "LangChain", "llamaindex": "LlamaIndex", "elevenlabs": "ElevenLabs", "clickhouse": "ClickHouse", "workos": "WorkOS", "gigaml": "Giga", "uipath": "UiPath", "assemblyai": "AssemblyAI",
    "octoenergy": "Octopus Energy", "brillio-2": "Brillio", "tri": "Toyota Research Institute", "ro": "Ro", "woven-by-toyota": "Woven by Toyota", "matchgroup": "Match Group", "jumpcloud": "JumpCloud",
    "kraken.com": "Kraken", "supabase": "Supabase", "deepl": "DeepL", "livekit": "LiveKit", "signoz": "SigNoz", "spotdraft": "SpotDraft", "rivianvw.tech": "Rivian & VW Group Tech", "coderabbit": "CodeRabbit",
    "crypto": "Crypto.com", "xsolla": "Xsolla", "cfsenergy": "Commonwealth Fusion Systems", "mistral.ai": "Mistral AI", "physicalintelligence": "Physical Intelligence", "motherduck": "MotherDuck", "lancedb": "LanceDB",
    "weekdayworks": "Weekday", "stable-money1": "Stable Money", "paytmpayments": "Paytm Payments Services", "smart-working-solutions": "Smart Working", "merklescience": "Merkle Science", "ion": "ION", "aiprise": "AiPrise", "cynlr": "CynLr",
    "humanarchive": "Human Archive", "airbound": "Airbound", "thea.energy": "Thea Energy", "regal.ai": "Regal", "persona.ai": "Persona AI", "bis": "BIS", "pocketfm": "Pocket FM", "aledade": "Aledade", "gopuff": "Gopuff", "floqast": "FloQast", "sonarsource": "Sonar",
}


def pretty(slug: str) -> str:
    if slug.lower() in NAMES:
        return NAMES[slug.lower()]
    clean = re.sub(r"[-_]+", " ", unquote(slug)).strip()
    clean = re.sub(r"\s\d$", "", clean)
    return clean if any(c.isupper() for c in clean) else " ".join(w if len(w) < 3 else w.capitalize() for w in clean.split()) if " " in clean else clean.capitalize()


def stamp(value) -> int | None:
    if value in (None, "", 0):
        return None
    try:
        if isinstance(value, (int, float)) or str(value).isdigit():
            number = int(value)
            return number // 1000 if number > 10**11 else number
        return int(datetime.fromisoformat(str(value).replace("Z", "+00:00").replace(" UTC", "+00:00")).timestamp())
    except (ValueError, OverflowError):
        return None


class Http:
    """Polite client: per-host concurrency, one retry, honours 429 by backing off."""

    def __init__(self, client: httpx.AsyncClient, per_host: int = 10):
        self.client = client
        self.gates: dict[str, asyncio.Semaphore] = defaultdict(lambda: asyncio.Semaphore(per_host))
        self.gates["himalayas.app"] = asyncio.Semaphore(2)
        self.gates["api.smartrecruiters.com"] = asyncio.Semaphore(8)
        self.gates["apply.workable.com"] = asyncio.Semaphore(2)

    async def get(self, url: str, **params) -> httpx.Response:
        async with self.gates[httpx.URL(url).host]:
            for attempt in (0, 1, 2):
                try:
                    response = await self.client.get(url, params=params or None)
                    if response.status_code == 429 and attempt < 2:
                        await asyncio.sleep(min(float(response.headers.get("retry-after", 0) or 0), 8) or 2 * (attempt + 1))
                        continue
                    response.raise_for_status()
                    return response
                except (httpx.TransportError, httpx.TimeoutException):
                    if attempt == 2:
                        raise
                    await asyncio.sleep(1 + attempt)
        raise RuntimeError("unreachable")

    async def json(self, url: str, **params):
        return (await self.get(url, **params)).json()


# --- company boards -------------------------------------------------------------------

async def greenhouse(http: Http, token: str) -> list[dict]:
    data = await http.json(f"https://boards-api.greenhouse.io/v1/boards/{token}/jobs", content="true")
    rows = []
    for j in data.get("jobs", []):
        place = (j.get("location") or {}).get("name") or ""
        rows.append({"source": "greenhouse", "board": token, "title": j["title"], "company": j.get("company_name") or pretty(token), "url": j["absolute_url"],
                     "locations": re.split(r"\s*[;|•]\s*|\s+or\s+", place), "html": html.unescape(j.get("content") or ""), "posted": stamp(j.get("first_published") or j.get("updated_at")),
                     "deadline": stamp(j.get("application_deadline")), "type_hint": " ".join(d.get("name") or "" for d in (j.get("departments") or [])[:1] if re.search(r"\binterns?(hips?)?\b", d.get("name") or "", re.I))})
    return rows


async def lever(http: Http, token: str) -> list[dict]:
    rows = []
    for j in await http.json(f"https://api.lever.co/v0/postings/{token}", mode="json"):
        cat = j.get("categories") or {}
        body = (j.get("description") or "") + "".join(f"<h3>{b.get('text', '')}</h3><ul>{b.get('content', '')}</ul>" for b in j.get("lists") or []) + (j.get("additional") or "")
        pay = j.get("salaryRange") or {}
        period = {"per-year-salary": "year", "per-hour-wage": "hour", "per-month-salary": "month"}.get(pay.get("interval") or "")
        rows.append({"source": "lever", "board": token, "title": j["text"], "company": pretty(token), "url": j["hostedUrl"], "locations": cat.get("allLocations") or [cat.get("location") or ""],
                     "countries": [j["country"]] if j.get("country") else [], "html": body, "posted": stamp(j.get("createdAt")), "mode": {"on-site": "onsite"}.get(j.get("workplaceType") or "", j.get("workplaceType") or "").replace("unspecified", ""),
                     "type_hint": cat.get("commitment") or "", "pay": {"min": pay["min"], "max": pay.get("max"), "currency": pay.get("currency", "USD"), "period": period} if pay.get("min") and period else None})
    return rows


async def ashby(http: Http, token: str) -> list[dict]:
    data = await http.json(f"https://api.ashbyhq.com/posting-api/job-board/{token}", includeCompensation="true")
    rows = []
    for j in data.get("jobs", []):
        if j.get("isListed") is False:
            continue
        pay = None
        for part in (j.get("compensation") or {}).get("summaryComponents") or []:
            period = {"1 YEAR": "year", "1 HOUR": "hour", "1 MONTH": "month", "1 WEEK": "week"}.get(part.get("interval") or "")
            if part.get("compensationType") == "Salary" and part.get("minValue") and period:
                pay = {"min": part["minValue"], "max": part.get("maxValue"), "currency": part.get("currencyCode") or "USD", "period": period}
        country = ((j.get("address") or {}).get("postalAddress") or {}).get("addressCountry") or ""
        secondary = [x.get("location") or "" for x in j.get("secondaryLocations") or []]
        code = country_code(country) if country else None
        rows.append({"source": "ashby", "board": token, "title": j["title"], "company": pretty(token), "url": j["jobUrl"], "locations": [j.get("location") or "", *secondary],
                     "countries": [code] if code and not secondary else [], "html": j.get("descriptionHtml") or "", "posted": stamp(j.get("publishedAt")), "pay": pay,
                     "mode": {"Remote": "remote", "Hybrid": "hybrid", "OnSite": "onsite"}.get(j.get("workplaceType") or "", "remote" if j.get("isRemote") else ""),
                     "type_hint": {"Intern": "internship", "PartTime": "part-time", "Contract": "contract", "Temporary": "contract"}.get(j.get("employmentType") or "", "")})
    return rows


async def smartrecruiters(http: Http, token: str) -> list[dict]:
    """Descriptions need one call each, so only internships and India roles are fetched."""
    base = f"https://api.smartrecruiters.com/v1/companies/{token}/postings"
    found = {}
    for params in ({"country": "in", "limit": 100}, {"q": "intern", "limit": 100}):
        for j in (await http.json(base, **params)).get("content", []):
            if params.get("country") or re.search(r"\bintern(ship)?s?\b|trainee|graduate|co-op", j["name"], re.I):
                found[j["id"]] = j

    async def full(j: dict) -> dict:
        place = j.get("location") or {}
        parts = ((await http.json(f"{base}/{j['id']}")).get("jobAd") or {}).get("sections") or {}
        body = "".join(f"<h3>{p.get('title') or ''}</h3>{p.get('text') or ''}" for k, p in parts.items() if k in {"jobDescription", "qualifications", "additionalInformation"} and p)
        code = (place.get("country") or "").upper()
        return {"source": "smartrecruiters", "board": token, "title": j["name"], "company": (j.get("company") or {}).get("name") or pretty(token), "url": f"https://jobs.smartrecruiters.com/{token}/{j['id']}",
                "locations": [", ".join(x for x in (place.get("city"), place.get("region")) if x)], "countries": [code] if code else [], "html": body, "posted": stamp(j.get("releasedDate")),
                "mode": "remote" if place.get("remote") else "hybrid" if place.get("hybrid") else "", "type_hint": (j.get("typeOfEmployment") or {}).get("label") or "", "level_hint": (j.get("experienceLevel") or {}).get("label") or ""}

    rows = await asyncio.gather(*(full(j) for j in list(found.values())[:120]), return_exceptions=True)
    return [r for r in rows if isinstance(r, dict)]


async def keka(http: Http, token: str) -> list[dict]:
    """Hiring system used by many Indian companies. Its robots.txt allows /careers/."""
    base = f"https://{token}.keka.com/careers"
    response = await http.get(f"{base}/api/jobs/default/active")
    if "json" not in response.headers.get("content-type", ""):
        raise httpx.HTTPError("not a Keka careers page")  # unknown tenants answer 200 with an HTML notice
    jobs = response.json()
    if not jobs:
        return []
    name = (await http.json(f"{base}/api/organization/default/careerportalinfo")).get("name") or pretty(token)
    rows = []
    for j in jobs:
        places = j.get("jobLocations") or []
        pay = j.get("salaryRange") or {}
        period = {1: "hour", 3: "month", 4: "year"}.get(pay.get("salaryPeriod"))
        years = re.match(r"\s*(\d{1,2})(?:\s*-\s*(\d{1,2}))?", j.get("experience") or "")
        rows.append({"source": "keka", "board": token, "title": j["title"], "company": name, "url": f"{base}/jobdetails/{j['id']}", "locations": list(dict.fromkeys(", ".join(x for x in (p.get("city"), p.get("countryName")) if x) for p in places)),
                     "countries": list(dict.fromkeys(p["countryCode"] for p in places if p.get("countryCode"))), "html": j.get("description") or "", "posted": stamp(j.get("publishedOn")),
                     "years": (int(years.group(1)), int(years.group(2)) if years.group(2) else None) if years else None,
                     "pay": {"min": pay["minimum"], "max": pay.get("maximum"), "currency": pay.get("currency") or "INR", "period": period} if period and pay.get("minimum") else None})
    return rows


async def workable(http: Http, token: str) -> list[dict]:
    data = await http.json(f"https://apply.workable.com/api/v1/widget/accounts/{token}", details="true")
    return [{"source": "workable", "board": token, "title": j["title"], "company": data.get("name") or pretty(token), "url": j["url"], "locations": [", ".join(x for x in (j.get("city"), j.get("country")) if x)], "html": j.get("description") or "",
             "posted": stamp(j.get("published_on")), "mode": "remote" if j.get("telecommuting") else "", "type_hint": j.get("employment_type") or "", "level_hint": j.get("experience") or ""} for j in data.get("jobs", [])]


# --- aggregators ----------------------------------------------------------------------

def himalayas_row(j: dict) -> dict:
    where = j.get("locationRestrictions") or []
    codes = [c for c in (country_code(w) for w in where) if c]
    pay = {"min": j["minSalary"], "max": j.get("maxSalary"), "currency": j.get("currency") or "USD", "period": {"annual": "year", "hourly": "hour", "monthly": "month", "weekly": "week"}.get(j.get("salaryPeriod") or "annual", "year")} if j.get("minSalary") else None
    return {"source": "himalayas", "title": j["title"], "company": j["companyName"], "url": j.get("guid") or j["applicationLink"], "locations": ["Remote" + (f" ({', '.join(where[:4])})" if where else " (Worldwide)")],
            "countries": codes, "worldwide": not where, "html": j.get("description") or j.get("excerpt") or "", "posted": stamp(j.get("pubDate")), "deadline": stamp(j.get("expiryDate")), "mode": "remote",
            "type_hint": j.get("employmentType") or "", "level_hint": " ".join(j.get("seniority") or []), "pay": pay}


async def himalayas_search(http: Http, pages: int = 1, **params) -> list[dict]:
    """Pages in order and stops at the first refusal: a throttled feed keeps what it already has."""
    rows: list[dict] = []
    for page in range(1, pages + 1):
        try:
            batch = (await http.json("https://himalayas.app/jobs/api/search", **params, page=page)).get("jobs", [])
        except httpx.HTTPError:
            if not rows:
                raise
            break
        rows += [himalayas_row(j) for j in batch]
        if len(batch) < 20:
            break
    return rows


async def himalayas(http: Http) -> list[dict]:
    parts = await asyncio.gather(himalayas_search(http, 10, country="India", employment_type="Intern"), himalayas_search(http, 25, employment_type="Intern"),
                                 himalayas_search(http, 22, country="India", sort="recent"), himalayas_search(http, 8, seniority="Entry-level", sort="recent"), return_exceptions=True)
    rows = [row for p in parts if isinstance(p, list) for row in p]
    if not rows:
        raise RuntimeError("no data")
    return rows


async def remotive(http: Http) -> list[dict]:
    return [{"source": "remotive", "title": j["title"], "company": j["company_name"], "url": j["url"], "locations": [f"Remote ({j.get('candidate_required_location') or 'Worldwide'})"], "html": j.get("description") or "",
             "posted": stamp(j.get("publication_date")), "mode": "remote", "type_hint": j.get("job_type") or ""} for j in (await http.json("https://remotive.com/api/remote-jobs")).get("jobs", [])]


async def remoteok(http: Http) -> list[dict]:
    rows = []
    for j in await http.json("https://remoteok.com/api"):
        if j.get("position"):
            pay = {"min": j["salary_min"], "max": j.get("salary_max"), "currency": "USD", "period": "year"} if (j.get("salary_min") or 0) > 5000 else None
            rows.append({"source": "remoteok", "title": j["position"], "company": j.get("company"), "url": j["url"], "locations": [f"Remote ({j.get('location') or 'Worldwide'})"], "html": j.get("description") or "", "posted": stamp(j.get("epoch")), "mode": "remote", "pay": pay})
    return rows


async def jobicy(http: Http) -> list[dict]:
    rows = []
    for j in (await http.json("https://jobicy.com/api/v2/remote-jobs", count=50)).get("jobs", []):
        geo = j.get("jobGeo") or "Worldwide"
        rows.append({"source": "jobicy", "title": html.unescape(j["jobTitle"]), "company": html.unescape(j["companyName"]), "url": j["url"], "locations": [f"Remote ({'Worldwide' if geo == 'Anywhere' else geo})"], "html": j.get("jobDescription") or "",
                     "posted": stamp(j.get("pubDate")), "mode": "remote", "type_hint": " ".join(j.get("jobType") or []), "level_hint": str(j.get("jobLevel") or "")})
    return rows


async def arbeitnow(http: Http) -> list[dict]:
    rows = []
    for page in range(1, 6):
        for j in (await http.json("https://www.arbeitnow.com/api/job-board-api", page=page)).get("data", []):
            rows.append({"source": "arbeitnow", "title": j["title"], "company": j["company_name"], "url": j["url"], "locations": [j.get("location") or "Germany"], "html": j.get("description") or "", "posted": stamp(j.get("created_at")),
                         "mode": "remote" if j.get("remote") else "", "type_hint": " ".join(j.get("job_types") or [])})
    return rows


async def weworkremotely(http: Http) -> list[dict]:
    from bs4 import BeautifulSoup

    soup = BeautifulSoup((await http.get("https://weworkremotely.com/remote-jobs.rss")).content, "xml")
    rows = []
    for item in soup.find_all("item"):
        company, _, title = item.title.text.partition(":")
        region = item.region.text if item.region else "Worldwide"
        posted = datetime.strptime(item.pubDate.text, "%a, %d %b %Y %H:%M:%S %z").timestamp() if item.pubDate else None
        rows.append({"source": "weworkremotely", "title": title.strip(), "company": company.strip(), "url": item.link.text.strip(), "locations": [f"Remote ({region})"], "html": item.description.text if item.description else "", "posted": int(posted) if posted else None, "mode": "remote"})
    return [r for r in rows if r["title"]]


async def hackernews(http: Http) -> list[dict]:
    """Latest 'Ask HN: Who is hiring?' thread: startups that post nowhere else."""
    threads = (await http.json("https://hn.algolia.com/api/v1/search_by_date", query="who is hiring", tags="story,author_whoishiring", hitsPerPage=6))["hits"]
    thread = next(h for h in threads if "who is hiring" in h["title"].lower())
    rows = []
    for c in (await http.json(f"https://hn.algolia.com/api/v1/items/{thread['objectID']}")).get("children", []):
        body = c.get("text") or ""
        head = re.sub(r"<[^>]+>", " ", html.unescape(body.split("<p>")[0]))
        parts = [p.strip() for p in head.split("|") if p.strip()]
        if len(parts) < 3:
            continue
        role = next((p for p in parts[1:] if 3 < len(p) < 90 and classify_title(p) and not re.search(r"https?:|\bfull[ -]?time\b", p, re.I)), None)
        if role:
            where = next((p for p in parts[1:] if p != role and re.search(r"remote|onsite|on-site|hybrid|,|\b(NYC|SF|London|Berlin|India|US|EU)\b", p, re.I)), "")
            rows.append({"source": "hackernews", "title": role, "company": re.sub(r"\(.*?\)", "", parts[0]).strip(), "url": f"https://news.ycombinator.com/item?id={c['id']}", "locations": [where], "html": body, "posted": c.get("created_at_i"), "type_hint": head if re.search(r"\bintern", head, re.I) else ""})
    return rows


async def simplify(http: Http) -> list[dict]:
    """Community trackers of internships and new-grad roles. Link-only: no descriptions."""
    now, rows, seen = time.time(), [], set()
    feeds = {"internship": "Summer2027-Internships", "entry": "New-Grad-Positions"}
    for kind, repo in feeds.items():
        for x in await http.json(f"https://raw.githubusercontent.com/SimplifyJobs/{repo}/dev/.github/scripts/listings.json"):
            fresh = now - x.get("date_posted", 0) < 120 * 86400
            if not (x.get("active") and x.get("is_visible", True) and fresh) or x["url"] in seen:
                continue
            seen.add(x["url"])
            terms = [t for t in x.get("terms") or [] if t != "N/A"]
            policy = x.get("sponsorship") or ""
            rows.append({"source": "simplify", "title": x["title"], "company": x["company_name"], "url": x["url"], "locations": x.get("locations") or [], "posted": x["date_posted"], "degrees": x.get("degrees") or [], "season": terms[0] if terms else None,
                         "type_hint": "internship" if kind == "internship" else "", "level_hint": "" if kind == "internship" else "entry", "visa": "yes" if policy == "Offers Sponsorship" else "no" if re.search("Not Offer|Citizenship", policy) else None})
    return rows


BOARD_ADAPTERS = {"greenhouse": greenhouse, "lever": lever, "ashby": ashby, "smartrecruiters": smartrecruiters, "keka": keka, "workable": workable}
FEEDS = {"simplify": simplify, "himalayas": himalayas, "remotive": remotive, "remoteok": remoteok, "jobicy": jobicy, "arbeitnow": arbeitnow, "weworkremotely": weworkremotely, "hackernews": hackernews}
LABELS = {"greenhouse": "Greenhouse", "lever": "Lever", "ashby": "Ashby", "smartrecruiters": "SmartRecruiters", "keka": "Keka", "workable": "Workable", "simplify": "Simplify tracker", "himalayas": "Himalayas", "remotive": "Remotive", "remoteok": "Remote OK", "jobicy": "Jobicy", "arbeitnow": "Arbeitnow", "weworkremotely": "We Work Remotely", "hackernews": "Hacker News"}

_TOKENS = {
    "greenhouse": re.compile(r"greenhouse\.io/(?:embed/job_app\?for=)?([\w-]+)/jobs"), "lever": re.compile(r"jobs\.lever\.co/([\w.-]+)/"),
    "ashby": re.compile(r"jobs\.ashbyhq\.com/([\w.%-]+)/"), "smartrecruiters": re.compile(r"jobs\.smartrecruiters\.com/([\w-]+)/"),
    "keka": re.compile(r"//([\w-]+)\.keka\.com/careers"), "workable": re.compile(r"apply\.workable\.com/([\w-]+)/j/"),
}


def discover_boards(rows: list[dict]) -> dict[str, list[str]]:
    """New company boards hiding inside tracker links: the crawl widens itself."""
    known = {kind: {t.lower() for t in tokens} for kind, tokens in BOARDS.items()}
    found: dict[str, dict[str, str]] = {kind: {} for kind in _TOKENS}
    for row in rows:
        for kind, pattern in _TOKENS.items():
            m = pattern.search(row["url"])
            if m and m.group(1).lower() not in known[kind]:
                found[kind][m.group(1).lower()] = m.group(1)
    return {kind: list(tokens.values()) for kind, tokens in found.items()}
