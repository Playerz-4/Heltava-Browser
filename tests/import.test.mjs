import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBookmarksHTML, mergeBookmarks, decodeEntities } from "../core/bookmarks-import.js";

const FIREFOX_EXPORT = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE><H1>Bookmarks Menu</H1>
<DL><p>
  <DT><H3 ADD_DATE="1700000000">Development</H3>
  <DL><p>
    <DT><A HREF="https://developer.mozilla.org/" ADD_DATE="1700000100">MDN &amp; Web Docs</A>
    <DT><A HREF="place:sort=8" ADD_DATE="1">Recently Bookmarked</A>
    <DT><H3>Engines</H3>
    <DL><p>
      <DT><A HREF="https://en.wikipedia.org/wiki/Gecko_(software)">Gecko (software)</A>
    </DL><p>
  </DL><p>
  <DT><A HREF="javascript:alert(1)">Evil</A>
  <DT><A HREF='https://www.rust-lang.org/'>Rust</A>
  <DT><A HREF="https://developer.mozilla.org/">MDN duplicate</A>
</DL><p>`;
test("parses Firefox/Chrome bookmark HTML: folders, entities, dedupe, unsafe schemes skipped", () => {
  const out = parseBookmarksHTML(FIREFOX_EXPORT);
  assert.equal(out.length, 3);
  assert.equal(out[0].title, "MDN & Web Docs"); assert.equal(out[0].folder, "Development");
  assert.equal(out[1].folder, "Development / Engines");
  assert.equal(out[2].url, "https://www.rust-lang.org/");
  assert.ok(out.every(b => /^https?:/.test(b.url)), "no place:/javascript: entries");
});
test("mergeBookmarks adds only new URLs", () => {
  const { merged, added } = mergeBookmarks([{ title: "A", url: "https://a.example" }], [{ title: "A2", url: "https://a.example" }, { title: "B", url: "https://b.example" }]);
  assert.equal(added, 1); assert.equal(merged.length, 2);
});
test("entities decode and empty input is safe", () => {
  assert.equal(decodeEntities("Fish &amp; Chips &#65;"), "Fish & Chips A");
  assert.deepEqual(parseBookmarksHTML("not bookmarks at all"), []);
});
