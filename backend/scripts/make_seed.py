"""python scripts/make_seed.py INDEX_DIR   cut a small offline index from a full one.

The seed ships with the code so the API still answers if the published index can't be reached,
and so tests run against real postings without a network.
"""

import sys
import zlib
from collections import Counter
from pathlib import Path

import orjson

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from app.engine.embedder import get_embedder, job_text  # noqa: E402
from app.engine.index import Index, pack  # noqa: E402

SIZE = 2400


def main(source: Path, out: Path) -> None:
    manifest = orjson.loads((source / "manifest.json").read_bytes())
    index = Index((source / manifest["files"]["core"]).read_bytes())
    blob = (source / manifest["files"]["texts"]).read_bytes()
    order = sorted(range(len(index)), key=lambda i: (index.jobs[i]["thin"], "IN" not in index.jobs[i]["countries"], index.level[i], -index.posted[i]))
    company, role, chosen = Counter(), Counter(), []
    for i in order:
        job = index.jobs[i]
        kind = (job["roles"][0][0] if job["roles"] else "-", job["type"])
        if company[job["company"]] < 6 and role[kind] < 45:
            company[job["company"]] += 1
            role[kind] += 1
            a, b = index.text_range(i)
            chosen.append(job | {"text": zlib.decompress(blob[a:b]).decode()[:3500]})
        if len(chosen) == SIZE:
            break
    info = {**index.info, "files": {"core": "core.npz", "texts": "texts.bin"}, "jobs": len(chosen), "internships": sum(j["type"] == "internship" for j in chosen), "companies": len(company)}
    core, texts = pack(chosen, get_embedder().encode([job_text(j) for j in chosen]), info)
    out.mkdir(exist_ok=True)
    (out / "core.npz").write_bytes(core)
    (out / "texts.bin").write_bytes(texts)
    (out / "manifest.json").write_bytes(orjson.dumps(info, option=orjson.OPT_INDENT_2))
    print(len(chosen), "jobs", round((len(core) + len(texts)) / 1e6, 1), "MB")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(__file__).resolve().parent.parent / "seed")
