import time

import numpy as np
import pytest

from app.engine.gaps import skill_gaps, spread
from app.engine.matcher import WEIGHTS, make_person, score_job, skill_fit
from app.engine.posting import enrich

NOW = time.time()


def person(matcher, student, **prefs):
    return make_person(student, {"titles": ["Frontend Developer"], "types": ["internship"], "countries": ["IN"]} | prefs, matcher.embedder)


def posting(**changes):
    base = {"title": "Frontend Developer Intern", "company": "Acme", "url": "https://acme.test/1", "source": "greenhouse", "locations": ["Bengaluru, India"], "text": "Requirements:\nReact and TypeScript\nREST APIs and CSS\n" + "You will build useful interfaces for our customers with the team. " * 6}
    return enrich(base | changes)


def score(matcher, student, job, **prefs):
    return score_job(job, person(matcher, student, **prefs), 1.0, 0.8, matcher.index.skill_weight, NOW)


def test_weights_add_up():
    assert sum(WEIGHTS.values()) == 100


def test_good_fit_scores_high_and_explains_itself(matcher, student):
    r = score(matcher, student, posting())
    assert r["score"] >= 85 and r["verdict"] == "strong" and {"React", "TypeScript"} <= set(r["have"]) and not r["cautions"]


@pytest.mark.parametrize("change, ceiling, words", [
    ({"text": "Requirements:\nReact and TypeScript\n5+ years of experience\n" + "Build things for the team and our users. " * 9}, 58, "years"),
    ({"degrees": ["PhD"]}, 55, "PhD"),
])
def test_hard_facts_cap_the_score(matcher, student, change, ceiling, words):
    r = score(matcher, student, posting(**change))
    assert r["score"] <= ceiling and any(words in c for c in r["cautions"])


def test_visa_only_matters_when_needed_abroad(matcher, student):
    job = posting(locations=["Austin, TX"], visa="no")
    assert score(matcher, student, job, countries=["US"], needs_visa=True)["score"] <= 42
    assert score(matcher, student, job, countries=["US"])["score"] > 60


def test_remote_elsewhere_is_called_out(matcher, student):
    r = score(matcher, student, posting(locations=["Remote (United States)"], mode="remote"), countries=[])
    assert any("only for people in United States" in c for c in r["cautions"])


def test_transfer_earns_part_credit(matcher, student):
    p = person(matcher, student)
    full, _ = skill_fit(p, ["React"], [], {})
    near, detail = skill_fit(p, ["Vue.js"], [], {})
    none, _ = skill_fit(p, ["Accounting"], [], {})
    assert full > near > none == 0 and detail["near"][0]["skill"] == "Vue.js"


def test_match_respects_constraints_and_is_deterministic(matcher, student):
    p = person(matcher, student)
    first, stats = matcher.match(p)
    again, _ = matcher.match(p)
    assert [j["id"] for j in first] == [j["id"] for j in again] and stats["scanned"] == len(matcher.index)
    assert first and all(j["type"] == "internship" and ("IN" in j["countries"] or j["worldwide"] or not j["countries"]) for j in first)
    assert all(0 <= j["score"] <= 100 for j in first)


def test_better_resume_match_ranks_higher(matcher, student):
    results, _ = matcher.match(person(matcher, student, countries=[], types=["internship"]))
    top, bottom = results[:15], results[-15:]
    assert np.mean([j["score"] for j in top]) > np.mean([j["score"] for j in bottom]) + 10
    assert sum(j["parts"]["role"] >= 60 for j in top) >= 12


def test_feedback_moves_the_ranking(matcher, student):
    p = person(matcher, student, countries=[])
    before, _ = matcher.match(p)
    hidden = before[0]["id"]
    after, _ = matcher.match(p, hidden=[hidden])
    assert hidden not in {j["id"] for j in after}


def test_one_company_cannot_fill_the_page(matcher, student):
    results, _ = matcher.match(person(matcher, student, countries=[], types=[]))
    top = [j["company"] for j in results[:20]]
    assert max(top.count(c) for c in top) <= 6


def test_gaps_only_suggest_missing_skills_in_the_field(matcher, student):
    p = person(matcher, student, countries=[])
    gaps = skill_gaps(matcher.index, p, matcher.rank(p)[0])
    assert gaps["pool"] > 0 and all(g["skill"] not in p.skills and g["learn"].startswith("https://") for g in gaps["learn"])
    assert not {"Manufacturing", "Accounting"} & {g["skill"] for g in gaps["learn"]}


@pytest.mark.parametrize("prefs", [{"countries": []}, {"types": ["internship", "full-time"]}, {"titles": ["Data Analyst"], "countries": []}])
def test_quick_count_agrees_with_the_full_ranking(matcher, student, prefs):
    p = person(matcher, student, **prefs)
    assert matcher.count(p, 64) == sum(r[2]["score"] >= 64 for r in matcher.rank(p)[0])


def test_suggestions_are_different_from_each_other():
    picks = [i["skill"] for i in spread([{"skill": s} for s in ("C++", "C", "Rust", "Linux", "Machine Learning", "Deep Learning")])]
    assert picks == ["C++", "Linux", "Machine Learning"]


def test_lexical_search_finds_exact_words(matcher):
    scores = matcher.index.lexical("react")
    best = matcher.index.jobs[int(scores.argmax())]
    assert "react" in (best["title"] + " ".join(best["need"] + best["nice"])).lower()


def test_a_higher_score_is_never_listed_below_a_lower_one(matcher, student):
    scores = [r[2]["score"] for r in matcher.rank(person(matcher, student, countries=[]))[0]]
    assert scores == sorted(scores, reverse=True)
