import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const swipe = require("../swipe-core.js");

const NOW = new Date("2026-12-14T18:00:00Z");
const LONG = "First sentence is long enough to stand alone and still leave room for two more. Second sentence adds the reason it matters to a thesis on retrieval and generation. Third sentence names the limit of the result without padding. Fourth sentence should be cut because the card keeps three sentences once the text is past the limit and this extra clause makes the whole string longer than three hundred and twenty characters.";

assert.equal(swipe.truncateSummary("Short summary."), "Short summary.");
assert.equal(
  swipe.truncateSummary(LONG),
  "First sentence is long enough to stand alone and still leave room for two more. Second sentence adds the reason it matters to a thesis on retrieval and generation. Third sentence names the limit of the result without padding."
);
assert.equal(swipe.truncateSummary("82.6% Recall stays intact. Next sentence."), "82.6% Recall stays intact. Next sentence.");
assert.ok(swipe.truncateSummary("word ".repeat(200)).length <= swipe.SUMMARY_MAX + 1);

assert.equal(swipe.itemId("https://youtu.be/PEkRWqhBbl4", "ignored"), "n5bfe66a0");
assert.equal(swipe.itemId("https://youtu.be/PEkRWqhBbl4", "ignored"), swipe.itemId("https://youtu.be/PEkRWqhBbl4", "other"));
assert.notEqual(swipe.itemId("https://youtu.be/PEkRWqhBbl4", "a"), swipe.itemId("https://youtu.be/UexsaUJzmjg", "a"));
assert.equal(swipe.sourceFromUrl("https://youtu.be/PEkRWqhBbl4"), "YouTube");
assert.equal(swipe.sourceFromUrl("https://arxiv.org/abs/2610.14428"), "arXiv");
assert.equal(swipe.classifyTopic("https://arxiv.org/abs/1", "A title", "body", null), "academic");
assert.equal(swipe.classifyTopic("https://example.com/a", "STAIR beats flat chunking", "A paper.", null), "ai");
assert.equal(swipe.classifyTopic("https://example.com/a", "STAIR: RAG with a table of contents", "Results.", null), "academic");
assert.equal(swipe.classifyTopic("https://example.com/a", "Factory ships workstreams", "Agents.", null), "ai");
assert.equal(swipe.classifyTopic("https://example.com/a", "A benchmark for agent memory retrieval", "Scores.", null), "academic");
assert.equal(swipe.lisbonNoon("2026-12-14"), "2026-12-14T12:00:00+00:00");
assert.equal(swipe.lisbonNoon("2026-07-14"), "2026-07-14T12:00:00+01:00");

const aiNews = {
  days: {
    "2026-12-15": { items: [{ title: "Future item", summary: "Not yet.", url: "https://example.com/future" }] },
    "2026-12-14": {
      items: [
        { title: "Factory autonomy", summary: "Workstreams and a risk judge.", url: "https://youtu.be/PEkRWqhBbl4" },
        { title: "A RAG paper", summary: "Retrieval results.", url: "https://arxiv.org/abs/2610.14428" }
      ]
    },
    "2026-12-13": { items: [{ title: "Older", summary: "Still useful.", url: "https://example.com/older" }] }
  }
};

const picked = swipe.fromDays(aiNews, "2026-12-14", null, 20);
assert.equal(picked.length, 3);
assert.equal(picked[0].headline, "Factory autonomy");
assert.equal(picked[0].source, "YouTube");
assert.equal(picked[0].publishedAt, "2026-12-14T12:00:00+00:00");
assert.equal(picked[1].topic, "academic");
assert.ok(!picked.some((item) => item.headline === "Future item"));

const dated = {
  version: 1,
  date: "2026-12-14",
  generatedAt: "2026-12-14T08:00:00+00:00",
  goal: 20,
  items: [picked[0]]
};
assert.equal(swipe.selectFeed({ today: "2026-12-14", dated, latest: null, aiNews, mirrorDay: null }).source, "news-swipe");
const stale = swipe.selectFeed({
  today: "2026-12-14",
  dated: null,
  latest: { date: "2026-12-13", items: [{ headline: "Yesterday", url: "https://example.com/y", summary: "Old." }] },
  aiNews,
  mirrorDay: { insight: { slug: "rag", title: "Retrieval", why: "It matches the thesis." } }
});
assert.equal(stale.source, "fallback");
assert.equal(stale.feed.items.length, 4);
assert.equal(stale.feed.items[3].source, "Wiki");
assert.equal(stale.feed.items[0].headline, "Factory autonomy");
assert.equal(swipe.selectFeed({
  today: "2026-12-14",
  dated: null,
  latest: { date: "2026-12-14", items: dated.items },
  aiNews: null,
  mirrorDay: null
}).source, "latest");

