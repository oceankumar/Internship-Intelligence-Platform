# InternAI

**Upload your resume, say what you want, and see which open internships and jobs fit, with the reasons shown.**

[Live site](https://internai-xi.vercel.app) · [How it works](https://internai-xi.vercel.app/how-it-works) · [Architecture](docs/ARCHITECTURE.md) · [Interview notes](docs/RESUME_NOTES.md)

[![CI](https://github.com/oceankumar/Internship-Intelligence-Platform/actions/workflows/ci.yml/badge.svg)](https://github.com/oceankumar/Internship-Intelligence-Platform/actions/workflows/ci.yml)
[![Job index](https://github.com/oceankumar/Internship-Intelligence-Platform/actions/workflows/index.yml/badge.svg)](https://github.com/oceankumar/Internship-Intelligence-Platform/actions/workflows/index.yml)

![Matches page: ranked roles on the left, a posting with matching skills highlighted on the right](docs/screenshots/matches.png)

<details><summary>More screens</summary>

![Home page](docs/screenshots/home.png)
![Resume report in the dark theme](docs/screenshots/resume-dark.png)
<img src="docs/screenshots/phone.png" alt="Matches on a phone" width="320">

</details>

## What it does

- **Reads your resume** (PDF, DOCX or text) into a profile that knows which skills you have *used* and which you only *list*.
- **Searches real openings:** more than 1,250 company job boards and 8 public feeds are crawled every six hours, and a live search checks the web while you wait.
- **Ranks and explains:** every role gets a score out of 100, split into skills, role, similar work, level and location. The posting itself is marked up: yellow for what you have, blue for near misses, red for gaps.
- **Says what to do next:** which skill would turn the most roles into good matches, which resume bullets to lead with, a draft letter built from your own facts, and likely interview questions.
- **Checks any job** you paste in, including a warning for wording common in scams.
- **Tracks applications** on a board with notes and follow-up dates.

It runs on free tiers with no database and no API keys. Your resume is parsed in memory and never stored; everything personal stays in your browser.

## How it fits together

```mermaid
flowchart LR
  subgraph crawl ["Every six hours, on GitHub Actions"]
    B["Greenhouse, Lever, Ashby, Keka,<br/>SmartRecruiters, Workable boards"] --> E
    F["Himalayas, Simplify, Remotive,<br/>HN and other feeds"] --> E
    E["Enrich: skills, pay, years,<br/>visa, location"] --> D["Merge duplicates"] --> I["Embed and index"]
  end
  I -->|versioned files| R[("GitHub release")]
  R -->|loaded into memory| A["FastAPI on Vercel"]
  L["Live web search"] --> A
  A <--> N["Next.js"]
  N <--> S[("Browser storage")]
```

| Part | Choice | Why |
|---|---|---|
| Storage | A release asset holding int8 vectors, BM25 postings and metadata; descriptions are read by HTTP byte range | No database to pay for or wake up. The whole index is scored for every search |
| Embeddings | [potion-base-8M](https://huggingface.co/minishlab/potion-base-8M), quantised to a 7 MB file | No GPU, no key, and quick enough to embed live results inside a request |
| Ranking | Fixed formula, no language model | Same input, same score, and every point can be explained |
| Personal data | `localStorage` only | No accounts, nothing to leak |

### Choosing the embedding model

Weak-label retrieval test on 1,800 real postings across 45 role families, titles withheld ([script](backend/scripts/bench_embeddings.py)):

| Model | NDCG@20 | P@20 | Postings/s (laptop CPU) |
|---|---|---|---|
| all-MiniLM-L6-v2 (int8 ONNX) | 0.561 | 0.474 | 39 |
| **potion-base-8M (int8, shipped)** | **0.587** | **0.492** | **10,000+** |
| bge-small-en-v1.5 (int8 ONNX) | 0.620 | 0.541 | 30 |

The three models were timed while running side by side, so read the speeds as orders of magnitude. BGE ranks a little better, but it is hundreds of times slower and needs a much larger runtime; similarity is only 16 of the 100 points. Labels come from title rules, not people, so this compares models with each other and is not a measure of match quality.

## Run it locally

Needs Python 3.12+ and Node 22+.

```bash
cd backend && python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt && .venv/bin/python -m uvicorn app.main:app --port 8000
```

```bash
cd frontend && npm ci && npm run dev
```

The API downloads the published index, or falls back to the small one in `backend/seed`. To build your own: `python -m app.ingest.build ../dist-index`, then start the API with `INDEX_DIR=../dist-index`.

**Optional AI rewriting.** Set `GROQ_API_KEY` or `GEMINI_API_KEY` (both have free tiers) on the frontend to add "Rewrite with AI" buttons. Without one, letters and messages are assembled from facts in the resume.

## Tests

```bash
cd backend && .venv/bin/python -m pytest -q
```

```bash
cd frontend && npm run build && PYTHON=../backend/.venv/bin/python npm run e2e
```

124 backend tests, and 24 browser tests on desktop and phone that include WCAG 2.1 AA scans of every page in light and dark.

## Limits worth knowing

- Only employers with public boards are covered. LinkedIn, Internshala and Workday have no open feed, so the site links to them instead of copying them.
- Coverage leans towards technology companies and the United States. India is a smaller share, covered mainly through Keka, Lever and Himalayas; live search and "Loosen the search" help fill the gaps.
- A score describes fit on paper. It has not been validated against hiring outcomes.
- GitHub pauses scheduled workflows after 60 days without a commit. If that happens, re-enable **Refresh job index** in the Actions tab. The site shows when the index was last refreshed.

The previous version is tagged [`v3-legacy`](https://github.com/oceankumar/Internship-Intelligence-Platform/tree/v3-legacy), with its documents in [docs/archive](docs/archive).

## Licence

[MIT](LICENSE). The bundled embedding model is by MinishLab, also [MIT](backend/app/engine/model/LICENSE). Job postings, including those in `backend/seed`, belong to the employers who wrote them and are not covered by this licence.
