"""InternAI API. Stateless: resumes are parsed in memory, returned, and forgotten."""

from __future__ import annotations

import asyncio
import base64
import binascii
import logging
import re
import secrets
import time
from collections import defaultdict, deque
from functools import lru_cache
from pathlib import Path
from typing import Annotated, Literal

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field

from . import jobcheck, live
from .config import get_settings
from .engine.gaps import GOOD, skill_gaps
from .engine.geo import COUNTRIES
from .engine.index import TYPES
from .engine.kit import build_kit
from .engine.matcher import Person, diversify, make_person, public_job
from .engine.posting import dedupe_key, enrich
from .engine.resume import MAX_CHARS, ResumeError, extract_text, parse_resume
from .engine.review import review
from .engine.roles import ROLES, TITLE_SUGGESTIONS, classify_title
from .engine.tailor import apply, draft, edit_docx, make_docx, suggest, tidy
from .engine.taxonomy import LOW_SIGNAL, SKILLS, find_skills, transfer
from .ingest.sources import BOARDS, FEEDS, LABELS
from .insights import insights
from .store import Store

settings = get_settings()
log = logging.getLogger("api")
app = FastAPI(title="InternAI API", version="4.0.0", docs_url="/api/docs" if settings.app_env == "local" else None, redoc_url=None, openapi_url="/api/openapi.json" if settings.app_env == "local" else None)
app.add_middleware(GZipMiddleware, minimum_size=1200)
store = Store(settings)

FLOOR = 40
LIMITS = {"/api/tailor": (40, 60), "/api/docx": (20, 60), "/api/verify": (20, 60), "/api/build": (40, 60), "/api/resume": (20, 60), "/api/live": (20, 60), "/api/check": (20, 60), "/api/match": (60, 60)}
_hits: dict[tuple[str, str], deque] = defaultdict(deque)


def fail(status: int, message: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={"error": message})


@app.middleware("http")
async def guard(request: Request, call_next):
    path = request.url.path
    if path != "/health":
        token = request.headers.get("authorization", "").removeprefix("Bearer ")
        local = settings.app_env == "local" and request.client and request.client.host in {"127.0.0.1", "::1", "testclient"}
        if not (local or (settings.api_token and secrets.compare_digest(token, settings.api_token))):
            return fail(401, "This API is only reachable through the site.")
    if settings.rate_limits and path in LIMITS:
        most, window = LIMITS[path]
        caller, now = request.headers.get("x-client", "local"), time.monotonic()
        hits = _hits[(path, caller)]
        while hits and now - hits[0] > window:
            hits.popleft()
        if len(hits) >= most:
            return fail(429, "Too many requests. Wait a minute and try again.")
        hits.append(now)
        if len(_hits) > 5000:
            _hits.clear()
    started = time.perf_counter()
    try:
        response = await call_next(request)
    except Exception as exc:
        # The type only: exception text can carry resume content.
        log.error("unhandled path=%s error=%s", path, type(exc).__name__)
        return fail(500, "Something went wrong on our side. Try again in a moment.")
    response.headers["Server-Timing"] = f"api;dur={(time.perf_counter() - started) * 1000:.0f}"
    return response


@app.exception_handler(HTTPException)
async def http_error(_: Request, exc: HTTPException):
    return fail(exc.status_code, str(exc.detail))


@app.exception_handler(RequestValidationError)
async def invalid(_: Request, exc: RequestValidationError):
    where = ".".join(str(p) for p in exc.errors()[0].get("loc", ())[1:]) if exc.errors() else ""
    return fail(422, f"Some of that input wasn't valid{f' ({where})' if where else ''}.")


# --- payloads -------------------------------------------------------------------------

Short = Annotated[str, Field(max_length=300)]
JobType = Literal["internship", "full-time", "part-time", "contract"]


class SkillIn(BaseModel):
    name: Annotated[str, Field(max_length=80)]
    strength: int = Field(1, ge=1, le=3)


class ChunkIn(BaseModel):
    label: Short
    kind: Annotated[str, Field(max_length=20)]
    text: Annotated[str, Field(max_length=1200)]


