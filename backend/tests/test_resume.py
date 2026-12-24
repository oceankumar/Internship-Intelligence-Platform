import io

import pytest

from app.config import BACKEND
from app.engine.resume import ResumeError, extract_text, parse_resume
from app.engine.review import review
from .conftest import as_pdf

SAMPLES = BACKEND / "app" / "samples"


@pytest.mark.parametrize("kind", ["txt", "pdf"])
def test_full_parse(kind):
    source = (SAMPLES / "fullstack.txt").read_text()
    text, links, pages = extract_text(as_pdf(source) if kind == "pdf" else source.encode(), f"cv.{kind}")
    r = parse_resume(text, links, pages)
    assert r["contact"]["name"] == "Aarav Mehta" and r["contact"]["country"] == "IN" and r["contact"]["github"]
    assert r["seniority"] == "student" and r["grad_year"] == 2028
    assert [(e["title"], e["org"], e["months"], len(e["bullets"])) for e in r["experience"]] == [("Frontend Developer Intern", "Brightpath Learning", 3, 3)]
    assert [p["name"] for p in r["projects"]] == ["SplitEasy", "NoteLens", "CampusCart"]
    strength = {s["name"]: s["strength"] for s in r["skills"]}
    assert strength["React"] == 3 and strength["Java"] == 1  # used at work, versus only listed
    assert r["suggested"][0]["id"] == "frontend"


def test_docx():
    from docx import Document

    doc = Document()
    for line in (SAMPLES / "data.txt").read_text().splitlines():
        doc.add_paragraph(line)
    out = io.BytesIO()
    doc.save(out)
    r = parse_resume(*extract_text(out.getvalue(), "cv.docx"))
    assert r["contact"]["name"] == "Meera Nair" and len(r["projects"]) == 3 and r["suggested"][0]["id"] == "analyst"


def test_employer_name_is_not_a_skill():
    r = parse_resume((SAMPLES / "growth.txt").read_text())
    names = {s["name"] for s in r["skills"]}
    assert "Supply Chain" not in names  # "Northline Logistics" is where they worked
    assert [e["org"] for e in r["experience"]] == ["Tiffin Trail (food startup)", "Northline Logistics"]


def test_links_ignore_degrees_and_libraries():
    r = parse_resume((SAMPLES / "fullstack.txt").read_text())
    assert r["contact"]["links"] == []


@pytest.mark.parametrize("data, name", [(b"%PDF-1.4 broken", "a.pdf"), (b"PK\x03\x04 broken", "a.docx"), (b"\xd0\xcf\x11\xe0old", "a.doc"), (bytes(range(256)) * 20, "a.bin")])
def test_bad_files_get_a_clear_message(data, name):
    with pytest.raises(ResumeError) as error:
        extract_text(data, name)
    assert str(error.value).endswith(".")


def test_review_points_at_the_weak_lines():
    r = parse_resume((SAMPLES / "fullstack.txt").read_text())
    result = review(r)
    verbs = next(c for c in result["checks"] if c["id"] == "verbs")
    assert 70 <= result["score"] < 100
    assert any(e.startswith("Responsible for") for e in verbs["examples"])
    assert result["score"] == round(100 * sum(c["earned"] for c in result["checks"]) / sum(c["weight"] for c in result["checks"]))
