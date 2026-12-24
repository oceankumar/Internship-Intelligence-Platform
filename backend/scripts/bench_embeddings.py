"""Which embedding model should ship? Weak-label retrieval check on real postings.

    pip install onnxruntime && python scripts/bench_embeddings.py INDEX_DIR [--onnx NAME=MODEL_DIR ...]

Query = a role family and its core skills. Relevant = postings whose *title* is in that family
(near families count half). Titles are withheld from the embedded text, so a model has to work
from the description alone. The labels come from title rules, not from people, so use this to
compare models with each other and not as a measure of match quality.
"""

import random
import sys
import time
import zlib
from pathlib import Path

import numpy as np
import orjson

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from app.engine.embedder import Embedder, job_text  # noqa: E402
from app.engine.index import Index  # noqa: E402
from app.engine.roles import ROLES, similarity  # noqa: E402

PER_ROLE, K = 40, 20


class Onnx:
    def __init__(self, folder: Path):
        import onnxruntime
        from tokenizers import Tokenizer

        self.cls = "bge" in folder.name
        self.session = onnxruntime.InferenceSession(str(folder / "model.onnx"), providers=["CPUExecutionProvider"])
        self.tokenizer = Tokenizer.from_file(str(folder / "tokenizer.json"))
        self.tokenizer.enable_truncation(192)
        self.tokenizer.enable_padding()

    def encode(self, texts: list[str]) -> np.ndarray:
        out = []
        for i in range(0, len(texts), 32):
            batch = self.tokenizer.encode_batch(texts[i : i + 32])
            ids, mask = (np.array([getattr(e, a) for e in batch], dtype=np.int64) for a in ("ids", "attention_mask"))
            hidden = self.session.run(None, {"input_ids": ids, "attention_mask": mask, "token_type_ids": np.zeros_like(ids)})[0]
            v = hidden[:, 0] if self.cls else (hidden * mask[..., None]).sum(1) / mask.sum(1, keepdims=True)
            out.append(v / np.linalg.norm(v, axis=1, keepdims=True))
        return np.concatenate(out)


def main() -> None:
    folder = Path(sys.argv[1])
    manifest = orjson.loads((folder / "manifest.json").read_bytes())
    index = Index((folder / manifest["files"]["core"]).read_bytes())
    blob = (folder / manifest["files"]["texts"]).read_bytes()
    random.seed(7)
    groups: dict[str, list[dict]] = {}
    for i, job in enumerate(index.jobs):
        if not job["thin"] and job["roles"] and job["roles"][0][1] > 0.9:
            a, b = index.text_range(i)
            groups.setdefault(job["roles"][0][0], []).append(job | {"text": zlib.decompress(blob[a:b]).decode()})
    roles = [r for r, jobs in groups.items() if len(jobs) >= PER_ROLE]
    picked = [j for r in roles for j in random.sample(groups[r], PER_ROLE)]
    texts = [job_text(j)[len(j["title"]) + 2 :] for j in picked]
    queries = [f"{ROLES[r].label}. Skills: {', '.join(ROLES[r].skills)}" for r in roles]
    truth = np.array([[1.0 if r == j["roles"][0][0] else 0.5 if similarity(r, j["roles"][0][0]) >= 0.7 else 0.0 for j in picked] for r in roles])
    discount = 1 / np.log2(np.arange(2, K + 2))
    ideal = (-np.sort(-truth, axis=1)[:, :K] * discount).sum(1).mean()
    print(f"{len(roles)} role families, {len(texts)} postings")
    models = {"potion-int8 (shipped)": Embedder()} | {a.split("=")[0]: Onnx(Path(a.split("=")[1])) for a in sys.argv[2:] if "=" in a}
    for name, model in models.items():
        started = time.perf_counter()
        documents = model.encode(texts)
        speed = len(texts) / (time.perf_counter() - started)
        gains = np.take_along_axis(truth, np.argsort(-(model.encode(queries) @ documents.T), axis=1)[:, :K], axis=1)
        print(f"{name:24} NDCG@{K} {(gains * discount).sum(1).mean() / ideal:.3f}   P@{K} {(gains == 1).mean():.3f}   {speed:,.0f} postings/s")


if __name__ == "__main__":
    main()
