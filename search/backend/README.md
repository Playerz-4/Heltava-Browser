# Heltava Engine — dev backend
```bash
npm run search:server                 # http://localhost:8788  (GET /v1/search?q=gecko&cat=all)
npm run search:crawl -- https://example.org/ > search/backend/corpus.local.json
```
Then set Settings → Search → "Heltava Engine backend URL" to `http://localhost:8788`.
Seed corpus (35 docs) — the crawler grows it. Traditional ranked documents only, no AI answers.
