import logging

import pytest

from app import live, main
from app.config import BACKEND
from .conftest import as_pdf, slim

SAMPLE = (BACKEND / "app" / "samples" / "fullstack.txt").read_text()
PREFS = {"titles": ["Frontend Developer"], "types": ["internship"], "countries": ["IN"]}


def test_status_and_options(client):
    status = client.get("/api/status").json()
    assert status["jobs"] > 1000 and status["boards"] > 1000
    assert "Data Analyst" in client.get("/api/options").json()["titles"]


def test_upload_to_match_to_detail_to_kit(client):
    profile = client.post("/api/resume?filename=cv.pdf", content=as_pdf(SAMPLE)).json()
    assert profile["contact"]["name"] == "Aarav Mehta" and profile["review"]["score"] > 50
    result = client.post("/api/match", json={"profile": slim(profile), "prefs": PREFS}).json()
    assert result["jobs"] and result["stats"]["ms"] < 3000 and result["gaps"]["pool"] > 0
    assert all(w["gain"] > 0 for w in result["widen"])
    assert min(j["score"] for j in result["jobs"]) >= 40 or len(result["jobs"]) <= 8
    job = next(j for j in result["jobs"] if not j["thin"])
    skills = [s["name"] for s in profile["skills"]]
    detail = client.post(f"/api/jobs/{job['id']}", json={"skills": skills}).json()
    assert detail["text"] and all(detail["text"][m["start"]:m["end"]] for m in detail["marks"])
    assert {m["skill"] for m in detail["marks"] if m["kind"] == "have"} <= set(skills)
    kit = client.post("/api/kit", json={"profile": slim(profile) | {k: profile[k] for k in ("experience", "projects", "education")}, "prefs": PREFS, "job": {"id": job["id"]}}).json()
    assert job["title"] in kit["letter"] and kit["lead"] and all(any(b["text"] in " ".join(e["bullets"]) for e in profile["experience"] + profile["projects"]) for b in kit["lead"])


def test_check_a_pasted_job(client, student):
    text = "Backend intern in Bengaluru. Requirements: strong Python and SQL, experience with FastAPI, Docker, Kubernetes and AWS. You will build REST APIs with the team every day. Stipend: INR 30,000 per month."
    body = client.post("/api/check", json={"profile": slim(student), "prefs": PREFS, "title": "Backend Intern", "text": text}).json()
    assert body["job"]["pay_label"] == "₹30k / month" and "Python" in body["job"]["have"] and "AWS" in body["job"]["missing"] and body["job"]["url"] == ""


@pytest.mark.parametrize("payload, status", [({"text": "too short"}, 422), ({"link": "http://169.254.169.254/latest/meta-data"}, 422), ({"link": "https://evil.test/jobs.lever.co"}, 422)])
def test_check_refuses_what_it_should(client, student, payload, status):
    assert client.post("/api/check", json={"profile": slim(student), "prefs": PREFS} | payload).status_code == status


@pytest.mark.parametrize("content, status", [(b"", 422), (b"%PDF-1.4 junk", 422), (b"hello there", 422), (b"x" * 4_000_001, 413)])
def test_bad_uploads(client, content, status):
    response = client.post("/api/resume?filename=cv.pdf" if content.startswith(b"%PDF") else "/api/resume?filename=cv.txt", content=content)
    assert response.status_code == status and response.json()["error"]


def test_live_results_are_scored_filtered_and_deduped(client, student, monkeypatch):
    async def fake(titles, types, countries):
        assert titles == ["Frontend Developer"] and countries == ["IN"]
        base = {"company": "NewCo", "source": "himalayas", "text": "Requirements:\nReact and TypeScript\n" + "You will build interfaces with our team every day. " * 6, "type_hint": "Intern", "mode": "remote"}
        return live._prepare([base | {"title": "Frontend Developer Intern", "url": "https://n.test/1", "locations": ["Remote (India)"]}, base | {"title": "Frontend Developer Intern", "company": "Far", "url": "https://n.test/2", "locations": ["Remote (Brazil)"]}])

    monkeypatch.setattr(live, "search", fake)
    jobs = client.post("/api/live", json={"profile": slim(student), "prefs": PREFS}).json()["jobs"]
    assert [j["company"] for j in jobs] == ["NewCo"] and jobs[0]["live"] and jobs[0]["score"] > 70 and jobs[0]["text"]


def test_live_failure_is_reported_not_hidden(client, student, monkeypatch):
    async def broken(*_):
        raise RuntimeError
    monkeypatch.setattr(live, "search", broken)
    assert client.post("/api/live", json={"profile": slim(student), "prefs": PREFS}).status_code == 503


def test_validation_messages_do_not_echo_input(client):
    response = client.post("/api/match", json={"profile": {"seniority": "SECRET-VALUE"}})
    assert response.status_code == 422 and "SECRET-VALUE" not in response.text


def test_resume_content_never_reaches_the_logs(client, caplog, monkeypatch):
    def explode(*_):
        raise RuntimeError("aarav.mehta@example.com")
    monkeypatch.setattr(main, "parse_resume", explode)
    with caplog.at_level(logging.DEBUG):
        response = client.post("/api/resume?filename=cv.txt", content=SAMPLE.encode())
    assert response.status_code == 500 and "aarav" not in caplog.text.lower() and "aarav" not in response.text.lower()


def test_insights_filters(client):
    everything, interns = client.get("/api/insights").json(), client.get("/api/insights?type=internship").json()
    assert everything["total"] > interns["total"] == interns["internships"] > 0
    assert client.get("/api/insights?role=nonsense").json()["total"] == everything["total"]


def test_production_requires_the_token(client, monkeypatch):
    monkeypatch.setattr(main.settings, "app_env", "production")
    monkeypatch.setattr(main.settings, "api_token", "t0ken")
    assert client.get("/api/status").status_code == 401
    assert client.get("/api/status", headers={"Authorization": "Bearer t0ken"}).status_code == 200


def test_rate_limit(client, monkeypatch):
    monkeypatch.setitem(main.LIMITS, "/api/insights", (2, 60))
    codes = [client.get("/api/insights", headers={"x-client": "one"}).status_code for _ in range(3)]
    assert codes == [200, 200, 429] and client.get("/api/insights", headers={"x-client": "two"}).status_code == 200
