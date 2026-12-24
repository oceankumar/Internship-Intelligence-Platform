import pytest

from app.engine.posting import clean_company, enrich, experience_years, html_to_text, level_of, parse_pay, pay_label, split_skills

RAW = {"title": "Backend Engineer Intern", "company": "Acme Job Board", "url": "https://acme.test/1", "source": "greenhouse", "locations": ["Bengaluru, India"]}


def test_required_and_optional_skills_are_separated():
    html = "<h3>About us</h3><p>We love Haskell.</p><h3>Requirements</h3><ul><li>Python and SQL</li><li>Docker</li></ul><h3>Nice to have</h3><ul><li>Kubernetes</li></ul>"
    job = enrich(RAW | {"html": html})
    assert {"Python", "SQL", "Docker"} <= set(job["need"])
    assert job["nice"] == ["Kubernetes"]
    assert "Haskell" not in job["need"]  # company boilerplate


def test_one_paragraph_posting_still_yields_skills():
    need, nice = split_skills("Backend Intern", "We are looking for a backend intern in Bengaluru. Requirements: strong Python and SQL, experience with FastAPI, Docker and AWS. You will build REST APIs all day long. Nice to have: Golang.")
    assert {"Python", "SQL", "FastAPI", "Docker", "AWS"} <= set(need) and nice == ["Go"]


@pytest.mark.parametrize("text, expected", [
    ("3+ years of experience in backend", (3, None)), ("0-2 years of relevant experience", (0, 2)), ("Our company has 20 years of history", (None, None)), ("6 months internship experience", (0.5, None)),
])
def test_years(text, expected):
    assert experience_years(text) == expected


@pytest.mark.parametrize("text, label", [
    ("Stipend: ₹25,000 - ₹40,000 per month", "₹25k–40k / month"), ("Salary ₹12 - 18 LPA", "₹12L–18L / year"), ("base salary range is $120,000—$160,000 USD", "$120k–160k / year"), ("pay is $45 - $60 per hour", "$45–60 / hour"),
    ("We raised $50 million in funding, compensation is competitive", None), ("Pay a fee", None),
])
def test_pay(text, label):
    assert pay_label(parse_pay(text)) == label


@pytest.mark.parametrize("title, years, level", [
    ("Software Engineer Intern", None, "intern"), ("Associate Product Manager", None, "entry"), ("Senior Data Analyst", None, "senior"), ("Engineering Manager", None, "lead"), ("Product Manager", 3, "mid"),
    ("Business Development, Lead Generation", 1, "entry"), ("Director of Sales", None, "exec"), ("Data Engineer", 7, "senior"),
])
def test_levels(title, years, level):
    assert level_of(title, years) == level


def test_visa_deadline_grad_and_cleaning():
    text = "We are unable to sponsor visas for this role. Graduating between December 2027 and June 2028. Apply by March 3, 2027. " + "Work with the team and ship code for our users. " * 8
    job = enrich(RAW | {"text": text})
    assert job["visa"] == "no" and job["grad"] == [2027, 2028] and job["deadline"] and job["company"] == "Acme"
    assert clean_company("Careers at Tide") == "Tide" and clean_company("Stripe") == "Stripe"


def test_rejects_junk():
    assert enrich(RAW | {"url": "javascript:alert(1)"}) is None
    assert enrich(RAW | {"company": "Bharat Intern"}) is None
    assert enrich(RAW | {"html": "<p>" + "Wir suchen eine Person mit Erfahrung im Bereich Vertrieb und Kundenbetreuung in Berlin. " * 6 + "</p>"}) is None
    assert enrich(RAW | {"text": "Pay a registration fee and message our Telegram channel. " * 8})["flag"]


def test_html_is_flattened_safely():
    assert html_to_text("&lt;p&gt;Hi&lt;/p&gt;&lt;script&gt;alert(1)&lt;/script&gt;&lt;ul&gt;&lt;li&gt;One&lt;/li&gt;&lt;/ul&gt;") == "Hi\n\n• One"


def test_short_requirement_lines_are_not_headings():
    job = enrich(RAW | {"title": "Engineer", "text": "Requirements\n5+ years of experience\nStrong SQL skills\nExperience with Docker\n" + "You will work with the team on our product. " * 8})
    assert job["years"] == 5 and {"SQL", "Docker"} <= set(job["need"])


def test_senior_product_manager_is_senior():
    assert level_of("Senior Product Manager", None) == "senior"


@pytest.mark.parametrize("title, hint, kind", [
    ("Internal Audit Manager", "Internal Audit", "full-time"), ("Sr. Supplier Development Engineer", "International Internship Programs", "full-time"), ("Software Engineer", "Internship", "internship"),
    ("Product Manager", "Intern", "internship"), ("International Sales Executive", "", "full-time"), ("Marketing Intern", "Full-time", "internship"),
])
def test_internal_is_not_intern(title, hint, kind):
    assert enrich(RAW | {"title": title, "type_hint": hint, "text": "You will work with the team on our product. " * 9})["type"] == kind


def test_a_range_that_rounds_to_one_number_is_shown_once():
    assert pay_label({"min": 15000, "max": 15400, "currency": "INR", "period": "month"}) == "₹15k / month"
