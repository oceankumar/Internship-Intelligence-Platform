"""Search the web at request time, for roles newer than the last crawl or outside it."""

from __future__ import annotations

import asyncio
import hashlib
import logging
import re
import time

import httpx

from .engine.geo import COUNTRIES
from .engine.posting import dedupe_key, enrich
from .ingest.sources import USER_AGENT, Http, ashby, greenhouse, himalayas_search, keka, lever

log = logging.getLogger("live")
_cache: dict[tuple, tuple[float, list[dict]]] = {}
TTL = 1200


def _prepare(rows: list[dict]) -> list[dict]:
    jobs = []
    for row in rows:
        job = enrich(row)
        if job and not job["flag"] and job["level"] != "exec":
            job |= {"id": hashlib.sha1(job["url"].encode()).hexdigest()[:12], "also": [], "openings": 1}
            jobs.append(job)
    return jobs


async def search(titles: list[str], types: list[str], countries: list[str]) -> list[dict]:
    """Only the wanted title, job type and country leave this server; nothing from the resume does."""
    wanted = [re.sub(r"\b(intern(ship)?|trainee)\b", "", t, flags=re.I).strip() or t for t in titles[:3]]
    places = [COUNTRIES[c] for c in countries[:2] if c in COUNTRIES] or [""]
    kinds = {"internship": "Intern", "full-time": "Full Time", "part-time": "Part Time", "contract": "Contractor"}
    chosen = [kinds[t] for t in types if t in kinds][:2] or [""]
    now = time.time()

    async with httpx.AsyncClient(timeout=httpx.Timeout(9, connect=4), follow_redirects=True, headers={"User-Agent": USER_AGENT}) as client:
        http = Http(client)

        async def one(title: str, place: str, kind: str) -> list[dict]:
            key = (title.lower(), place, kind)
            if key in _cache and now - _cache[key][0] < TTL:
                return _cache[key][1]
            params = {"q": title, "sort": "recent"} | ({"country": place} if place else {}) | ({"employment_type": kind} if kind else {})
            jobs = await asyncio.to_thread(_prepare, await himalayas_search(http, 1, **params))
            _cache[key] = (now, jobs)
            if len(_cache) > 300:
                _cache.pop(next(iter(_cache)))
            return jobs

        calls = [one(t, p, k) for t in wanted for p in places for k in chosen][:6]
        batches = await asyncio.gather(*(asyncio.wait_for(c, 10) for c in calls), return_exceptions=True)
    failed = sum(isinstance(b, BaseException) for b in batches)
    if failed:
        log.warning("live search partial failures=%d of %d", failed, len(calls))
    if failed == len(calls):
        raise RuntimeError("live search unavailable")
    unique = {}
    for batch in batches:
        if isinstance(batch, list):
            for job in batch:
                unique.setdefault(dedupe_key(job), job)
    return list(unique.values())


_LINKS = [
    (greenhouse, re.compile(r"greenhouse\.io/(?:embed/job_app\?for=)?([\w-]+)/jobs/(\d+)")), (lever, re.compile(r"jobs\.(?:eu\.)?lever\.co/([\w.-]+)/([\w-]{20,})")),
    (ashby, re.compile(r"jobs\.ashbyhq\.com/([\w.%-]+)/([\w-]{20,})")), (keka, re.compile(r"^https://([\w-]+)\.keka\.com/careers/(?:jobdetails|applyjob)/(\d+)")),
]


async def from_link(url: str) -> dict | None:
    """Read a posting from a supported job board's public API. Other hosts are never fetched."""
    for adapter, pattern in _LINKS:
        if m := pattern.search(url):
            async with httpx.AsyncClient(timeout=15, follow_redirects=True, headers={"User-Agent": USER_AGENT}) as client:
                rows = await adapter(Http(client), m.group(1))
            row = next((r for r in rows if m.group(2) in r["url"]), None)
            jobs = _prepare([row]) if row else []
            return jobs[0] if jobs else None
    return None
