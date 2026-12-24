"""python -m app.ingest.build OUT_DIR   crawl everything and write a publishable index."""

from __future__ import annotations

import asyncio
import logging
import sys
import time
from collections import Counter
from pathlib import Path

import orjson

from app.engine.embedder import get_embedder, job_text
from app.engine.index import pack
from .crawl import crawl

MIN_JOBS = 5_000


def build(jobs: list[dict], stats: dict, out: Path) -> dict:
    out.mkdir(parents=True, exist_ok=True)
    built = int(time.time())
    names = {"core": f"core-{built}.npz", "texts": f"texts-{built}.bin"}
    levels = Counter(j["level"] for j in jobs)
    info = {"version": 4, "built_at": built, "files": names, "jobs": len(jobs), "internships": levels["intern"], "companies": len({j["company"].lower() for j in jobs}), "countries": len({c for j in jobs if len(j["countries"]) < 6 for c in j["countries"]}),
            "raw": stats["raw"], "seconds": stats["seconds"], "sources": stats["sources"]}
    core, texts = pack(jobs, get_embedder().encode([job_text(j) for j in jobs]), info)
    (out / names["core"]).write_bytes(core)
    (out / names["texts"]).write_bytes(texts)
    (out / "manifest.json").write_bytes(orjson.dumps(info, option=orjson.OPT_INDENT_2))
    return info


def main() -> int:
    logging.basicConfig(level=logging.WARNING, format="%(levelname)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.ERROR)
    jobs, stats = asyncio.run(crawl())
    if len(jobs) < MIN_JOBS:
        print(f"refusing to publish: only {len(jobs)} jobs", file=sys.stderr)
        return 1  # keep serving the previous index instead of a broken one
    info = build(jobs, stats, Path(sys.argv[1] if len(sys.argv) > 1 else "dist-index"))
    print(orjson.dumps({k: v for k, v in info.items() if k != "sources"}).decode())
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
