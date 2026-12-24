import io

import pytest
from fastapi.testclient import TestClient

from app import main
from app.config import BACKEND
from app.engine.embedder import get_embedder
from app.engine.index import Index
from app.engine.matcher import Matcher
from app.engine.resume import parse_resume


@pytest.fixture(scope="session")
def matcher() -> Matcher:
    return Matcher(Index((BACKEND / "seed" / "core.npz").read_bytes()), get_embedder())


@pytest.fixture(scope="session")
def client():
    main.settings.index_dir = str(BACKEND / "seed")
    main.LIMITS.clear()
    with TestClient(main.app) as c:
        yield c


@pytest.fixture(scope="session")
def student() -> dict:
    return parse_resume((BACKEND / "app" / "samples" / "fullstack.txt").read_text())


def as_pdf(text: str) -> bytes:
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.platypus import Paragraph, SimpleDocTemplate

    out = io.BytesIO()
    style = getSampleStyleSheet()["Normal"]
    SimpleDocTemplate(out).build([Paragraph(line.replace("&", "&amp;") or "&nbsp;", style) for line in text.splitlines()])
    return out.getvalue()


def slim(profile: dict) -> dict:
    keys = ("skills", "chunks", "suggested", "seniority", "professional_months", "grad_year")
    return {k: profile[k] for k in keys} | {"contact": {"country": profile["contact"]["country"]}}
