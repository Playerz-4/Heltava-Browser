# Heltava Engine
Own search engine with a provider interface (`search/providers.js`): every provider implements
`buildSearchUrl(query, category)` + `fetchSuggestions(query)`. Categories: All/Images/Videos/News/Maps.
Hard rules: **no AI-generated answers, no AI summaries, no chatbot** — results are websites.
0.1 status: frontend + internal search page + tiny bundled demo index (labelled in UI);
no crawler/index/ranking backend exists yet. Backend plan: crawler → inverted index → ranking
service behind `api.search.heltava.example/v1/search` returning JSON; the provider class takes
that endpoint (`backendUrl`) and the UI stops showing the demo notice automatically.
