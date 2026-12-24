import httpx
import pytest

from app.ingest import crawl, sources
from app.ingest.crawl import bare_url, enrich_batch, merge, select


def http(routes):
    def handler(request):
        for key, value in routes.items():
            if key in str(request.url):
                return value if isinstance(value, httpx.Response) else httpx.Response(200, json=value)
        return httpx.Response(404)
    return sources.Http(httpx.AsyncClient(transport=httpx.MockTransport(handler)))


async def test_board_adapters_share_one_shape():
    greenhouse = await sources.greenhouse(http({"greenhouse": {"jobs": [{"title": "Data Intern", "company_name": "Acme", "absolute_url": "https://x.test/1", "location": {"name": "Pune; Remote"}, "content": "&lt;p&gt;SQL&lt;/p&gt;", "first_published": "2026-12-01T00:00:00Z"}]}}), "acme")
    lever = await sources.lever(http({"lever": [{"text": "Data Intern", "hostedUrl": "https://x.test/2", "categories": {"allLocations": ["Pune"], "commitment": "Intern"}, "country": "IN", "lists": [{"text": "Requirements", "content": "<li>SQL</li>"}], "createdAt": 1796083200000, "workplaceType": "on-site"}]}), "cred")
    ashby = await sources.ashby(http({"ashby": {"jobs": [{"title": "Data Intern", "jobUrl": "https://x.test/3", "location": "Pune", "employmentType": "Intern", "descriptionHtml": "<p>SQL</p>", "isListed": True}, {"title": "Hidden", "jobUrl": "x", "isListed": False}]}}), "openai")
    assert greenhouse[0]["locations"] == ["Pune", "Remote"] and greenhouse[0]["posted"] == 1796083200 == lever[0]["posted"]
    assert lever[0]["company"] == "CRED" and lever[0]["mode"] == "onsite" and "Requirements" in lever[0]["html"]
    assert len(ashby) == 1 and ashby[0]["type_hint"] == "internship" and ashby[0]["company"] == "OpenAI"


async def test_paging_keeps_what_it_has_when_throttled(monkeypatch):
    calls = []

    async def quick(_):
        return None

    monkeypatch.setattr(sources.asyncio, "sleep", quick)
    job = {"title": "Intern", "companyName": "Acme", "guid": "https://x.test/1", "description": "x"}

    def handler(request):
        calls.append(request.url.params["page"])
        return httpx.Response(200, json={"jobs": [job] * 20}) if request.url.params["page"] == "1" else httpx.Response(429)

    rows = await sources.himalayas_search(sources.Http(httpx.AsyncClient(transport=httpx.MockTransport(handler))), 5, q="x")
    assert len(rows) == 20 and "3" not in calls


def test_discovers_boards_from_tracker_links():
    found = sources.discover_boards([{"url": "https://jobs.lever.co/brandnewco/123-abc"}, {"url": "https://job-boards.greenhouse.io/stripe/jobs/1"}, {"url": "https://acme.wd1.myworkdayjobs.com/x"}])
    assert found["lever"] == ["brandnewco"] and found["greenhouse"] == []


def test_urls_keep_the_part_that_identifies_the_job():
    assert bare_url("https://stripe.com/jobs/search?gh_jid=1&utm_source=x") != bare_url("https://stripe.com/jobs/search?gh_jid=2")
    assert bare_url("https://jobs.lever.co/a/1/apply?utm_source=x") == bare_url("https://jobs.lever.co/a/1")


def rows(**kw):
    return {"title": "Data Analyst Intern", "company": "Acme Inc", "url": "https://boards.greenhouse.io/acme/jobs/1", "source": "greenhouse", "locations": ["Pune, India"], "text": "Requirements:\nSQL and Python\n" + "You will work with the data team on reports. " * 8} | kw


def test_duplicates_fold_together():
    jobs = enrich_batch([rows(), rows(url="https://boards.greenhouse.io/acme/jobs/2", locations=["Mumbai, India"]), rows(source="simplify", company="Acme", url="https://boards.greenhouse.io/acme/jobs/1?utm=1", text="", season="Summer 2027"), rows(title="Data Engineer Intern", url="https://boards.greenhouse.io/acme/jobs/3")])
    merged = merge(jobs)
    assert len(merged) == 2
    first = next(j for j in merged if j["title"] == "Data Analyst Intern")
    assert set(first["cities"]) == {"pune", "mumbai"} and first["also"] == ["simplify"] and first["season"] == "Summer 2027" and first["openings"] == 2


def test_selection_caps_one_employer(monkeypatch):
    monkeypatch.setitem(crawl.PER_COMPANY, "intern", 2)
    jobs = merge(enrich_batch([rows(title=f"Data Analyst Intern {chr(65 + i)}", url=f"https://x.test/{i}", locations=["Austin, TX"]) for i in range(5)]))
    assert len(select(jobs)) == 2


def test_bad_rows_do_not_sink_a_board():
    assert len(enrich_batch([{"source": "x"}, rows()])) == 1


async def test_keka_reads_pay_years_and_place():
    job = {"id": 7, "title": "Data Analyst Intern", "description": "<p>SQL</p>", "jobLocations": [{"city": "Pune", "countryCode": "IN", "countryName": "India"}], "experience": "0-1", "publishedOn": "2026-12-01T00:00:00Z", "salaryRange": {"minimum": 15000.0, "maximum": 20000.0, "currency": "INR", "salaryPeriod": 3}}
    row = (await sources.keka(http({"jobs/default/active": [job], "careerportalinfo": {"name": "Acme Private Limited"}}), "acme"))[0]
    record = enrich_batch([row])[0]
    assert record["company"] == "Acme" and record["pay_label"] == "₹15k–20k / month" and record["years"] == 0 and record["countries"] == ["IN"] and record["url"].endswith("/careers/jobdetails/7")


async def test_unknown_keka_tenant_is_an_error_not_an_empty_board():
    page = httpx.Response(200, text="<title>Invalid Tenant</title>", headers={"content-type": "text/html"})
    with pytest.raises(httpx.HTTPError):
        await sources.keka(http({"keka": page}), "nobody")


@pytest.mark.parametrize("kind", ["greenhouse", "lever", "ashby", "smartrecruiters", "keka"])
def test_board_list_is_clean(kind):
    boards = sources.BOARDS[kind]
    assert len(boards) == len({b.lower() for b in boards}) > 50