class SuggestedIn(BaseModel):
    id: Annotated[str, Field(max_length=30)]
    score: float = Field(ge=0, le=1)


class ContactIn(BaseModel):
    country: Annotated[str, Field(max_length=2)] | None = None


class ProfileIn(BaseModel):
    """The slice of the profile the matcher needs. No name, email or phone is ever asked for."""

    skills: list[SkillIn] = Field(default_factory=list, max_length=150)
    chunks: list[ChunkIn] = Field(default_factory=list, max_length=16)
    suggested: list[SuggestedIn] = Field(default_factory=list, max_length=10)
    seniority: Literal["student", "entry", "mid", "senior"] = "student"
    professional_months: int = Field(0, ge=0, le=720)
    grad_year: int | None = Field(None, ge=1950, le=2100)
    contact: ContactIn = ContactIn()


class Prefs(BaseModel):
    titles: list[Annotated[str, Field(max_length=80)]] = Field(default_factory=list, max_length=6)
    types: list[JobType] = Field(default_factory=list, max_length=4)
    countries: list[Annotated[str, Field(max_length=2)]] = Field(default_factory=list, max_length=12)
    cities: list[Annotated[str, Field(max_length=60)]] = Field(default_factory=list, max_length=12)
    modes: list[Literal["remote", "hybrid", "onsite"]] = Field(default_factory=list, max_length=3)
    needs_visa: bool = False
    seniority: Literal["student", "entry", "mid", "senior"] | None = None
    extra_skills: list[Annotated[str, Field(max_length=60)]] = Field(default_factory=list, max_length=60)
    removed_skills: list[Annotated[str, Field(max_length=60)]] = Field(default_factory=list, max_length=150)


class MatchIn(BaseModel):
    profile: ProfileIn
    prefs: Prefs = Prefs()
    liked: list[Annotated[str, Field(max_length=16)]] = Field(default_factory=list, max_length=200)
    hidden: list[Annotated[str, Field(max_length=16)]] = Field(default_factory=list, max_length=500)
    limit: int = Field(300, ge=1, le=400)


class CheckIn(BaseModel):
    profile: ProfileIn
    prefs: Prefs = Prefs()
    link: Annotated[str, Field(max_length=600)] = ""
    title: Annotated[str, Field(max_length=160)] = ""
    company: Annotated[str, Field(max_length=80)] = ""
    text: Annotated[str, Field(max_length=30_000)] = ""


class ItemIn(BaseModel):
    title: Annotated[str, Field(max_length=300)] = ""
    org: Short | None = None
    bullets: list[Annotated[str, Field(max_length=900)]] = Field(default_factory=list, max_length=14)
    name: Short = ""


class EducationIn(BaseModel):
    degree: Short | None = None
    school: Short | None = None


class KitProfile(ProfileIn):
    experience: list[ItemIn] = Field(default_factory=list, max_length=16)
    projects: list[ItemIn] = Field(default_factory=list, max_length=12)
    education: list[EducationIn] = Field(default_factory=list, max_length=6)


class KitIn(BaseModel):
    profile: KitProfile
    prefs: Prefs = Prefs()
    job: dict = Field(default_factory=dict)
    text: Annotated[str, Field(max_length=30_000)] = ""


async def person_of(body: MatchIn | CheckIn | KitIn) -> tuple[Person, dict]:
    matcher = await store.ready()
    profile = body.profile.model_dump()
    return make_person(profile, body.prefs.model_dump(), matcher.embedder), profile


# --- routes ---------------------------------------------------------------------------

@app.get("/health")
async def health():
    return {"status": "ok"}


@app.get("/api/status")
async def status():
    index = (await store.ready()).index
    info = index.info
    sources = [{"id": k, "name": LABELS.get(k, k), "listed": v.get("listed", 0), "seen": v.get("seen", 0), "boards": v.get("ok", 0) if k in BOARDS else None, "failed": v.get("failed", 0)} for k, v in info.get("sources", {}).items() if k in LABELS]
    return {"jobs": len(index), "internships": info.get("internships"), "companies": info.get("companies"), "countries": info.get("countries"), "built_at": info["built_at"], "raw": info.get("raw"), "crawl_seconds": info.get("seconds"),
            "origin": store.origin, "sources": sorted(sources, key=lambda s: -s["listed"]), "skills": len(SKILLS), "roles": len(ROLES), "boards": sum(map(len, BOARDS.values())), "feeds": len(FEEDS)}