const emptyMirror = swipe.selectFeed({
  today: "2026-12-14",
  dated: null,
  latest: null,
  aiNews: { days: {} },
  mirrorDay: { insight: { slug: "rag", title: "Retrieval", why: "It matches the thesis." } }
});
assert.equal(emptyMirror.feed.items.length, 1);
assert.equal(emptyMirror.feed.items[0].source, "Wiki");
assert.equal(emptyMirror.feed.items[0].topic, "academic");

assert.equal(swipe.gestureAction(-80, 10, 72), "skip");
assert.equal(swipe.gestureAction(80, 10, 72), "understood");
assert.equal(swipe.gestureAction(10, -90, 72), "save");
assert.equal(swipe.gestureAction(20, -10, 72), null);
assert.equal(swipe.gestureAction(-40, -100, 72), "save");

const card = picked[0];
let state = swipe.applyAction(swipe.blankState(), "2026-12-14", card, "save", "2026-12-14T18:00:00Z");
assert.equal(state.days["2026-12-14"].actions[card.id].action, "save");
assert.equal(state.saved.length, 1);
assert.equal(state.saved[0].url, card.url);
state = swipe.applyAction(state, "2026-12-14", card, "save", "2026-12-14T19:00:00Z");
assert.equal(state.saved.length, 1);
assert.equal(state.saved[0].savedAt, "2026-12-14T19:00:00Z");

const deck = picked.concat([
  { id: "extra", headline: "Extra", summary: "More.", source: "Example", url: "https://example.com/extra", publishedAt: "2026-12-14T12:00:00+00:00", topic: "ai" }
]);
const many = [];
for (let n = 0; n < 22; n++) {
  many.push({
    id: "c" + n,
    headline: "Card " + n,
    summary: "Summary " + n,
    source: "Example",
    url: "https://example.com/" + n,
    publishedAt: "2026-12-14T12:00:00+00:00",
    topic: n % 5 === 0 ? "academic" : "ai"
  });
}
let progressed = swipe.blankState();
for (let n = 0; n < 20; n++) {
  progressed = swipe.applyAction(progressed, "2026-12-14", many[n], n === 3 ? "save" : "understood", "2026-12-14T18:0" + (n < 10 ? "0" : "") + n + ":00Z");
}
const mid = swipe.session(many, progressed.days["2026-12-14"].actions, false);
assert.equal(mid.done, 20);
assert.equal(mid.total, 20);
assert.equal(mid.complete, true);
assert.equal(mid.canStudyMore, true);
assert.equal(mid.label, "Today · 20 / 20");
const more = swipe.session(many, progressed.days["2026-12-14"].actions, true);
assert.equal(more.total, 22);
assert.equal(more.complete, false);
assert.equal(more.next.id, "c20");
assert.equal(swipe.filterItems(many, "academic").length, 5);
assert.equal(swipe.savedItems(progressed)[0].id, "c3");

const remote = swipe.applyAction(swipe.blankState(), "2026-12-14", many[0], "skip", "2026-12-14T20:00:00Z");
const local = swipe.applyAction(swipe.blankState(), "2026-12-14", many[0], "understood", "2026-12-14T18:00:00Z");
const merged = swipe.mergeState(local, remote);
assert.equal(merged.days["2026-12-14"].actions["c0"].action, "skip");
const kept = swipe.mergeState(remote, local);
assert.equal(kept.days["2026-12-14"].actions["c0"].action, "skip");
const other = swipe.mergeState(local, { app: "mirror", days: {} });
assert.equal(other.days["2026-12-14"].actions["c0"].action, "understood");

assert.equal(swipe.relativeTime("2026-12-14T16:00:00Z", NOW), "2h ago");
assert.equal(swipe.relativeTime("2026-12-14T17:30:00Z", NOW), "30m ago");
assert.equal(swipe.relativeTime("2026-12-12T18:00:00Z", NOW), "2d ago");

const extended = swipe.extendDay(progressed, "2026-12-14", "2026-12-14T21:00:00Z");
assert.equal(extended.days["2026-12-14"].extended, true);
assert.equal(swipe.dayRecord(extended, "2026-12-14").actions["c3"].action, "save");

console.log("swipe-core tests ok");
