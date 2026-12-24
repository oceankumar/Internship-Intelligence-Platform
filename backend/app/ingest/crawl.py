"""Crawl every source, enrich, dedupe and select. Output: list of index records."""

from __future__ import annotations

import asyncio
import hashlib
import logging
import re
import time
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor

import httpx

from app.engine.posting import dedupe_key, enrich
from .sources import BOARD_ADAPTERS, BOARDS, FEEDS, USER_AGENT, Http, discover_boards

log = logging.getLogger("crawl")
MAX_AGE = {"intern": 200, "entry": 150, "mid": 100, "senior": 50, "lead": 35, "exec": 0}
PER_COMPANY = {"intern": 120, "entry": 60, "mid": 45, "senior": 20, "lead": 8}
MAX_JOBS = 40_000
# Seconds per board, including its wait in the per-host queue. Too small, and slow hosts lose boards.
BUDGET = 300


def enrich_batch(rows: list[dict]) -> list[dict]:
    out = []
    for row in rows:
        try:
            job = enrich(row)
        except Exception as exc:  # one malformed posting must not sink its board
            log.warning("skip posting source=%s error=%s", row.get("source"), type(exc).__name__)
            continue
        if job and keep(job):
            job["id"] = hashlib.sha1(job["url"].encode()).hexdigest()[:12]
            job["text"] = job["text"][:9000]
            out.append(job)
    return out


def keep(job: dict) -> bool:
    age = (time.time() - job["posted"]) / 86400 if job["posted"] else 45
    limit = MAX_AGE[job["level"]] * (1.6 if "IN" in job["countries"] else 1)
    if age > limit or (job["deadline"] and job["deadline"] < time.time() - 86400):
        return False
    return bool(job["roles"]) or job["level"] == "intern"


async def crawl(limit_boards: int | None = None) -> tuple[list[dict], dict]:
    started, stats, jobs = time.time(), defaultdict(lambda: Counter()), []
    loop = asyncio.get_running_loop()
    timeout = httpx.Timeout(30, connect=10)
    with ProcessPoolExecutor() as pool:
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=True, headers={"User-Agent": USER_AGENT}, limits=httpx.Limits(max_connections=80)) as client:
            http = Http(client)

            async def run(name: str, task) -> list[dict]:
                try:
                    rows = await asyncio.wait_for(task, BUDGET)
                except Exception as exc:
                    stats[name]["failed"] += 1
                    log.warning("source failed name=%s error=%s", name, type(exc).__name__)
                    return []
                stats[name]["ok"] += 1
                stats[name]["seen"] += len(rows)
                kept = [j for part in await asyncio.gather(*(loop.run_in_executor(pool, enrich_batch, rows[i : i + 200]) for i in range(0, len(rows), 200))) for j in part]
                stats[name]["kept"] += len(kept)
                jobs.extend(kept)
                return rows if name == "simplify" else []

            feeds = {name: asyncio.create_task(run(name, fn(http))) for name, fn in FEEDS.items()}
            first = [run(kind, BOARD_ADAPTERS[kind](http, token)) for kind, tokens in BOARDS.items() for token in tokens[:limit_boards]]
            await asyncio.gather(*first)
            extra = discover_boards(await feeds["simplify"])
            stats["discovery"]["boards"] = sum(map(len, extra.values()))
            await asyncio.gather(*(run(kind, BOARD_ADAPTERS[kind](http, token)) for kind, tokens in extra.items() for token in tokens[: limit_boards or 400]))
            await asyncio.gather(*feeds.values())
    selected = select(merge(jobs))
    report = {name: dict(c) for name, c in stats.items()}
    listed = Counter(j["source"] for j in selected)
    for name in report:
        report[name]["listed"] = listed.get(name, 0)
    return selected, {"sources": report, "seconds": round(time.time() - started), "raw": sum(c["seen"] for c in stats.values())}


_RANK = {"greenhouse": 5, "lever": 5, "ashby": 5, "smartrecruiters": 5, "keka": 5, "workable": 5, "himalayas": 3, "hackernews": 3, "remotive": 2, "arbeitnow": 2, "weworkremotely": 2, "jobicy": 2, "remoteok": 1, "simplify": 0}


def bare_url(url: str) -> str:
    """Same posting, same key. Query strings stay when they identify the job (?gh_jid=, ?id=)."""
    base, _, query = url.partition("#")[0].partition("?")
    ids = sorted(p for p in query.split("&") if re.match(r"(gh_jid|id|jid|job_?id|req|token|pid)=", p, re.I))
    base = base.rstrip("/").removesuffix("/apply").removesuffix("/application").replace("job-boards.", "boards.")
    return base + ("?" + "&".join(ids) if ids else "")


def merge(jobs: list[dict]) -> list[dict]:
    """One record per company + role. Different cities of the same opening are folded together."""
    groups: dict[tuple, dict] = {}
    urls = {}
    for job in sorted(jobs, key=lambda j: (-_RANK[j["source"]], -(j["posted"] or 0))):
        bare = bare_url(job["url"])
        key = (*dedupe_key(job), job["type"])
        base = groups.get(key) or urls.get(bare)
        if base is None:
            job["also"], job["openings"] = [], 1
            groups[key] = urls[bare] = job
            continue
        if base is not job:
            base["openings"] += job["source"] == base["source"]
            for field, cap in (("places", 12), ("countries", 45), ("cities", 14), ("degrees", 3)):
                base[field] = list(dict.fromkeys([*base[field], *job[field]]))[:cap]
            base["worldwide"] |= job["worldwide"]
            for field in ("pay", "pay_label", "season", "deadline", "visa"):
                base[field] = base[field] or job[field]
            if job["source"] != base["source"] and job["source"] not in base["also"]:
                base["also"].append(job["source"])
            urls[bare] = base
    return list(groups.values())


def select(jobs: list[dict]) -> list[dict]:
    order = {"intern": 0, "entry": 1, "mid": 2, "senior": 3, "lead": 4}
    jobs.sort(key=lambda j: (order[j["level"]], "IN" not in j["countries"], j["thin"], -(j["posted"] or 0)))
    taken: Counter = Counter()
    out = []
    for job in jobs:
        key = (job["company"].lower(), job["level"])
        if taken[key] < PER_COMPANY[job["level"]] * (2 if "IN" in job["countries"] else 1):
            taken[key] += 1
            out.append(job)
    return out[:MAX_JOBS]
