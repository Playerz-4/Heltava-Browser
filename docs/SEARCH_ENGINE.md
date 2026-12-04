# Heltava Engine
Own search engine with a provider interface (`search/providers.js`): every provider implements
`buildSearchUrl(query, category)` + `fetchSuggestions(query)`. Categories: All/Images/Videos/News/Maps.
Hard rules: **no AI-generated answers, no AI summaries, no chatbot** — results are websites.
Status (0.6): **development backend implemented** in `search/backend/`:
- `index.mjs` — inverted index + weighted ranking (title>desc>body, phrase boost), category facets (all/images/videos/news/maps), index-derived suggestions.
- `crawler.mjs` — stdlib crawler: robots.txt Disallow respected, HTML title/description/text extraction, same-origin link following, politeness delay. Emits corpus docs.
- `server.mjs` — `GET /v1/search`, `/v1/suggest`, `/health` over `corpus.json` (35-doc seed) + optional crawler-produced `corpus.local.json`.
- Browser integration: set the backend URL in Settings → Search (default dev: `node search/backend/server.mjs` on :8788) and the search page queries it live, falling back to the labelled demo index on error. Production still needs a crawler fleet, a sharded persistent index and ranking infrastructure — this is a working dev backend over a seed corpus, not a web-scale index.