@app.get("/api/options")
async def options():
    index = (await store.ready()).index
    top = sorted(((int(m.sum()), c) for c, m in index.country.items()), reverse=True)
    return {"titles": TITLE_SUGGESTIONS, "skills": sorted(SKILLS), "countries": [{"code": c, "name": COUNTRIES[c], "jobs": n} for n, c in top], "roles": [{"id": r.id, "name": r.label} for r in ROLES.values()], "types": TYPES}


@lru_cache(maxsize=8)
def sample_profile(name: str) -> dict:
    text = (Path(__file__).parent / "samples" / f"{name}.txt").read_text()
    profile = parse_resume(text)
    return profile | {"review": review(profile), "sample": True}


@app.get("/api/samples/{name}")
async def sample(name: Literal["fullstack", "data", "growth"]):
    return sample_profile(name)


@app.post("/api/resume")
async def resume(request: Request, filename: Annotated[str, Query(max_length=200)] = ""):
    data = bytearray()
    async for part in request.stream():
        data += part
        if len(data) > settings.max_upload_bytes:
            raise HTTPException(413, "That file is over 4 MB. Export a smaller PDF and try again.")
    if not data:
        raise HTTPException(422, "That file is empty.")
    try:
        text, links, pages = await asyncio.wait_for(asyncio.to_thread(extract_text, bytes(data), filename), 20)
    except ResumeError as exc:
        raise HTTPException(422, str(exc)) from None
    except TimeoutError:
        raise HTTPException(422, "That file took too long to read. Paste the text instead.") from None
    if len(text.split()) < 25:
        raise HTTPException(422, "There isn't enough text here to work with. Upload a full resume, or paste its text.")
    profile = await asyncio.to_thread(parse_resume, text[:MAX_CHARS], links, pages)
    if not profile["skills"] and not profile["experience"] and not profile["education"]:
        raise HTTPException(422, "This doesn't look like a resume: no skills, experience or education were found.")
    return profile | {"review": review(profile), "sample": False}


def widen(matcher, body: MatchIn, current: int) -> list[dict]:
    """Concrete ways to loosen the search, each with what it would add."""
    prefs, ideas = body.prefs, []
    if prefs.types == ["internship"]:
        ideas.append(("Add entry-level jobs", {"types": ["internship", "full-time"]}))
    elif prefs.types and "internship" not in prefs.types:
        ideas.append(("Add internships", {"types": [*prefs.types, "internship"]}))
    if prefs.modes:
        ideas.append(("Any work setup", {"modes": []}))
    if prefs.countries:
        ideas.append(("Search all countries", {"countries": [], "cities": []}))
    wanted = {r for t in prefs.titles for r, _ in classify_title(t)[:1]}
    near = sorted(((s, n) for r in wanted for n, s in ROLES[r].neighbours.items() if n not in wanted), reverse=True)
    if near and len(prefs.titles) < 6:
        label = ROLES[near[0][1]].label
        ideas.append((f"Also search {label}", {"titles": [*prefs.titles, label]}))
    out = []
    for label, patch in ideas:
        changed = prefs.model_copy(update=patch)
        person = make_person(body.profile.model_dump(), changed.model_dump(), matcher.embedder)
        gain = matcher.count(person, GOOD, body.liked, body.hidden) - current
        if gain > 0:
            out.append({"label": label, "patch": patch, "gain": gain})
    return sorted(out, key=lambda x: -x["gain"])


