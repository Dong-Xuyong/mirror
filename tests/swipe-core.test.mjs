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

// Rich display tags, reading time, and freshness
assert.equal(swipe.displayTag({ headline: "Qdrant hybrid search & reranker evals", summary: "RAG benchmarks", url: "https://github.com/qdrant/qdrant", topic: "ai" }), "genai-rag");
assert.equal(swipe.displayTag({ headline: "Portugal consultancy AI roles doubled", summary: "Hiring and career upskilling", url: "https://example.com/jobs", topic: "ai" }), "career");
assert.equal(swipe.displayTag({ headline: "Zone 2 running block", summary: "Endurance base", url: "https://example.com/run", topic: "fitness" }), "fitness");
assert.equal(swipe.displayTag({ headline: "Activation Barrier", summary: "Concept", url: "https://dong-xuyong.github.io/wiki-flashcards/#/c/activation-barrier", source: "Wiki", topic: "academic", isWiki: true }), "wiki");
assert.equal(swipe.displayTag({ headline: "Claude Desktop Projects walkthrough", summary: "Orchestrator chat", url: "https://youtu.be/abc", topic: "ai" }), "ai");

assert.ok(swipe.readingTime({ headline: "Short title", summary: "Brief summary.", source: "YouTube", url: "https://youtu.be/abc" }).label.includes("video"));
assert.ok(swipe.readingTime({ headline: "Paper", summary: "word ".repeat(240), source: "arXiv", url: "https://arxiv.org/abs/1" }).minutes >= 1);
assert.equal(swipe.isFreshToday({ publishedAt: "2026-12-23T12:00:00+00:00" }, "2026-12-23"), true);
assert.equal(swipe.isFreshToday({ publishedAt: "2026-12-21T12:00:00+00:00" }, "2026-12-23"), false);

// Wiki pool deterministic cards & fallback chain
const mockPool = {
  concepts: [
    { slug: "empty-def", title: "Empty", definition: "", url: "https://dong-xuyong.github.io/wiki-flashcards/#/c/empty-def" },
    { slug: "c1", title: "Concept One", definition: "A sufficiently long concept definition explaining the mental model clearly.", url: "https://dong-xuyong.github.io/wiki-flashcards/#/c/c1" },
    { slug: "c2", title: "Concept Two", definition: "Another detailed definition about systems thinking and feedback loops.", url: "https://dong-xuyong.github.io/wiki-flashcards/#/c/c2" },
    { slug: "c3", title: "Concept Three", definition: "Third concept definition covering deliberate practice and retrieval cues —", url: "https://dong-xuyong.github.io/wiki-flashcards/#/c/c3" }
  ]
};
const wikiA = swipe.wikiCardsFromPool(mockPool, "2026-12-23", 3, 0);
const wikiB = swipe.wikiCardsFromPool(mockPool, "2026-12-23", 3, 0);
assert.equal(wikiA.length, 3);
assert.deepEqual(wikiA.map((c) => c.id), wikiB.map((c) => c.id));
assert.equal(wikiA[0].topic, "academic");
assert.equal(wikiA[0].isWiki, true);
const c3Card = wikiA.find((c) => c.headline === "Concept Three");
assert.ok(c3Card && c3Card.summary.endsWith("…") && !c3Card.summary.includes("—…"));

const wikiFallback = swipe.selectFeed({ today: "2026-12-23", dated: null, latest: null, aiNews: null, mirrorDay: null, wikiPool: mockPool });
assert.equal(wikiFallback.source, "wiki-pool");
assert.equal(wikiFallback.feed.items.length, 3);

const recentFallback = swipe.selectFeed({
  today: "2026-12-23",
  dated: null,
  latest: { date: "2026-12-21", items: [{ headline: "Recent card", url: "https://example.com/recent", summary: "Still relevant." }] },
  aiNews: null,
  mirrorDay: null,
  wikiPool: mockPool
});
assert.equal(recentFallback.source, "recent");
assert.equal(recentFallback.feed.date, "2026-12-21");

// Session peek, remaining, topHeadlines, tagCounts, stats
const peekSession = swipe.session(many.slice(0, 3), {}, false);
assert.equal(peekSession.remaining, 3);
assert.equal(peekSession.next.id, "c0");
assert.equal(peekSession.peek.id, "c1");

const mixedFeed = [
  { id: "old1", headline: "Older RAG benchmark", summary: "Retrieval evals", source: "GitHub", url: "https://github.com/a/b", publishedAt: "2026-12-21T12:00:00+00:00", topic: "ai" },
  { id: "new1", headline: "Fresh today AI roles", summary: "Career market signal", source: "Web", url: "https://example.com/c", publishedAt: "2026-12-23T12:00:00+00:00", topic: "ai" },
  { id: "new2", headline: "Fresh today Claude Projects", summary: "Agent orchestration", source: "YouTube", url: "https://youtu.be/xyz", publishedAt: "2026-12-23T12:00:00+00:00", topic: "ai" }
];
const top2 = swipe.topHeadlines(mixedFeed, {}, 2, "2026-12-23");
assert.deepEqual(top2.map((i) => i.id), ["new1", "new2"]);
assert.equal(swipe.filterItems(mixedFeed, "genai-rag").length, 1);
assert.equal(swipe.filterItems(mixedFeed, "career").length, 1);
assert.equal(swipe.filterItems(mixedFeed, "tech").length, 1);

const tc = swipe.tagCounts(mixedFeed, { old1: { action: "understood", at: "2026-12-23T08:00:00Z" } });
assert.equal(tc.all.total, 3);
assert.equal(tc.all.unread, 2);
assert.equal(tc["genai-rag"].unread, 0);
assert.equal(tc.career.unread, 1);

const stats = swipe.sessionStats(mixedFeed, { old1: { action: "understood" }, new1: { action: "save" } }, "2026-12-23");
assert.equal(stats.done, 2);
assert.equal(stats.remaining, 1);
assert.equal(stats.freshUnread, 1);
assert.equal(stats.saved, 1);

// Contract purity: whyForJobHunt is kept on runtime item but NOT persisted into saved state
const itemWithWhy = swipe.asItem({ title: "Eval integrity", summary: "Summary text.", whyForJobHunt: "Great for interviews.", url: "https://example.com/eval" }, "2026-12-23", null);
assert.equal(itemWithWhy.why, "Great for interviews.");
let st = swipe.applyAction(swipe.blankState(), "2026-12-23", itemWithWhy, "save", "2026-12-23T09:00:00Z");
assert.equal(Object.prototype.hasOwnProperty.call(st.saved[0], "why"), false);

// Undo & removeSaved & batch actions
st = swipe.undoAction(st, "2026-12-23", itemWithWhy.id, null, false, "2026-12-23T09:01:00Z");
assert.equal(st.days["2026-12-23"].actions[itemWithWhy.id], undefined);
assert.equal(st.saved.length, 0);

st = swipe.applyAction(st, "2026-12-23", itemWithWhy, "save", "2026-12-23T09:02:00Z");
assert.equal(st.saved.length, 1);
st = swipe.removeSaved(st, itemWithWhy.id, "2026-12-23T09:03:00Z");
assert.equal(st.saved.length, 0);

const batched = swipe.applyBatchAction(swipe.blankState(), "2026-12-23", mixedFeed, "understood", "2026-12-23T09:05:00Z");
assert.equal(swipe.sessionStats(mixedFeed, batched.days["2026-12-23"].actions, "2026-12-23").remaining, 0);

console.log("swipe-core tests ok");
