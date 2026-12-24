"""Sentence embeddings with no API, no key and no GPU.

A distilled static model (minishlab/potion-base-8M, MIT), quantised to int8 so it ships
with the code at about 7 MB. Encoding is a table lookup and an average: a résumé takes well under a
millisecond, so live search results can be embedded inside a request.
scripts/bench_embeddings.py has the comparison with MiniLM and BGE that led here.
"""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

import numpy as np

MODEL = Path(__file__).parent / "model"
DIM = 256


class Embedder:
    def __init__(self, folder: Path = MODEL):
        from tokenizers import Tokenizer

        with np.load(folder / "potion-int8.npz", allow_pickle=False) as data:
            self.table = data["table"].astype(np.float32) * data["scale"][:, None]
        self.tokenizer = Tokenizer.from_file(str(folder / "tokenizer.json"))
        self.tokenizer.no_padding()
        self.tokenizer.enable_truncation(512)

    def encode(self, texts: list[str]) -> np.ndarray:
        """Unit-length float32 vectors, in input order."""
        out = np.zeros((len(texts), DIM), dtype=np.float32)
        for start in range(0, len(texts), 512):
            batch = self.tokenizer.encode_batch([t or " " for t in texts[start : start + 512]], add_special_tokens=False)
            for i, encoded in enumerate(batch, start):
                if encoded.ids:
                    out[i] = self.table[encoded.ids].mean(0)
        return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)


@lru_cache(maxsize=1)
def get_embedder() -> Embedder:
    return Embedder()


def job_text(job: dict) -> str:
    """What a posting is about, minus the company boilerplate that makes everything look alike."""
    from .posting import sections

    skills = ", ".join([*job["need"], *job["nice"]][:14])
    lines = sections(job.get("text") or "")
    body = [line for name, line in lines if name in {"do", "need"}]
    if len(" ".join(body)) < 200:
        body = [line for name, line in lines if name not in {"perks", "company"}]
    return f"{job['title']}. {('Skills: ' + skills + '. ') if skills else ''}{' '.join(b.removeprefix('• ') for b in body)[:900]}"