@app.post("/api/match")
async def match(body: MatchIn):
    matcher = await store.ready()
    person, _ = await person_of(body)

    def work() -> dict:
        ranked, stats = matcher.rank(person, body.liked, body.hidden)
        # Past this point a role isn't worth anyone's time; keep a few so an odd search is never blank.
        ordered = diversify(ranked, matcher.index.jobs)
        shown = [r for r in ordered if r[2]["score"] >= FLOOR][: body.limit] or ordered[:8]
        results = [matcher.present(i, detail, person) for _, i, detail in shown]
        good = sum(r[2]["score"] >= GOOD for r in ranked)
        gaps, scope = skill_gaps(matcher.index, person, ranked), "search"
        if gaps["pool"] < 60 and person.countries:
            # Too few local postings to read demand from, so look at the same roles everywhere.
            broad = make_person(body.profile.model_dump(), body.prefs.model_copy(update={"countries": [], "cities": [], "modes": []}).model_dump(), matcher.embedder)
            broad.home = None
            gaps, scope = skill_gaps(matcher.index, broad, matcher.rank(broad)[0]), "worldwide"
        return {"jobs": results, "stats": stats | {"good": good, "strong": sum(r[2]["verdict"] == "strong" for r in ranked), "built_at": matcher.index.info["built_at"]}, "gaps": gaps | {"scope": scope},
                "widen": widen(matcher, body, good) if good < 60 else [], "targets": [{"id": r, "name": ROLES[r].label} for r in sorted(person.targets, key=lambda r: -person.targets[r])[:4]]}

    return await asyncio.to_thread(work)


@app.post("/api/live")
async def live_search(body: MatchIn):
    if not settings.live_search:
        return {"jobs": [], "found": 0}
    matcher = await store.ready()
    person, _ = await person_of(body)
    titles = body.prefs.titles or [ROLES[r].label for r in list(person.targets)[:2]]
    if not titles:
        return {"jobs": [], "found": 0}
    try:
        found = await live.search(titles, list(body.prefs.types), list(person.countries))
    except RuntimeError:
        raise HTTPException(503, "Live search isn't responding. The matches below are from the latest crawl.") from None
    known = {dedupe_key(j) for j in matcher.index.jobs}
    hidden = set(body.hidden)
    fresh = [j for j in found if dedupe_key(j) not in known and j["id"] not in hidden and (not person.types or j["type"] in person.types) and (not person.modes or j["mode"] in person.modes)
             and (not person.countries or j["worldwide"] or not j["countries"] or set(person.countries) & set(j["countries"]))]
    scored = await asyncio.to_thread(matcher.score_external, fresh, person)
    texts = {j["id"]: j["text"] for j in fresh}
    return {"jobs": [j | {"live": True, "text": texts[j["id"]]} for j in scored if j["score"] >= 40][:40], "found": len(found)}


def annotate(text: str, skills: set[str], asked: list[str]) -> list[dict]:
    """Highlights for the description: skills this person has, nearly has, or lacks."""
    marks = []
    for m in find_skills(text):
        if m.skill not in skills and (m.skill in LOW_SIGNAL or m.skill not in asked):
            continue
        kind = "have" if m.skill in skills else "near" if any(transfer(s, m.skill) for s in skills) else "missing"
        marks.append({"start": m.start, "end": m.end, "skill": m.skill, "kind": kind})
    return marks


class DetailIn(BaseModel):
    skills: list[Annotated[str, Field(max_length=80)]] = Field(default_factory=list, max_length=200)
    text: Annotated[str, Field(max_length=30_000)] = ""


@app.post("/api/jobs/{job_id}")
async def job_detail(job_id: Annotated[str, Field(max_length=16)], body: DetailIn):
    matcher = await store.ready()
    listed = job_id in matcher.index.by_id
    if not listed and not body.text:
        raise HTTPException(404, "This role is no longer in the index. It may have closed.")
    try:
        text = await store.text(job_id) if listed else body.text
    except Exception as exc:
        log.warning("description unavailable error=%s", type(exc).__name__)
        raise HTTPException(503, "The description didn't load. Open the original posting instead.") from None
    job = matcher.index.jobs[matcher.index.by_id[job_id]] if listed else None
    asked = [*job["need"], *job["nice"]] if job else [m.skill for m in find_skills(text)]
    return {"job": public_job(job) if job else None, "text": text, "marks": annotate(text, set(body.skills), asked), "similar": matcher.similar(job_id)}


