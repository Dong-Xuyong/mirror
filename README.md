# Mirror

The morning brief.

Live: https://dong-xuyong.github.io/mirror/

Days live in the private repo Dong-Xuyong/progress-sync, file mirror.json.

The page loads that file on open, on focus, and every 60 seconds.

Swipe News is the second mode: one card at a time, a daily set of 20, and a Saved tab. The feed is `news-swipe/YYYY-MM-DD.json` in progress-sync (see that repo's CONTRACT.md). If today's file is missing, the page builds cards from `ai-news.json` and, when that is empty, from today's wiki insight in `mirror.json`. Skip, understood, and save stay on this phone under `mirror-swipe`, and sync to `news-swipe-state.json` with the same GitHub token as the brief.

Grok writes the brief. The page shows today's weather on one line, the sunlight note, and reads the brief aloud.

Mood, sleep, and the day's priorities are logged in the [journal](https://dong-xuyong.github.io/journal/).

CONTRACT.md is the writer spec for the brief. It does not describe the swipe feed.

Tests: `node tests/gh-sync-merge.test.mjs`, `node tests/core.test.mjs`, and `node tests/swipe-core.test.mjs`.
