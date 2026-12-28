import base64
import io
import re

import pytest
from docx import Document
from docx.shared import RGBColor

from app.config import BACKEND
from app.engine.resume import parse_resume
from app.engine.tailor import apply, draft, edit_docx, stronger, suggest, tidy
from .conftest import as_pdf

TEXT = (BACKEND / "app" / "samples" / "fullstack.txt").read_text()
JOB = "Full Stack Intern\nRequirements:\nReact.js and TypeScript\nNode.js and PostgreSQL\nExperience with Docker, AWS and REST APIs\nYou will build product features with our small team every week."


@pytest.mark.parametrize("before, after", [
    ("Responsible for handling 40 complaints a week", "Handled 40 complaints a week"), ("Responsible for the MongoDB schema", "Owned the MongoDB schema"), ("Was involved in planning two events", "Planned two events"),
    ("Tasked with writing weekly reports", "Wrote weekly reports"), ("Worked on search and chat", "Developed search and chat"), ("Built tools in order to save time", "Built tools to save time"),
])
def test_weak_lines_get_stronger(before, after):
    assert stronger(before)[0] == after


def test_good_lines_are_left_alone():
    assert stronger("Built 14 reusable components, cutting code by 30%") is None


def facts(text):
    return set(re.findall(r"\d[\d.,%+]*", text)), {e["org"] for e in parse_resume(text)["experience"]}


def test_edits_never_invent(client):
    body = client.post("/api/tailor", json={"text": TEXT, "job": {"text": JOB}}).json()
    assert body["edits"] and "AWS" in body["missing"]
    after = apply(body["text"], body["edits"])
    assert facts(after) == facts(body["text"]) and "AWS" not in after
    assert body["after"]["ats"] >= body["before"]["ats"] and body["after"]["job"]["score"] >= body["before"]["job"]["score"]
    assert len({e["before"] for e in body["edits"]}) == len(body["edits"])


def test_a_skill_is_added_only_once_confirmed(client):
    body = client.post("/api/tailor", json={"text": TEXT, "job": {"text": JOB}, "own": ["AWS"]}).json()
    assert "AWS" in apply(body["text"], body["edits"]) and "AWS" not in body["missing"]


def test_works_on_wrapped_pdf_text(client):
    text = client.post("/api/resume?filename=a.pdf", content=as_pdf(TEXT)).json()["text"]
    edits = client.post("/api/tailor", json={"text": text}).json()["edits"]
    assert any(e["after"].startswith("• Owned the MongoDB schema") for e in edits)


def test_tidy_does_not_change_what_is_parsed():
    a, b = parse_resume(TEXT), parse_resume(tidy(TEXT))
    assert [s["name"] for s in a["skills"]] == [s["name"] for s in b["skills"]] and len(a["projects"]) == len(b["projects"])


def word_file():
    doc = Document()
    p = doc.add_paragraph()
    p.add_run("Responsible for handling ").italic = True
    bold = p.add_run("40 complaints")
    bold.bold, bold.font.color.rgb = True, RGBColor(200, 0, 0)
    p.add_run(" a week")
    doc.add_table(rows=1, cols=1).cell(0, 0).text = "Worked on search"
    out = io.BytesIO()
    doc.save(out)
    return out.getvalue()


def test_word_file_keeps_its_design(client):
    edits = [{"before": "• Responsible for handling 40 complaints a week", "after": "• Handled 40 complaints a week"}, {"before": "Worked on search", "after": "Developed search"}]
    data, landed = edit_docx(word_file(), edits)
    doc = Document(io.BytesIO(data))
    p = doc.paragraphs[0]
    assert landed == 2 and p.text == "Handled 40 complaints a week" and doc.tables[0].cell(0, 0).text == "Developed search"
    kept = next(r for r in p.runs if "40 complaints" in r.text)
    assert kept.bold and kept.font.color.rgb == RGBColor(200, 0, 0) and p.runs[0].italic
    response = client.post("/api/docx", json={"file": base64.b64encode(word_file()).decode(), "edits": edits})
    assert response.status_code == 200 and response.headers["x-edits"] == "2"


def test_bad_word_file_is_a_clear_error(client):
    assert client.post("/api/docx", json={"file": base64.b64encode(b"nope").decode()}).status_code == 422
    assert client.post("/api/docx", json={}).status_code == 422


def test_builder_turns_notes_into_a_resume_that_parses(client):
    answers = {"name": "Priya Nair", "target": "Data Analyst", "city": "Pune, India", "email": "priya@example.com", "phone": "+91 90000 00009", "study": "B.Sc. Statistics | Pune City College | 2023 - 2026", "skills": "SQL, Excel, Power BI",
               "projects": [{"title": "Loan Risk Model", "dates": "2026", "notes": "made a loan risk model in excel from two years of records\nfound which loans were likely to go late"}]}
    profile = client.post("/api/build", json=answers).json()
    assert profile["contact"]["name"] == "Priya Nair" and profile["projects"][0]["bullets"][0].startswith("Built a loan risk model") and {"SQL", "Excel", "Power BI"} <= {s["name"] for s in profile["skills"]}
    assert "SUMMARY" in draft(answers) and client.post("/api/docx", json={"text": profile["text"]}).status_code == 200


def test_real_and_suspicious_jobs(client, matcher, monkeypatch):
    from app import live

    async def nothing(_):
        return None
    monkeypatch.setattr(live, "from_link", nothing)
    job = next(j for j in matcher.index.jobs if j["source"] == "greenhouse")
    good = client.post("/api/verify", json={"text": f"Saw this: {job['url']}?utm_source=x"}).json() if "?" not in job["url"] else client.post("/api/verify", json={"text": job["url"]}).json()
    assert good["status"] == "found" and good["job"]["title"] == job["title"] and not good["signs"]
    bad = client.post("/api/verify", json={"text": "You are selected for Amazon! Pay Rs 999 registration fee, WhatsApp hr.amazon@gmail.com https://bit.ly/x"}).json()
    assert bad["status"] == "short" and len(bad["signs"]) >= 3
    assert client.post("/api/verify", json={"text": "https://boards.greenhouse.io/stripe/jobs/000"}).json()["status"] == "not-found"