@app.post("/api/check")
async def check(body: CheckIn):
    matcher = await store.ready()
    if body.link:
        try:
            job = await live.from_link(body.link)
        except Exception:
            raise HTTPException(502, "That job board didn't answer. Paste the description instead.") from None
        if not job:
            raise HTTPException(422, "Links work for Greenhouse, Lever, Ashby and Keka postings that are still open. For anything else, paste the description.")
    else:
        if len(body.text.split()) < 30:
            raise HTTPException(422, "Paste the full job description, at least a few sentences.")
        title = body.title.strip() or next((line.strip() for line in body.text.splitlines() if classify_title(line[:120]) and len(line) < 120), "") or "Pasted role"
        job = enrich({"title": title, "company": body.company.strip() or "Pasted job", "url": "https://example.com/pasted", "source": "pasted", "locations": [m.group(1)] if (m := re.search(r"location\s*[:\-]\s*([^\n]{2,80})", body.text, re.I)) else [], "text": body.text})
        if not job:
            raise HTTPException(422, "This couldn't be read as a job description in English.")
        job |= {"id": "pasted", "also": [], "openings": 1, "url": ""}
    person, _ = await person_of(body)
    scored = (await asyncio.to_thread(matcher.score_external, [job], person))[0]
    return {"job": scored, "text": job["text"], "marks": annotate(job["text"], set(person.skills), [*job["need"], *job["nice"]]), "flag": job["flag"]}


@app.post("/api/kit")
async def kit(body: KitIn):
    matcher = await store.ready()
    person, profile = await person_of(body)
    job_id = str(body.job.get("id", ""))
    if job_id in matcher.index.by_id:
        i = matcher.index.by_id[job_id]
        job = matcher.index.jobs[i] | {"text": await store.text(job_id)}
    else:
        job = enrich({"title": str(body.job.get("title", ""))[:160] or "Role", "company": str(body.job.get("company", ""))[:80] or "the company", "url": "https://example.com/", "source": "pasted", "locations": [], "text": body.text})
        if not job:
            raise HTTPException(422, "There isn't enough detail about this job to build a kit.")
        job |= {"id": "pasted", "also": [], "openings": 1}
    profile["contact"] = {"name": None}
    detail = (await asyncio.to_thread(matcher.score_external, [job], person))[0]
    return build_kit(profile, job, detail, matcher.embedder)


class JobIn(BaseModel):
    id: Annotated[str, Field(max_length=16)] = ""
    title: Annotated[str, Field(max_length=160)] = ""
    company: Annotated[str, Field(max_length=80)] = ""
    text: Annotated[str, Field(max_length=30_000)] = ""
    link: Annotated[str, Field(max_length=600)] = ""


class TailorIn(BaseModel):
    text: Annotated[str, Field(min_length=40, max_length=MAX_CHARS)]
    job: JobIn | None = None
    prefs: Prefs = Prefs()
    own: list[Annotated[str, Field(max_length=60)]] = Field(default_factory=list, max_length=30)


async def job_of(body: JobIn) -> dict:
    """A posting from the index, a supported board link, or pasted text."""
    index = (await store.ready()).index
    if body.id in index.by_id:
        return index.jobs[index.by_id[body.id]] | {"text": await store.text(body.id)}
    if body.link:
        listed = jobcheck.lookup(index, body.link)
        if listed:
            return listed | {"text": await store.text(listed["id"])}
        try:
            found = await live.from_link(body.link)
        except Exception:
            found = None
        if not found:
            raise HTTPException(422, "That link can't be read. Paste the job description instead.")
        return found
    if len(body.text.split()) < 20:
        raise HTTPException(422, "Paste the full job description, at least a few sentences.")
    title = body.title.strip() or next((x.strip() for x in body.text.splitlines() if len(x) < 120 and classify_title(x[:120])), "") or "This role"
    job = enrich({"title": title, "company": body.company.strip() or "Pasted job", "url": "https://example.com/pasted", "source": "pasted", "locations": [], "text": body.text})
    if not job:
        raise HTTPException(422, "This couldn't be read as a job description in English.")
    return job | {"id": "pasted", "also": [], "openings": 1, "url": ""}


