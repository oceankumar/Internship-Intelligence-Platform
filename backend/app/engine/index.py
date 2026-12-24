"""The search index: one compact file the API loads into memory.

core-<build>.npz   job metadata, int8 embeddings and an impact-ordered BM25 matrix
texts-<build>.bin  zlib-compressed descriptions, read one at a time by byte range
"""

from __future__ import annotations

import re
import zlib
from collections import Counter, defaultdict

import numpy as np
import orjson

from .roles import ROLES
from .taxonomy import LOW_SIGNAL, SKILLS

ROLE_IDS = list(ROLES)
TYPES = ["internship", "full-time", "part-time", "contract"]
LEVELS = ["intern", "entry", "mid", "senior", "lead"]
MODES = ["remote", "hybrid", "onsite", "unknown"]
_WORD = re.compile(r"[a-z0-9][a-z0-9+#.]*[a-z0-9+#]|[a-z]")
_STOP = set("a an and are as at be by for from has have in is it its of on or our that the this to we will with you your who what all more not can their they other including across using work working team teams role job new".split())


def words(text: str) -> list[str]:
    out = []
    for token in _WORD.findall(text.lower()):
        if token in _STOP:
            continue
        if len(token) > 4 and token.endswith("s") and not token.endswith("ss"):
            token = token[:-1]
        out.append(token)
    return out


def build_bm25(jobs: list[dict]) -> dict[str, np.ndarray]:
    postings: dict[str, list[tuple[int, float]]] = defaultdict(list)
    lengths = np.zeros(len(jobs), dtype=np.float32)
    bags = []
    for i, job in enumerate(jobs):
        bag: Counter = Counter()
        for weight, text in ((4, job["title"]), (3, job["company"]), (2, " ".join([*job["need"], *job["nice"]])), (1, " ".join(job["places"][:6])), (1, (job.get("text") or "")[:2600])):
            for w in words(text):
                bag[w] += weight
        top = dict(bag.most_common(110))
        lengths[i] = sum(top.values())
        bags.append(top)
    average = float(lengths.mean()) or 1.0
    for i, bag in enumerate(bags):
        norm = 1.2 * (0.25 + 0.75 * lengths[i] / average)
        for w, tf in bag.items():
            postings[w].append((i, tf * 2.2 / (tf + norm)))
    vocab = sorted(w for w, p in postings.items() if len(p) >= 2 or len(w) > 3)
    starts, docs, impacts = [0], [], []
    for w in vocab:
        for doc, impact in postings[w]:
            docs.append(doc)
            impacts.append(round(impact * 100))
        starts.append(len(docs))
    return {"bm_vocab": np.frombuffer("\n".join(vocab).encode(), dtype=np.uint8), "bm_starts": np.array(starts, dtype=np.int64), "bm_docs": np.array(docs, dtype=np.int32), "bm_impacts": np.array(impacts, dtype=np.uint8)}


def pack(jobs: list[dict], vectors: np.ndarray, info: dict) -> tuple[bytes, bytes]:
    import io

    offsets, blob = [0], bytearray()
    for job in jobs:
        blob += zlib.compress((job.get("text") or "").encode(), 9)
        offsets.append(len(blob))
    slim = []
    for job in jobs:
        slim.append({k: v for k, v in job.items() if k != "text" and v not in (None, [], False, "")})
    buffer = io.BytesIO()
    np.savez_compressed(buffer, meta=np.frombuffer(orjson.dumps(slim), dtype=np.uint8), info=np.frombuffer(orjson.dumps(info), dtype=np.uint8),
                        vectors=np.round(vectors * 127).astype(np.int8), offsets=np.array(offsets, dtype=np.int64), **build_bm25(jobs))
    return buffer.getvalue(), bytes(blob)


_DEFAULTS = {"board": None, "places": [], "countries": [], "cities": [], "worldwide": False, "years": None, "years_max": None, "need": [], "nice": [], "roles": [], "pay": None, "pay_label": None, "posted": None,
             "deadline": None, "degrees": [], "grad": [], "visa": None, "season": None, "thin": False, "flag": False, "inferred": False, "also": [], "openings": 1}


class Index:
    def __init__(self, core: bytes):
        import io

        with np.load(io.BytesIO(core), allow_pickle=False) as data:
            self.jobs: list[dict] = [{**_DEFAULTS, **j} for j in orjson.loads(data["meta"].tobytes())]
            self.info: dict = orjson.loads(data["info"].tobytes())
            self.vectors = data["vectors"].astype(np.float32) / 127
            self.offsets = data["offsets"]
            self.vocab = {w: i for i, w in enumerate(data["bm_vocab"].tobytes().decode().split("\n"))}
            self.starts, self.docs, self.impacts = data["bm_starts"], data["bm_docs"], data["bm_impacts"].astype(np.float32) / 100
        n = len(self.jobs)
        self.by_id = {j["id"]: i for i, j in enumerate(self.jobs)}
        self.roles = role_matrix(self.jobs)
        self.type = np.array([TYPES.index(j["type"]) for j in self.jobs], dtype=np.int8)
        self.level = np.array([LEVELS.index(j["level"]) for j in self.jobs], dtype=np.int8)
        self.mode = np.array([MODES.index(j["mode"]) for j in self.jobs], dtype=np.int8)
        self.posted = np.array([j["posted"] or 0 for j in self.jobs], dtype=np.int64)
        self.world = np.array([j["worldwide"] for j in self.jobs], dtype=bool)
        self.flagged = np.array([j["flag"] for j in self.jobs], dtype=bool)
        self.country: dict[str, np.ndarray] = {}
        for i, job in enumerate(self.jobs):
            for code in job["countries"]:
                self.country.setdefault(code, np.zeros(n, dtype=bool))[i] = True
        self.placed = np.array([bool(j["countries"]) for j in self.jobs], dtype=bool)
        counts = Counter(s for j in self.jobs for s in j["need"])
        self.skill_weight = skill_weights(counts, n)

    def __len__(self) -> int:
        return len(self.jobs)

    def lexical(self, query: str) -> np.ndarray:
        """BM25 over the whole index for a free-text query."""
        scores = np.zeros(len(self.jobs), dtype=np.float32)
        for w in dict.fromkeys(words(query)):
            t = self.vocab.get(w)
            if t is None:
                continue
            a, b = self.starts[t], self.starts[t + 1]
            idf = np.log(1 + (len(self.jobs) - (b - a) + 0.5) / (b - a + 0.5))
            scores[self.docs[a:b]] += idf * self.impacts[a:b]
        return scores

    def text_range(self, i: int) -> tuple[int, int]:
        return int(self.offsets[i]), int(self.offsets[i + 1])


def role_matrix(jobs: list[dict]) -> np.ndarray:
    matrix = np.zeros((len(jobs), len(ROLE_IDS)), dtype=np.float32)
    column = {rid: i for i, rid in enumerate(ROLE_IDS)}
    for i, job in enumerate(jobs):
        for rid, confidence in job["roles"]:
            if rid in column:
                matrix[i, column[rid]] = confidence
    return matrix


def skill_weights(counts: Counter, total: int) -> dict[str, float]:
    """Rare, specific skills say more about a job than ones every posting lists."""
    weights = {}
    for name in SKILLS:
        share = (counts.get(name, 0) + 1) / max(total, 1)
        weights[name] = 0.22 if name in LOW_SIGNAL else float(np.clip(0.55 + 0.18 * -np.log10(share), 0.6, 1.25))
    return weights
