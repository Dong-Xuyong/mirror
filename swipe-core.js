(function () {
  "use strict";

  var DAILY_GOAL = 20;
  var SUMMARY_MAX = 320;
  var TOPICS = {
    ai: { id: "ai", label: "AI/tech" },
    fitness: { id: "fitness", label: "Fitness" },
    academic: { id: "academic", label: "Thesis" }
  };
  var HOSTS = {
    "youtu.be": "YouTube",
    "youtube.com": "YouTube",
    "www.youtube.com": "YouTube",
    "m.youtube.com": "YouTube",
    "arxiv.org": "arXiv",
    "github.com": "GitHub",
    "huggingface.co": "Hugging Face",
    "openai.com": "OpenAI",
    "www.microsoft.com": "Microsoft",
    "microsoft.com": "Microsoft",
    "aws.amazon.com": "AWS",
    "www.databricks.com": "Databricks",
    "databricks.com": "Databricks",
    "langfuse.com": "Langfuse",
    "blog.google": "Google",
    "research.ibm.com": "IBM Research",
    "claude.com": "Anthropic",
    "www.anthropic.com": "Anthropic",
    "arize.com": "Arize",
    "docs.pinecone.io": "Pinecone",
    "www.pinecone.io": "Pinecone",
    "pinecone.io": "Pinecone"
  };

  function blankState() {
    return { app: "news-swipe", version: 1, updatedAt: "", days: {}, saved: [] };
  }

  function isTopic(value) {
    return value === "ai" || value === "fitness" || value === "academic";
  }

  function pad2(n) {
    return (n < 10 ? "0" : "") + n;
  }

  function itemId(url, headline) {
    var s = String(url || headline || "").trim().toLowerCase();
    var h = 5381;
    var i;
    for (i = 0; i < s.length; i++) {
      h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    }
    return "n" + h.toString(16);
  }

  function cleanSpace(text) {
    return String(text || "").replace(/\s+/g, " ").trim();
  }

  function isSentenceBreak(text, i) {
    var ch = text.charAt(i);
    var prev;
    if (ch !== "." && ch !== "!" && ch !== "?") return false;
    if (i + 1 < text.length && text.charAt(i + 1) !== " ") return false;
    if (i === 0) return false;
    prev = text.charAt(i - 1);
    if (prev >= "0" && prev <= "9") return false;
    return true;
  }

  function splitSentences(text) {
    var out = [];
    var buf = "";
    var i;
    for (i = 0; i < text.length; i++) {
      buf += text.charAt(i);
      if (isSentenceBreak(text, i)) {
        out.push(buf.trim());
        buf = "";
        if (text.charAt(i + 1) === " ") i += 1;
      }
    }
    if (buf.trim()) out.push(buf.trim());
    return out;
  }

  function truncateSummary(text, maxChars) {
    var limit = maxChars || SUMMARY_MAX;
    var clean = cleanSpace(text);
    var parts;
    var out = [];
    var i;
    var candidate;
    var joined;
    var cut;
    var sp;
    if (!clean) return "";
    if (clean.length <= limit) return clean;
    parts = splitSentences(clean);
    for (i = 0; i < parts.length; i++) {
      if (i >= 3) break;
      candidate = out.concat([parts[i]]).join(" ").trim();
      if (candidate.length > limit && out.length) break;
      out.push(parts[i]);
      if (out.join(" ").length >= limit) break;
    }
    joined = out.join(" ").trim() || clean;
    if (joined.length > limit) {
      cut = joined.slice(0, limit);
      sp = cut.lastIndexOf(" ");
      joined = (sp > 80 ? cut.slice(0, sp) : cut).replace(/[\s,;:]+$/, "") + "\u2026";
    } else if (joined.length < clean.length && !/[.!?…]/.test(joined.charAt(joined.length - 1))) {
      joined += "\u2026";
    }
    return joined;
  }

  function sourceFromUrl(url) {
    var host = "";
    var match;
    var label;
    if (typeof url !== "string") return "";
    match = url.match(/^https?:\/\/([^/?#]+)/i);
    if (!match) return "";
    host = match[1].toLowerCase();
    if (HOSTS[host]) return HOSTS[host];
    if (host.indexOf("www.") === 0) host = host.slice(4);
    label = host.split(".")[0] || host;
    if (!label) return host;
    return label.charAt(0).toUpperCase() + label.slice(1);
  }

  function classifyTopic(url, headline, summary, fallback) {
    var title = String(headline || "");
    var blob = (title + " " + String(summary || "")).toLowerCase();
    var link = String(url || "").toLowerCase();
    if (link.indexOf("arxiv.org") !== -1) return "academic";
    if (/\b(neurips|preprint|arxiv)\b/.test(blob)) return "academic";
    if (/\binformation systems?\b/.test(blob)) return "academic";
    if (/\brag\b/i.test(title)) return "academic";
    if (/\bretriev/i.test(title)) return "academic";
    if (/\b(genai|generative ai)\b/i.test(title) && /\b(thesis|paper|study|benchmark)\b/.test(blob)) return "academic";
    if (fallback === "fitness" || fallback === "academic" || fallback === "ai") return fallback;
    if (/\b(streetlifting|pull-ups?|hypertrophy|zone 2)\b/i.test(title)) return "fitness";
    return "ai";
  }

  function lisbonNoon(dayKey) {
    var utc;
    var parts;
    var hour = 0;
    var minute = 0;
    var mins;
    var sign;
    var abs;
    var i;
    if (typeof dayKey !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dayKey)) return "";
    utc = new Date(dayKey + "T12:00:00Z");
    if (isNaN(utc.getTime())) return "";
    parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Europe/Lisbon",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    }).formatToParts(utc);
    for (i = 0; i < parts.length; i++) {
      if (parts[i].type === "hour") hour = Number(parts[i].value);
      if (parts[i].type === "minute") minute = Number(parts[i].value);
    }
    mins = hour * 60 + minute - 12 * 60;
    if (mins > 18 * 60) mins -= 24 * 60;
    if (mins < -18 * 60) mins += 24 * 60;
    sign = mins >= 0 ? "+" : "-";
    abs = Math.abs(mins);
    return dayKey + "T12:00:00" + sign + pad2(Math.floor(abs / 60)) + ":" + pad2(abs % 60);
  }

  function safeHttp(url) {
    if (typeof url !== "string") return "";
    if (/^https?:\/\//i.test(url)) return url;
    return "";
  }

  function asItem(raw, dayKey, fallbackTopic) {
    var url;
    var headline;
    var summary;
    var topic;
    var published;
    var source;
    if (!raw || typeof raw !== "object") return null;
    url = safeHttp(raw.url);
    headline = cleanSpace(raw.headline || raw.title || "");
    if (!url || !headline) return null;
    summary = typeof raw.summary === "string" ? raw.summary : "";
    topic = isTopic(raw.topic) ? raw.topic : classifyTopic(url, headline, summary, fallbackTopic);
    published = typeof raw.publishedAt === "string" && raw.publishedAt ? raw.publishedAt : lisbonNoon(dayKey);
    source = typeof raw.source === "string" && raw.source.trim() ? raw.source.trim() : sourceFromUrl(url);
    return {
      id: typeof raw.id === "string" && raw.id ? raw.id : itemId(url, headline),
      headline: headline,
      summary: truncateSummary(summary),
      source: source,
      url: url,
      publishedAt: published,
      topic: topic
    };
  }

  function pushUnique(list, seen, item) {
    if (!item || seen[item.id]) return;
    seen[item.id] = true;
    list.push(item);
  }

  function fromDays(doc, today, fallbackTopic, limit) {
    var list = [];
    var seen = Object.create(null);
    var days;
    var keys;
    var i;
    var j;
    var body;
    var rawItems;
    var cap = limit || DAILY_GOAL;
    if (!doc || typeof doc !== "object") return list;
    days = doc.days;
    if (days && typeof days === "object") {
      keys = Object.keys(days).filter(function (key) {
        return /^\d{4}-\d{2}-\d{2}$/.test(key) && key <= today;
      }).sort().reverse();
      for (i = 0; i < keys.length && list.length < cap; i++) {
        body = days[keys[i]];
        rawItems = body && Array.isArray(body.items) ? body.items : [];
        for (j = 0; j < rawItems.length && list.length < cap; j++) {
          pushUnique(list, seen, asItem(rawItems[j], keys[i], fallbackTopic));
        }
      }
      return list;
    }
    if (Array.isArray(doc.items)) {
      for (j = 0; j < doc.items.length && list.length < cap; j++) {
        pushUnique(list, seen, asItem(doc.items[j], today, fallbackTopic));
      }
    }
    return list;
  }

  function insightCard(day, dayKey) {
    var insight;
    var slug;
    var url;
    var title;
    var why;
    if (!day || typeof day !== "object" || !day.insight || typeof day.insight !== "object") return null;
    insight = day.insight;
    title = cleanSpace(insight.title || "");
    slug = typeof insight.slug === "string" ? insight.slug.trim() : "";
    if (!title || !slug) return null;
    url = "https://dong-xuyong.github.io/wiki-insights/#" + encodeURIComponent(slug);
    why = typeof insight.why === "string" ? insight.why : "";
    return {
      id: itemId(url, title),
      headline: title,
      summary: truncateSummary(why),
      source: "Wiki",
      url: url,
      publishedAt: lisbonNoon(dayKey),
      topic: "academic"
    };
  }

  function normalizeFeed(doc) {
    var items = [];
    var seen = Object.create(null);
    var i;
    var item;
    if (!doc || typeof doc !== "object" || !Array.isArray(doc.items)) {
      return { version: 1, date: "", generatedAt: "", goal: DAILY_GOAL, items: [] };
    }
    for (i = 0; i < doc.items.length; i++) {
      item = asItem(doc.items[i], typeof doc.date === "string" ? doc.date : "", null);
      pushUnique(items, seen, item);
    }
    return {
      version: 1,
      date: typeof doc.date === "string" ? doc.date : "",
      generatedAt: typeof doc.generatedAt === "string" ? doc.generatedAt : "",
      goal: DAILY_GOAL,
      items: items
    };
  }

  function isTodayFeed(doc, today) {
    return !!(doc && doc.date === today && Array.isArray(doc.items) && doc.items.length);
  }

  function selectFeed(opts) {
    var today = opts && opts.today;
    var items;
    var card;
    var feed;
    if (isTodayFeed(opts && opts.dated, today)) {
      return { feed: normalizeFeed(opts.dated), source: "news-swipe" };
    }
    if (isTodayFeed(opts && opts.latest, today)) {
      return { feed: normalizeFeed(opts.latest), source: "latest" };
    }
    items = fromDays(opts && opts.aiNews, today, null, DAILY_GOAL);
    card = insightCard(opts && opts.mirrorDay, today);
    if (card && items.length < DAILY_GOAL && !items.some(function (item) { return item.id === card.id; })) {
      items.push(card);
    }
    feed = {
      version: 1,
      date: today || "",
      generatedAt: "",
      goal: DAILY_GOAL,
      items: items
    };
    return { feed: feed, source: items.length ? "fallback" : "empty" };
  }

  function filterItems(items, topic) {
    if (!topic || topic === "all") return (items || []).slice();
    return (items || []).filter(function (item) { return item.topic === topic; });
  }

  function dayRecord(state, day) {
    var rec = state && state.days && state.days[day];
    if (!rec || typeof rec !== "object") return { updatedAt: "", extended: false, actions: {} };
    return {
      updatedAt: typeof rec.updatedAt === "string" ? rec.updatedAt : "",
      extended: !!rec.extended,
      actions: rec.actions && typeof rec.actions === "object" ? rec.actions : {}
    };
  }

  function session(items, actions, extended) {
    var list = items || [];
    var goal = Math.min(DAILY_GOAL, list.length);
    var windowItems = extended ? list : list.slice(0, goal);
    var done = 0;
    var next = null;
    var i;
    var act;
    var remainingExtras = 0;
    var total = windowItems.length;
    for (i = 0; i < windowItems.length; i++) {
      act = actions && actions[windowItems[i].id];
      if (act && act.action) done += 1;
      else if (!next) next = windowItems[i];
    }
    for (i = goal; i < list.length; i++) {
      act = actions && actions[list[i].id];
      if (!act || !act.action) remainingExtras += 1;
    }
    return {
      goal: goal,
      done: done,
      total: total,
      complete: total > 0 && !next,
      next: next,
      canStudyMore: !extended && remainingExtras > 0 && goal > 0 && done >= goal,
      label: "Today \u00b7 " + done + " / " + (total || DAILY_GOAL)
    };
  }

  function cloneState(state) {
    var blank = blankState();
    var copy;
    try {
      copy = JSON.parse(JSON.stringify(state || blank));
    } catch (err) {
      return blank;
    }
    if (!copy || typeof copy !== "object") return blank;
    if (!copy.days || typeof copy.days !== "object") copy.days = {};
    if (!Array.isArray(copy.saved)) copy.saved = [];
    copy.app = "news-swipe";
    copy.version = 1;
    return copy;
  }

  function applyAction(state, day, item, action, at) {
    var next = cloneState(state);
    var rec;
    var saved;
    var i;
    if (!day || !item || !item.id) return next;
    if (action !== "skip" && action !== "understood" && action !== "save") return next;
    rec = dayRecord(next, day);
    rec.actions[item.id] = { action: action, at: at, updatedAt: at };
    rec.updatedAt = at;
    next.days[day] = rec;
    next.updatedAt = at;
    if (action === "save") {
      saved = {
        id: item.id,
        headline: item.headline,
        summary: item.summary,
        source: item.source,
        url: item.url,
        publishedAt: item.publishedAt,
        topic: item.topic,
        savedAt: at,
        updatedAt: at
      };
      for (i = 0; i < next.saved.length; i++) {
        if (next.saved[i] && next.saved[i].id === item.id) {
          next.saved[i] = saved;
          return next;
        }
      }
      next.saved.push(saved);
    }
    return next;
  }

  function extendDay(state, day, at) {
    var next = cloneState(state);
    var rec = dayRecord(next, day);
    rec.extended = true;
    rec.updatedAt = at || rec.updatedAt;
    next.days[day] = rec;
    if (at) next.updatedAt = at;
    return next;
  }

  function newer(a, b) {
    if (!a) return b || "";
    if (!b) return a;
    return String(b) > String(a) ? b : a;
  }

  function mergeActions(local, remote) {
    var out = {};
    var names = Object.keys(local || {}).concat(Object.keys(remote || {}));
    var seen = Object.create(null);
    var i;
    var key;
    var left;
    var right;
    for (i = 0; i < names.length; i++) {
      key = names[i];
      if (seen[key]) continue;
      seen[key] = true;
      left = local && local[key];
      right = remote && remote[key];
      if (left && right) {
        out[key] = String(right.at || "") > String(left.at || "") ? right : left;
      } else {
        out[key] = left || right;
      }
    }
    return out;
  }

  function mergeSaved(local, remote) {
    var map = Object.create(null);
    var order = [];
    function take(item) {
      if (!item || item.id == null) return;
      var key = String(item.id);
      var prev = map[key];
      if (!prev) {
        map[key] = item;
        order.push(key);
        return;
      }
      if (String(item.updatedAt || item.savedAt || "") > String(prev.updatedAt || prev.savedAt || "")) {
        map[key] = item;
      }
    }
    (local || []).forEach(take);
    (remote || []).forEach(take);
    return order.map(function (key) { return map[key]; });
  }

  function mergeState(local, remote) {
    var left = cloneState(local);
    var right = remote && typeof remote === "object" ? remote : {};
    var days = {};
    var names;
    var seen;
    var i;
    var key;
    var a;
    var b;
    if (right.app && right.app !== "news-swipe") return left;
    names = Object.keys(left.days).concat(Object.keys(right.days || {}));
    seen = Object.create(null);
    for (i = 0; i < names.length; i++) {
      key = names[i];
      if (seen[key]) continue;
      seen[key] = true;
      a = dayRecord(left, key);
      b = dayRecord({ days: right.days || {} }, key);
      days[key] = {
        updatedAt: newer(a.updatedAt, b.updatedAt),
        extended: !!(a.extended || b.extended),
        actions: mergeActions(a.actions, b.actions)
      };
    }
    return {
      app: "news-swipe",
      version: 1,
      updatedAt: newer(left.updatedAt, right.updatedAt || ""),
      days: days,
      saved: mergeSaved(left.saved, right.saved)
    };
  }

  function savedItems(state) {
    return ((state && state.saved) || []).slice().sort(function (a, b) {
      var left = String(a && (a.savedAt || a.updatedAt) || "");
      var right = String(b && (b.savedAt || b.updatedAt) || "");
      if (left === right) return 0;
      return left < right ? 1 : -1;
    });
  }

  function relativeTime(iso, now) {
    var then = Date.parse(iso);
    var delta;
    var mins;
    var hours;
    var days;
    var when;
    var months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    if (!Number.isFinite(then)) return "";
    delta = (now instanceof Date ? now.getTime() : Date.parse(now)) - then;
    mins = Math.round(delta / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return mins + "m ago";
    hours = Math.round(mins / 60);
    if (hours < 24) return hours + "h ago";
    days = Math.round(hours / 24);
    if (days < 7) return days + "d ago";
    when = new Date(then);
    return when.getDate() + " " + months[when.getMonth()];
  }

  function gestureAction(dx, dy, threshold) {
    var limit = threshold || 72;
    if (Math.abs(dx) < limit && Math.abs(dy) < limit) return null;
    if (dy < -limit && Math.abs(dy) > Math.abs(dx)) return "save";
    if (dx <= -limit && Math.abs(dx) >= Math.abs(dy)) return "skip";
    if (dx >= limit && Math.abs(dx) >= Math.abs(dy)) return "understood";
    return null;
  }

  var api = {
    DAILY_GOAL: DAILY_GOAL,
    SUMMARY_MAX: SUMMARY_MAX,
    TOPICS: TOPICS,
    blankState: blankState,
    itemId: itemId,
    truncateSummary: truncateSummary,
    sourceFromUrl: sourceFromUrl,
    classifyTopic: classifyTopic,
    lisbonNoon: lisbonNoon,
    asItem: asItem,
    fromDays: fromDays,
    insightCard: insightCard,
    normalizeFeed: normalizeFeed,
    selectFeed: selectFeed,
    filterItems: filterItems,
    dayRecord: dayRecord,
    session: session,
    applyAction: applyAction,
    extendDay: extendDay,
    mergeState: mergeState,
    savedItems: savedItems,
    relativeTime: relativeTime,
    gestureAction: gestureAction,
    cloneState: cloneState
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.MirrorSwipe = api;
})();
