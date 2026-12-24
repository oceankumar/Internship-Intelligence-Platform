"""Skills, roles and places: the vocabulary everything else depends on."""

import pytest

from app.engine.geo import infer_countries, parse_location
from app.engine.roles import ROLES, classify_title, similarity
from app.engine.taxonomy import SKILLS, canonical, extract_skills, find_skills, transfer


def test_graph_is_closed():
    assert [r for s in SKILLS.values() for r in s.related if r not in SKILLS] == []
    assert [s for r in ROLES.values() for s in r.skills if s not in SKILLS] == []
    assert [n for r in ROLES.values() for n in r.neighbours if n not in ROLES] == []


@pytest.mark.parametrize("text, expected", [
    ("We use Go, Rust and C++ daily.", {"Go", "Rust", "C++"}), ("React/Redux, Node.js, CI/CD and REST APIs", {"React", "Redux", "Node.js", "CI/CD", "REST APIs"}),
    ("Experience with Spark on Kubernetes", {"Apache Spark", "Kubernetes"}), (".NET Core and K8s", {".NET", "Kubernetes"}), ("Strong MS Excel", {"Excel"}),
])
def test_finds_skills(text, expected):
    assert expected <= set(extract_skills(text))


@pytest.mark.parametrize("text", ["Express interest today. Python helps.", "Swift response with Python.", "You will go far here, and Python is a bonus", "Excel at teamwork", "Reconciles sales data", "An AI operating system for work"])
def test_ordinary_words_are_not_skills(text):
    assert not {"Express.js", "Swift", "Go", "Excel", "Sales", "Operating Systems"} & set(extract_skills(text))


def test_offsets_point_at_the_word():
    text = "Build with React and PostgreSQL."
    assert [text[m.start:m.end] for m in find_skills(text)] == ["React", "PostgreSQL"]


def test_transfer_credit():
    assert transfer("React", "React") == 1
    assert 0 < transfer("React", "Next.js") < 1
    assert transfer("React", "Accounting") == 0
    assert canonical("reactjs") == "React"


@pytest.mark.parametrize("title, role", [
    ("Software Engineer Intern (London)", "software"), ("Data Scientist, Marketing", "datasci"), ("Full Stack Web Developer Intern", "fullstack"), ("Founder's Office Intern", "strategy"),
    ("Account Executive, AI Sales", "sales"), ("UI/UX Design Intern", "design"), ("SDE-1 Backend", "backend"), ("Human Resources (HR) Intern", "people"), ("Engineering Manager, Payments", "software"),
])
def test_titles(title, role):
    assert classify_title(title)[0][0] == role


def test_role_distance():
    assert similarity("frontend", "frontend") == 1
    assert similarity("frontend", "fullstack") > similarity("frontend", "data") >= 0
    assert classify_title("Security Guard") == ()


@pytest.mark.parametrize("text, countries", [
    ("Bengaluru, Karnataka, India", ("IN",)), ("Pune, IN", ("IN",)), ("Carmel, IN", ("US",)), ("Cambridge, MA", ("US",)), ("London, UK", ("GB",)), ("Georgia, US", ("US",)), ("Anywhere in Belgium", ("BE",)), ("Toronto, Ontario", ("CA",)),
])
def test_places(text, countries):
    codes, _, world = parse_location(text)
    assert codes == countries and not world


def test_worldwide_and_inference():
    assert parse_location("Remote - Anywhere")[2]
    assert infer_countries("Engineer", "You must be authorized to work in the United States.")[0] == ("US",)
    assert infer_countries("Engineer (London)", "")[0] == ("GB",)
    assert infer_countries("Engineer", "We build things.") == ((), ())
