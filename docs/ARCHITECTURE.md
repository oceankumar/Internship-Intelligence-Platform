# Architecture

## Layout

```
backend/app/engine    taxonomy, roles, geo      vocabulary: 241 skills, 52 role families, places
                      posting, resume           text to structured facts
                      embedder, index, matcher  search and scoring
                      review, gaps, kit         advice built on the score
backend/app/ingest    sources, crawl, build     the six-hourly pipeline
backend/app           main, store, live         API, index loading, request-time search
frontend/components   one file per page, plus shared pieces
.github/workflows     ci.yml, index.yml
```

## A search, step by step

1. **Parse.** The résumé becomes skills with a strength (1 listed, 2 used once, 3 used at work or repeatedly), dated experience, seniority, and up to 12 passages to embed.
2. **Recall.** Over the whole index, vectorised with NumPy: role-family fit, best passage similarity, BM25 on the wanted titles, seniority and freshness. Hard constraints (type, country, setup) are a boolean mask. The best 2,600 go on.
3. **Precision.** Each is scored out of 100: skills 34, role 28, similar work 16, level 13, location 9. Skills are weighted by rarity and position; related skills earn 40 to 55 percent credit. Years, visa, graduation year and PhD-only rules cap the total and add a caution.
4. **Present.** An employer's third and later roles are pushed down slightly, saved and hidden roles nudge similar ones, and anything under 40 is dropped.
5. **Live.** In parallel, the wanted titles are searched on Himalayas. New roles go through the same enrichment and scoring, then slot into the list.

"Learn this next" is a counterfactual: for each missing skill, how many nearby postings would cross into a good match if it were added.

## The index

`core-<build>.npz` holds metadata, int8 vectors and BM25 postings (about 13 MB). `texts-<build>.bin` holds compressed descriptions (about 52 MB) that are never loaded whole: opening a job reads its slice with an HTTP `Range` request. `manifest.json` is uploaded last, so a reader never sees half a build, and the previous build is kept for servers still using it. A crawl that finds fewer than 5,000 roles refuses to publish.

## When things fail

| Failure | Result |
|---|---|
| A board or feed is down or throttling | It is skipped and shown as failed on the status page; the rest publishes |
| The crawl breaks | The last good index keeps serving, with its age on screen |
| GitHub is unreachable at cold start | The bundled seed index answers |
| Live search fails | Indexed results still show, with a note |
| No AI provider | Fact-based drafts; the AI buttons are hidden |

## Privacy and safety

- The browser calls the Next.js proxy only. It allows a fixed list of routes, refuses cross-site writes, adds the service token, and passes on a hashed caller id for rate limits instead of an IP address.
- Matching receives skills, work descriptions and country. Name, email and phone stay in the browser.
- Error logs carry the error type and path, never content; a test enforces this.
- "Check a job" accepts links only for three known boards and calls their public APIs, so the server can't be pointed at arbitrary addresses.
- Posting text is rendered as text, never as HTML.
- Sources that rate-limit or challenge automated clients are not scraped.
