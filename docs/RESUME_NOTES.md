# Resume and interview notes

Figures were measured in December 2026. The index changes every six hours, so check the live site before quoting counts.

## One line

InternAI: a full-stack job-matching platform that scores a resume against 26,000+ live roles and explains every point.

## Resume bullets

- Built a resume-to-job matching platform (Next.js, TypeScript, FastAPI) that scores 26,000+ live roles from 1,250+ company boards in roughly a second per search, with no database or paid API
- Designed a hybrid ranking engine combining a 241-skill transfer graph, embeddings and BM25, with hard caps for experience, visa and location, so every score can be explained
- Benchmarked three embedding models on 1,800 real postings and shipped a 7 MB int8 static model that outscored MiniLM on NDCG@20 (0.587 vs 0.561) at over 100x the throughput
- Automated a six-hourly pipeline in GitHub Actions that reads 95,000+ postings in under three minutes, finds new company boards on its own, and publishes a versioned index
- Covered it with 124 backend and 24 browser tests, including WCAG 2.1 AA checks on every page

## Questions to expect

**Why no database?** The data is rebuilt in full every six hours and only read in between, so it behaves like a build artifact. One 13 MB file loaded into memory lets every search score every role, and descriptions are fetched by byte range when opened. The trade-off is no server-side user data, which suits the privacy goal. Accounts or alerts would change that decision.

**Why not have an LLM score the matches?** Cost, speed and trust. A formula gives the same answer twice and can show its working. A language model is optional, and only rewrites text the user already has.

**Why the smaller embedding model?** BGE scored higher in my test (0.620 vs 0.587), but it is hundreds of times slower and needs a heavy runtime. Similarity is 16 of 100 points, and the small model is quick enough to embed live results during a request.

**How do you know the matches are good?** Honestly: I don't have hiring outcomes. I have a weak-label retrieval test for the embeddings, tests for the scoring rules, and visible reasons so a person can disagree. The next step would be collecting human relevance judgements.

**What broke along the way?** "Internal Audit Manager" was listed as an internship, because a department name contained "intern". "Carmel, IN" is Indiana, not India. Stripping query strings from links merged hundreds of unrelated jobs into one. Each is now a regression test.

**How did you improve coverage in India?** The first version listed 53 internships there. I found that many Indian companies hire through Keka, whose robots rules allow its careers pages, built an adapter with a fake-company control to rule out false matches, and got to 263.

**What would you do next?** Human-labelled evaluation, and email alerts, which would need accounts.
