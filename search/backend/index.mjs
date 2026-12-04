// Heltava Engine — inverted index + ranking (pure, testable). Traditional results only:
// no AI answers, no summaries, no generative content — documents ranked, never rewritten.
export const tokenize = s => (String(s || "").toLowerCase().match(/[a-z0-9]+/g) || []);
export function buildIndex(docs) {
  const index = new Map(); // term -> Map(docIdx -> weighted frequency)
  docs.forEach((doc, i) => {
    const weighted = new Map();
    const add = (text, w) => { for (const t of tokenize(text)) weighted.set(t, (weighted.get(t) || 0) + w); };
    add(doc.title, 3); add(doc.desc, 2); add(doc.body, 1); add((doc.tags || []).join(" "), 2);
    for (const [term, score] of weighted) {
      if (!index.has(term)) index.set(term, new Map());
      index.get(term).set(i, score);
    }
  });
  return { docs, index };
}
export function searchIndex(built, query, category = "all", limit = 20) {
  const terms = tokenize(query);
  if (!terms.length) return [];
  const scores = new Map();
  for (const term of terms) {
    const postings = built.index.get(term);
    if (!postings) continue;
    for (const [i, s] of postings) scores.set(i, (scores.get(i) || 0) + s);
  }
  const phrase = query.toLowerCase();
  return [...scores.entries()]
    .map(([i, score]) => {
      const doc = built.docs[i];
      let s = score;
      if ((doc.title || "").toLowerCase().includes(phrase)) s += 10; // exact-phrase title boost
      return { title: doc.title, url: doc.url, desc: doc.desc, type: doc.type || "all", score: s };
    })
    .filter(r => category === "all" || r.type === category)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
export function suggestIndex(built, prefix, limit = 8) {
  const p = tokenize(prefix).pop() || "";
  if (!p) return [];
  const out = new Set();
  for (const doc of built.docs) if ((doc.title || "").toLowerCase().includes(prefix.toLowerCase())) out.add(doc.title);
  for (const term of built.index.keys()) if (term.startsWith(p) && term.length > p.length) out.add(`${prefix} ${term}`);
  return [...out].slice(0, limit);
}