@app.post("/api/tailor")
async def tailor(body: TailorIn):
    """Suggested edits, and what the resume scores before and after all of them."""
    matcher = await store.ready()
    job = await job_of(body.job) if body.job else None

    def work() -> dict:
        text = tidy(body.text)
        before = parse_resume(text)
        edits = suggest(text, before, job, body.own)
        after_text = apply(text, edits)
        after = parse_resume(after_text)

        def scores(profile: dict) -> dict:
            result = {"ats": review(profile)["score"]}
            if job:
                person = make_person(profile | {"suggested": profile["suggested"]}, body.prefs.model_dump(), matcher.embedder)
                result["job"] = matcher.score_external([job], person)[0]
            return result

        first, last = scores(before), scores(after)
        strength = {s["name"] for s in before["skills"]}
        missing = [s for s in job["need"] if s not in strength and s not in LOW_SIGNAL and s not in body.own] if job else []
        return {"text": text, "edits": edits, "before": first, "after": last, "missing": missing[:8],
                "job": {"id": job["id"], "title": job["title"], "company": job["company"], "url": job["url"], "need": job["need"], "text": job["text"][:9000]} if job else None}

    return await asyncio.to_thread(work)


class EditIn(BaseModel):
    before: Annotated[str, Field(max_length=3000)]
    after: Annotated[str, Field(max_length=3000)]


class DocIn(BaseModel):
    file: Annotated[str, Field(max_length=5_400_000)] = ""
    text: Annotated[str, Field(max_length=MAX_CHARS)] = ""
    edits: list[EditIn] = Field(default_factory=list, max_length=200)


WORD = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


@app.post("/api/docx")
async def docx(body: DocIn):
    """The person's own Word file with only the words changed, or a clean one made from text."""
    try:
        if body.file:
            data, landed = await asyncio.to_thread(edit_docx, base64.b64decode(body.file, validate=True), [e.model_dump() for e in body.edits])
        elif body.text.strip():
            data, landed = await asyncio.to_thread(make_docx, body.text), len(body.edits)
        else:
            raise HTTPException(422, "There is no resume to put in the file.")
    except HTTPException:
        raise
    except (binascii.Error, Exception):
        raise HTTPException(422, "That Word file couldn't be edited. Download a clean copy instead.") from None
    return Response(data, media_type=WORD, headers={"X-Edits": str(landed)})


class BuiltItem(BaseModel):
    title: Short = ""
    org: Short = ""
    dates: Short = ""
    notes: Annotated[str, Field(max_length=3000)] = ""


class BuildIn(BaseModel):
    name: Short = ""
    target: Short = ""
    city: Short = ""
    phone: Short = ""
    email: Short = ""
    link: Short = ""
    study: Annotated[str, Field(max_length=2000)] = ""
    skills: Annotated[str, Field(max_length=2000)] = ""
    work: list[BuiltItem] = Field(default_factory=list, max_length=8)
    projects: list[BuiltItem] = Field(default_factory=list, max_length=8)


@app.post("/api/build")
async def build_resume(body: BuildIn):
    text = draft(body.model_dump())
    profile = parse_resume(text)
    return profile | {"review": review(profile), "sample": False}


class VerifyIn(BaseModel):
    text: Annotated[str, Field(min_length=8, max_length=8000)]


@app.post("/api/verify")
async def verify(body: VerifyIn):
    index = (await store.ready()).index
    links, signs = jobcheck.read_message(body.text)
    out = {"signs": signs, "link": links[0] if links else None, "status": "no-link", "job": None, "seen": index.info["built_at"]}
    for link in links:
        job = jobcheck.lookup(index, link)
        if not job:
            try:
                job = await live.from_link(link)
            except Exception:
                job = None
        if job:
            return out | {"link": link, "status": "found", "job": public_job(job)}
        out["status"] = {"board": "not-found", "listing": "listing", "short": "short", "other": "unknown"}[jobcheck.kind(link)]
    return out


@app.get("/api/insights")
async def market(role: Annotated[str, Query(max_length=30)] = "", country: Annotated[str, Query(max_length=2)] = "", type: Annotated[str, Query(max_length=20)] = ""):
    index = (await store.ready()).index
    return await asyncio.to_thread(insights, index, role if role in ROLES else "", country.upper() if country.upper() in COUNTRIES else "", type if type in TYPES else "")
