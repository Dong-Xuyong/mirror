(function () {
  "use strict";

  if (!window.MirrorSwipe) throw new Error("MirrorSwipe is not loaded");
  if (!window.MirrorCore || typeof MirrorCore.lisbonToday !== "function") {
    throw new Error("MirrorCore is not loaded");
  }

  var STATE_KEY = "mirror-swipe";
  var STATE_APP = "news-swipe-state";
  var VIEW_KEY = "mirror-view-mode";
  var RING = 2 * Math.PI * 46;
  var TAG_ORDER = ["all", "genai-rag", "tech", "career", "academic", "fitness", "wiki"];

  var ICON_BOOKMARK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>';
  var ICON_BOOKMARK_FILL = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>';
  var ICON_CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>';

  var els = {
    title: must("app-title"),
    brief: must("panel-brief"),
    swipe: must("panel-swipe"),
    saved: must("panel-saved"),
    tabs: {
      brief: must("tab-brief"),
      swipe: must("tab-swipe"),
      saved: must("tab-saved")
    },
    newsBadge: must("tab-news-badge"),
    savedBadge: must("tab-saved-badge"),
    // Brief digest & wiki spotlight
    digestCount: must("digest-count"),
    digestList: must("digest-list"),
    digestEmpty: must("digest-empty"),
    digestOpenAll: must("digest-open-all"),
    digestCtaSwipe: must("digest-cta-swipe"),
    digestCtaList: must("digest-cta-list"),
    wikiSpot: must("brief-wiki"),
    wikiTitle: must("wiki-title"),
    wikiBody: must("wiki-body"),
    wikiLink: must("wiki-link"),
    wikiShuffle: must("wiki-shuffle"),
    wikiSave: must("wiki-save"),
    // News triage & swipe
    live: must("swipe-live"),
    ringWrap: must("swipe-ring-wrap"),
    ring: must("swipe-ring"),
    count: must("swipe-count"),
    today: must("swipe-today"),
    fresh: must("swipe-fresh"),
    bar: must("swipe-bar"),
    fill: must("swipe-fill"),
    sync: must("swipe-sync"),
    viewCards: must("view-cards"),
    viewList: must("view-list"),
    topicChips: must("topic-chips"),
    notice: must("swipe-notice"),
    noticeText: must("swipe-notice-text"),
    noticeConnect: must("swipe-notice-connect"),
    status: must("swipe-status"),
    deckWrap: must("swipe-deck-wrap"),
    peek: must("swipe-peek"),
    peekTopic: must("swipe-peek-topic"),
    peekHeadline: must("swipe-peek-headline"),
    card: must("swipe-card"),
    gesture: must("swipe-gesture"),
    topic: must("swipe-topic"),
    readTime: must("swipe-read-time"),
    headline: must("swipe-headline"),
    summary: must("swipe-summary"),
    expand: must("swipe-expand"),
    whyBox: must("swipe-why"),
    whyText: must("swipe-why-text"),
    sourceMeta: must("swipe-source-meta"),
    link: must("swipe-link"),
    actions: must("swipe-actions"),
    footerRow: must("swipe-footer-row"),
    legend: must("swipe-legend"),
    undoBtn: must("swipe-undo"),
    listWrap: must("swipe-list-wrap"),
    listToolbar: must("list-toolbar"),
    listCount: must("list-count"),
    listMarkAll: must("list-mark-all"),
    newsList: must("swipe-list"),
    triagedSection: must("triaged-section"),
    triagedToggle: must("triaged-toggle"),
    triagedToggleLabel: must("triaged-toggle-label"),
    triagedList: must("triaged-list"),
    done: must("swipe-done"),
    doneTitle: must("swipe-done-title"),
    doneText: must("swipe-done-text"),
    doneStats: must("swipe-done-stats"),
    more: must("swipe-more"),
    openSaved: must("swipe-open-saved"),
    browseWiki: must("swipe-browse-wiki"),
    reviewCleared: must("swipe-review-cleared"),
    skip: must("swipe-skip"),
    save: must("swipe-save"),
    understood: must("swipe-understood"),
    // Saved
    savedCountLabel: must("saved-count-label"),
    savedChips: must("saved-chips"),
    savedList: must("saved-list"),
    savedEmpty: must("saved-empty"),
    savedGoNews: must("saved-go-news"),
    // Toast
    toast: must("mirror-toast"),
    toastText: must("toast-text"),
    toastUndo: must("toast-undo")
  };

  var state = readLocal();
  var today = MirrorCore.lisbonToday(new Date());
  var feed = { items: [] };
  var source = "empty";
  var wikiPool = null;
  var wikiCards = [];
  var wikiOffset = 0;
  var lastParts = { dated: null, latest: null, aiNews: null };
  var topic = "all";
  var savedFilter = "all";
  var viewMode = readViewMode();
  var showTriaged = false;
  var currentItem = null;
  var summaryExpanded = false;
  var busy = false;
  var drag = null;
  var suppressClick = false;
  var saveTimer = null;
  var toastTimer = null;
  var pushing = false;
  var queued = false;
  var mode = "brief";
  var lastUndo = null;
  var removedSavedIds = Object.create(null);
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function must(id) {
    var el = document.getElementById(id);
    if (!el) throw new Error("missing #" + id);
    return el;
  }

  function node(tag, className, text) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    if (text != null) el.textContent = text;
    return el;
  }

  function readViewMode() {
    try {
      var v = localStorage.getItem(VIEW_KEY);
      if (v === "cards" || v === "list") return v;
    } catch (err) {}
    return "cards";
  }

  function persistViewMode(next) {
    viewMode = next;
    try { localStorage.setItem(VIEW_KEY, next); } catch (err) {}
  }

  function readConfig() {
    try {
      var cfg = JSON.parse(localStorage.getItem("dong-gh-sync") || "null");
      if (cfg && cfg.token) return cfg;
    } catch (err) {}
    return null;
  }

  function fromBase64(b64) {
    return decodeURIComponent(escape(atob(String(b64).replace(/\s/g, ""))));
  }

  function readLocal() {
    try {
      return MirrorSwipe.mergeState(MirrorSwipe.blankState(), JSON.parse(localStorage.getItem(STATE_KEY) || "null"));
    } catch (err) {
      return MirrorSwipe.blankState();
    }
  }

  function persistLocal() {
    try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch (err) {}
  }

  function mirrorDay(day) {
    try {
      var data = JSON.parse(localStorage.getItem("mirror-brief") || "null");
      return data && data.days ? data.days[day] : null;
    } catch (err) {
      return null;
    }
  }

  function readPrivateJson(path) {
    var cfg = readConfig();
    var repo;
    if (!cfg) return Promise.resolve(null);
    repo = cfg.repo || "Dong-Xuyong/progress-sync";
    return fetch("https://api.github.com/repos/" + repo + "/contents/" + path, {
      method: "GET",
      cache: "no-store",
      headers: {
        Authorization: "Bearer " + cfg.token,
        Accept: "application/vnd.github+json"
      }
    }).then(function (res) {
      if (res.status === 404) return null;
      if (res.status === 401) {
        try { localStorage.removeItem("dong-gh-sync"); } catch (err) {}
        throw new Error("GitHub token rejected; you will be asked for a new one");
      }
      if (!res.ok) throw new Error("GitHub error " + res.status);
      return res.json();
    }).then(function (file) {
      if (!file || !file.content) return null;
      return JSON.parse(fromBase64(file.content));
    });
  }

  function tagInfo(id) {
    if (id === "tech") return MirrorSwipe.DISPLAY_TAGS.ai;
    if (id === "all") return { id: "all", label: "All" };
    return MirrorSwipe.DISPLAY_TAGS[id] || MirrorSwipe.DISPLAY_TAGS.ai;
  }

  function pillClass(tagId) {
    var key = tagId === "tech" ? "ai" : tagId;
    return "ui-chip tag-" + (key || "ai");
  }

  function isItemSaved(id) {
    return (state.saved || []).some(function (s) { return s && s.id === id; });
  }

  function activePoolItems() {
    if (topic === "wiki" && source !== "wiki-pool" && wikiCards.length) {
      return wikiCards.slice();
    }
    return feed.items || [];
  }

  function filteredItems() {
    if (topic === "wiki" && source !== "wiki-pool" && wikiCards.length) {
      return wikiCards.slice();
    }
    return MirrorSwipe.filterItems(feed.items, topic);
  }

  function currentSession() {
    var rec = MirrorSwipe.dayRecord(state, today);
    return MirrorSwipe.session(filteredItems(), rec.actions, rec.extended);
  }

  function allSessionStats() {
    var rec = MirrorSwipe.dayRecord(state, today);
    return MirrorSwipe.sessionStats(feed.items, rec.actions, today);
  }

  function paintRing(done, total) {
    var ratio = total ? Math.min(1, done / total) : 0;
    els.ring.style.strokeDasharray = String(RING);
    els.ring.style.strokeDashoffset = String(RING * (1 - ratio));
  }

  function paintGesture(action) {
    els.card.classList.toggle("is-skip", action === "skip");
    els.card.classList.toggle("is-understood", action === "understood");
    els.card.classList.toggle("is-save", action === "save");
    if (!action) {
      els.gesture.textContent = "";
      els.gesture.classList.remove("is-on");
      return;
    }
    els.gesture.textContent = action === "skip" ? "Dismiss" : action === "save" ? "Save" : "Got it";
    els.gesture.classList.add("is-on");
  }

  function showStatus(text) {
    els.status.hidden = !text;
    els.status.textContent = text || "";
  }

  function showToast(text, undoHandler) {
    clearTimeout(toastTimer);
    els.toastText.textContent = text;
    if (undoHandler) {
      lastUndo = undoHandler;
      els.toastUndo.hidden = false;
      els.undoBtn.hidden = false;
    } else {
      els.toastUndo.hidden = true;
    }
    els.toast.hidden = false;
    toastTimer = setTimeout(function () {
      els.toast.hidden = true;
    }, 4500);
  }

  function runUndo() {
    var fn = lastUndo;
    if (!fn) return;
    lastUndo = null;
    els.toast.hidden = true;
    els.undoBtn.hidden = true;
    fn();
    persistLocal();
    schedulePush();
    render();
    els.live.textContent = "Action undone.";
  }

  function renderBadges() {
    var stats = allSessionStats();
    var savedCount = MirrorSwipe.savedItems(state).length;
    if (stats.remaining > 0) {
      els.newsBadge.textContent = String(stats.remaining);
      els.newsBadge.hidden = false;
    } else {
      els.newsBadge.hidden = true;
    }
    if (savedCount > 0) {
      els.savedBadge.textContent = String(savedCount);
      els.savedBadge.hidden = false;
    } else {
      els.savedBadge.hidden = true;
    }
  }

  function renderBriefDigest() {
    var rec = MirrorSwipe.dayRecord(state, today);
    var stats = allSessionStats();
    var top = MirrorSwipe.topHeadlines(feed.items, rec.actions, 3, today);
    els.digestList.textContent = "";

    if (!feed.items.length) {
      els.digestCount.textContent = source === "loading" ? "Loading" : "0 items";
      els.digestEmpty.hidden = false;
      els.digestEmpty.textContent = source === "loading"
        ? "Loading today's headlines\u2026"
        : "Connect GitHub to sync today's news feed, or explore Wiki concepts below.";
      els.digestCtaSwipe.textContent = "Open News";
      return;
    }

    if (stats.remaining === 0) {
      els.digestCount.textContent = "Caught up";
      els.digestEmpty.hidden = false;
      els.digestEmpty.textContent = "You've triaged all " + stats.total + " items today (" + stats.saved + " saved).";
      els.digestCtaSwipe.textContent = "Review Saved";
      return;
    }

    els.digestCount.textContent = stats.remaining + " left";
    els.digestEmpty.hidden = true;
    els.digestCtaSwipe.textContent = "Swipe " + stats.remaining + " remaining \u2192";

    top.forEach(function (item) {
      var row = node("article", "digest-item");
      var body = node("div", "digest-item-body");
      var meta = node("div", "digest-meta");
      var tag = MirrorSwipe.displayTag(item);
      var rt = MirrorSwipe.readingTime(item);
      var rel = MirrorSwipe.relativeTime(item.publishedAt, new Date());
      var link = node("a", "digest-headline", item.headline);
      var actions = node("div", "digest-item-actions");
      var saveBtn = node("button", "icon-btn" + (isItemSaved(item.id) ? " is-saved" : ""));
      var doneBtn = node("button", "icon-btn");

      meta.appendChild(node("span", pillClass(tag), tagInfo(tag).label));
      meta.appendChild(node("span", null, item.source + (rel ? " \u00b7 " + rel : "") + " \u00b7 " + rt.label));
      link.href = item.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";

      body.appendChild(meta);
      body.appendChild(link);

      saveBtn.type = "button";
      saveBtn.setAttribute("aria-label", "Save " + item.headline);
      saveBtn.innerHTML = isItemSaved(item.id) ? ICON_BOOKMARK_FILL : ICON_BOOKMARK;
      saveBtn.addEventListener("click", function () {
        triageItem(item, "save", false);
      });

      doneBtn.type = "button";
      doneBtn.setAttribute("aria-label", "Mark read " + item.headline);
      doneBtn.innerHTML = ICON_CHECK;
      doneBtn.addEventListener("click", function () {
        triageItem(item, "understood", false);
      });

      actions.appendChild(saveBtn);
      actions.appendChild(doneBtn);
      row.appendChild(body);
      row.appendChild(actions);
      els.digestList.appendChild(row);
    });
  }

  function currentSpotlightConcept() {
    var mDay = mirrorDay(today);
    if (wikiOffset === 0 && mDay && mDay.insight && mDay.insight.title && mDay.insight.slug) {
      return MirrorSwipe.insightCard(mDay, today);
    }
    if (!wikiPool) return null;
    var picks = MirrorSwipe.wikiCardsFromPool(wikiPool, today, 1, wikiOffset);
    return picks[0] || null;
  }

  function renderWikiSpot() {
    var item = currentSpotlightConcept();
    if (!item) {
      els.wikiSpot.hidden = true;
      return;
    }
    els.wikiSpot.hidden = false;
    els.wikiTitle.textContent = item.headline;
    els.wikiBody.textContent = item.summary;
    els.wikiLink.href = item.url;
    els.wikiSave.textContent = isItemSaved(item.id) ? "Saved" : "Save";
  }

  function renderTopicChips() {
    var rec = MirrorSwipe.dayRecord(state, today);
    var counts = MirrorSwipe.tagCounts(feed.items, rec.actions);
    var wikiUnread = 0;
    var i;

    if (source !== "wiki-pool" && wikiCards.length) {
      for (i = 0; i < wikiCards.length; i++) {
        if (!(rec.actions && rec.actions[wikiCards[i].id] && rec.actions[wikiCards[i].id].action)) {
          wikiUnread += 1;
        }
      }
      counts.wiki = { total: wikiCards.length, unread: wikiUnread };
    }

    if (topic !== "all" && (!counts[topic] || counts[topic].total === 0)) {
      topic = "all";
    }

    els.topicChips.textContent = "";
    TAG_ORDER.forEach(function (id) {
      var info = counts[id];
      if (id !== "all" && (!info || info.total === 0)) return;
      var btn = node("button", "chip" + (topic === id ? " is-active" : ""));
      var countSpan = node("span", "chip-count", String(info ? info.unread : 0));
      btn.type = "button";
      btn.setAttribute("data-topic", id);
      btn.setAttribute("aria-pressed", topic === id ? "true" : "false");
      btn.appendChild(document.createTextNode(tagInfo(id).label));
      if (info && info.total > 0) btn.appendChild(countSpan);
      btn.addEventListener("click", function () {
        topic = id;
        summaryExpanded = false;
        render();
      });
      els.topicChips.appendChild(btn);
    });
  }

  function renderNotice() {
    var hasCfg = !!readConfig();
    if (!hasCfg && source === "wiki-pool") {
      els.notice.hidden = false;
      els.noticeText.textContent = "Showing daily Wiki concepts. Connect GitHub for your synced News feed.";
      els.noticeConnect.hidden = false;
      return;
    }
    if (source === "recent" && feed.date) {
      els.notice.hidden = false;
      els.noticeText.textContent = "Showing latest synced set (" + feed.date + ").";
      els.noticeConnect.hidden = true;
      return;
    }
    els.notice.hidden = true;
  }

  function renderCard(item, peekItem) {
    var time = MirrorSwipe.relativeTime(item.publishedAt, new Date());
    var tag = MirrorSwipe.displayTag(item);
    var rt = MirrorSwipe.readingTime(item);
    var fresh = MirrorSwipe.isFreshToday(item, today);
    var isLong = (item.summary || "").length > 210;

    currentItem = item;
    els.card.hidden = false;
    els.actions.hidden = false;
    els.footerRow.hidden = false;
    els.done.hidden = true;
    showStatus("");

    if (peekItem) {
      var peekTag = MirrorSwipe.displayTag(peekItem);
      els.peek.hidden = false;
      els.peekTopic.className = pillClass(peekTag);
      els.peekTopic.textContent = tagInfo(peekTag).label;
      els.peekHeadline.textContent = peekItem.headline;
    } else {
      els.peek.hidden = true;
    }

    els.topic.className = pillClass(tag);
    els.topic.textContent = tagInfo(tag).label + (fresh ? " \u00b7 New" : "");
    els.readTime.textContent = rt.label;
    els.headline.textContent = item.headline;
    els.summary.textContent = item.summary || "";
    els.summary.classList.toggle("is-clamped", isLong && !summaryExpanded);
    els.expand.hidden = !isLong;
    els.expand.textContent = summaryExpanded ? "Show less" : "Read more";

    if (item.why) {
      els.whyBox.hidden = false;
      els.whyText.textContent = item.why;
    } else {
      els.whyBox.hidden = true;
      els.whyText.textContent = "";
    }

    els.sourceMeta.textContent = item.source + (time ? " \u00b7 " + time : "");
    els.link.href = item.url;
    els.link.textContent = "Read source \u2197";
    els.card.setAttribute("aria-label", tagInfo(tag).label + ". " + item.headline);
    els.undoBtn.hidden = !lastUndo;
  }

  function buildListRow(item, actionObj) {
    var tag = MirrorSwipe.displayTag(item);
    var rt = MirrorSwipe.readingTime(item);
    var rel = MirrorSwipe.relativeTime(item.publishedAt, new Date());
    var fresh = MirrorSwipe.isFreshToday(item, today);
    var saved = isItemSaved(item.id);
    var article = node("article", "ui-card news-row" + (actionObj ? " is-triaged" : ""));
    var top = node("div", "news-row-top");
    var tags = node("div", "news-row-tags");
    var heading = node("h3", "news-row-headline");
    var link = node("a", null, item.headline);
    var foot = node("div", "news-row-foot");
    var meta = node("span", "swipe-source meta-num", item.source + (rel ? " \u00b7 " + rel : ""));
    var acts = node("div", "news-row-actions");

    tags.appendChild(node("span", pillClass(tag), tagInfo(tag).label));
    if (fresh && !actionObj) tags.appendChild(node("span", "ui-chip ui-chip--fresh", "New"));
    if (actionObj) {
      tags.appendChild(node("span", "ui-chip ui-chip--subtle", actionObj.action === "save" ? "Saved" : actionObj.action === "skip" ? "Dismissed" : "Read"));
    }
    top.appendChild(tags);
    top.appendChild(node("span", "read-time meta-num", rt.label));
    article.appendChild(top);

    link.href = item.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    heading.appendChild(link);
    article.appendChild(heading);

    if (item.summary) {
      article.appendChild(node("p", "news-row-summary", item.summary));
    }
    if (item.why) {
      var why = node("div", "why-box");
      why.appendChild(node("span", "why-label", "Why it matters"));
      why.appendChild(node("p", "why-text", item.why));
      article.appendChild(why);
    }

    var saveBtn = node("button", "ui-btn ui-btn-ghost row-btn", saved ? "Saved" : "Save");
    saveBtn.type = "button";
    if (saved) saveBtn.style.borderColor = "var(--accent-primary)";
    saveBtn.addEventListener("click", function () {
      if (saved) {
        unsaveWithUndo(item);
      } else {
        triageItem(item, "save", false);
      }
    });
    acts.appendChild(saveBtn);

    if (!actionObj) {
      var doneBtn = node("button", "ui-btn row-btn", "Got it");
      doneBtn.type = "button";
      doneBtn.addEventListener("click", function () {
        triageItem(item, "understood", false);
      });
      acts.appendChild(doneBtn);
    } else {
      var restoreBtn = node("button", "ui-btn ui-btn-ghost row-btn", "Restore");
      restoreBtn.type = "button";
      restoreBtn.addEventListener("click", function () {
        restoreItem(item);
      });
      acts.appendChild(restoreBtn);
    }

    foot.appendChild(meta);
    foot.appendChild(acts);
    article.appendChild(foot);
    return article;
  }

  function renderList(items, rec) {
    var unread = [];
    var triaged = [];
    var i;
    var act;
    for (i = 0; i < items.length; i++) {
      act = rec.actions && rec.actions[items[i].id];
      if (act && act.action) triaged.push({ item: items[i], act: act });
      else unread.push(items[i]);
    }

    els.newsList.textContent = "";
    els.triagedList.textContent = "";

    els.listToolbar.hidden = unread.length === 0;
    els.listCount.textContent = unread.length + " unread";
    els.listMarkAll.hidden = unread.length < 2;

    unread.forEach(function (item) {
      els.newsList.appendChild(buildListRow(item, null));
    });

    if (triaged.length > 0) {
      els.triagedSection.hidden = false;
      els.triagedToggleLabel.textContent = (showTriaged ? "Hide cleared today (" : "Show cleared today (") + triaged.length + ")";
      els.triagedToggle.setAttribute("aria-expanded", showTriaged ? "true" : "false");
      els.triagedList.hidden = !showTriaged;
      if (showTriaged) {
        triaged.forEach(function (entry) {
          els.triagedList.appendChild(buildListRow(entry.item, entry.act));
        });
      }
    } else {
      els.triagedSection.hidden = true;
    }

    return unread.length === 0 && items.length > 0;
  }

  function renderDone(view, stats) {
    els.done.hidden = false;
    els.doneTitle.textContent = topic === "all" ? "You're all caught up" : "All caught up in " + tagInfo(topic).label;
    els.doneText.textContent = view.canStudyMore
      ? "You cleared today's " + view.total + "-card set. Extra items are ready if you want more."
      : "Clean slate for today. Everything important is safely in Saved.";
    els.doneStats.textContent = "";
    els.doneStats.appendChild(node("span", "ui-chip ui-chip--subtle", stats.understood + " read"));
    els.doneStats.appendChild(node("span", "ui-chip tag-genai-rag", stats.saved + " saved"));
    els.doneStats.appendChild(node("span", "ui-chip ui-chip--subtle", stats.skipped + " dismissed"));

    var savedCount = MirrorSwipe.savedItems(state).length;
    els.openSaved.textContent = savedCount ? "Review Saved (" + savedCount + ")" : "Saved";
    els.more.hidden = !view.canStudyMore;
    els.browseWiki.hidden = topic === "wiki" || source === "wiki-pool" || !wikiCards.length;
  }

  function render() {
    var items = filteredItems();
    var rec = MirrorSwipe.dayRecord(state, today);
    var view = currentSession();
    var stats = MirrorSwipe.sessionStats(items, rec.actions, today);
    var total = view.total || MirrorSwipe.DAILY_GOAL;
    var noun = topic === "all" ? "cards" : tagInfo(topic).label + " cards";

    renderBadges();
    renderBriefDigest();
    renderWikiSpot();
    renderTopicChips();
    renderNotice();

    els.viewCards.classList.toggle("is-active", viewMode === "cards");
    els.viewCards.setAttribute("aria-pressed", viewMode === "cards" ? "true" : "false");
    els.viewList.classList.toggle("is-active", viewMode === "list");
    els.viewList.setAttribute("aria-pressed", viewMode === "list" ? "true" : "false");

    els.today.textContent = view.remaining > 0
      ? view.remaining + " left \u00b7 " + view.done + " done"
      : view.total > 0 ? "Caught up \u00b7 " + view.done + "/" + view.total : view.label;
    els.count.textContent = view.done + "/" + (view.total || 0);
    els.bar.setAttribute("aria-valuemax", String(total));
    els.bar.setAttribute("aria-valuenow", String(view.done));
    els.fill.style.width = (view.total ? (100 * view.done / view.total) : 0) + "%";
    els.ringWrap.setAttribute("aria-label", view.done + " of " + (view.total || 0) + " " + noun + " today");
    paintRing(view.done, view.total);

    if (stats.freshUnread > 0) {
      els.fresh.textContent = stats.freshUnread + " new today";
      els.fresh.hidden = false;
    } else {
      els.fresh.hidden = true;
    }

    if (!activePoolItems().length) {
      currentItem = null;
      els.deckWrap.hidden = true;
      els.listWrap.hidden = true;
      els.done.hidden = true;
      if (source === "loading") showStatus("Loading today's cards\u2026");
      else if (source === "error") showStatus("Could not load today's cards. Check your connection or token.");
      else if (!readConfig()) showStatus("Connect GitHub to load today's news feed.");
      else showStatus("No cards for today yet.");
      renderSaved();
      return;
    }

    if (!items.length) {
      currentItem = null;
      els.deckWrap.hidden = true;
      els.listWrap.hidden = true;
      els.done.hidden = true;
      showStatus("No " + tagInfo(topic).label + " cards in today's set.");
      renderSaved();
      return;
    }

    showStatus("");

    if (viewMode === "list") {
      currentItem = null;
      els.deckWrap.hidden = true;
      els.listWrap.hidden = false;
      var listComplete = renderList(items, rec);
      if (listComplete) {
        renderDone(view, stats);
      } else {
        els.done.hidden = true;
      }
      renderSaved();
      return;
    }

    // Swipe card mode
    els.listWrap.hidden = true;
    if (view.complete) {
      currentItem = null;
      els.deckWrap.hidden = true;
      renderDone(view, stats);
      renderSaved();
      return;
    }
    els.deckWrap.hidden = false;
    renderCard(view.next, view.peek);
    renderSaved();
  }

  function renderSaved() {
    var allSaved = MirrorSwipe.savedItems(state);
    var counts = MirrorSwipe.tagCounts(allSaved, {});
    var visible;

    els.savedCountLabel.textContent = allSaved.length
      ? "Saved \u00b7 " + allSaved.length
      : "Saved";

    if (savedFilter !== "all" && (!counts[savedFilter] || counts[savedFilter].total === 0)) {
      savedFilter = "all";
    }

    var distinctTags = TAG_ORDER.filter(function (id) {
      return id !== "all" && counts[id] && counts[id].total > 0;
    });
    if (allSaved.length > 2 && distinctTags.length > 1) {
      els.savedChips.hidden = false;
      els.savedChips.textContent = "";
      ["all"].concat(distinctTags).forEach(function (id) {
        var btn = node("button", "chip" + (savedFilter === id ? " is-active" : ""));
        btn.type = "button";
        btn.setAttribute("aria-pressed", savedFilter === id ? "true" : "false");
        btn.appendChild(document.createTextNode(tagInfo(id).label));
        btn.appendChild(node("span", "chip-count", String(counts[id] ? counts[id].total : 0)));
        btn.addEventListener("click", function () {
          savedFilter = id;
          renderSaved();
        });
        els.savedChips.appendChild(btn);
      });
    } else {
      els.savedChips.hidden = true;
    }

    visible = MirrorSwipe.filterItems(allSaved, savedFilter);
    els.savedList.textContent = "";
    els.savedEmpty.hidden = allSaved.length > 0;

    visible.forEach(function (item) {
      var tag = MirrorSwipe.displayTag(item);
      var rt = MirrorSwipe.readingTime(item);
      var time = MirrorSwipe.relativeTime(item.savedAt, new Date());
      var article = node("article", "ui-card news-row saved-item");
      var top = node("div", "news-row-top");
      var heading = node("h2", "news-row-headline saved-headline");
      var link = node("a", null, item.headline || "Saved item");
      var foot = node("div", "news-row-foot");
      var meta = node("span", "swipe-source meta-num", (item.source || "Saved") + (time ? " \u00b7 Saved " + time : ""));
      var acts = node("div", "news-row-actions");
      var removeBtn = node("button", "ui-btn ui-btn-ghost row-btn", "Remove");

      top.appendChild(node("span", pillClass(tag), tagInfo(tag).label));
      top.appendChild(node("span", "read-time meta-num", rt.label));
      article.appendChild(top);

      if (item.url) {
        link.href = item.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
      }
      heading.appendChild(link);
      article.appendChild(heading);

      if (item.summary) {
        article.appendChild(node("p", "news-row-summary saved-summary", item.summary));
      }

      removeBtn.type = "button";
      removeBtn.setAttribute("aria-label", "Remove " + (item.headline || "saved item"));
      removeBtn.addEventListener("click", function () {
        unsaveWithUndo(item);
      });
      acts.appendChild(removeBtn);

      if (item.url) {
        var openLink = node("a", "source-link", "Open \u2197");
        openLink.href = item.url;
        openLink.target = "_blank";
        openLink.rel = "noopener noreferrer";
        acts.appendChild(openLink);
      }

      foot.appendChild(meta);
      foot.appendChild(acts);
      article.appendChild(foot);
      els.savedList.appendChild(article);
    });
  }

  function triageItem(item, action, animate) {
    var rec = MirrorSwipe.dayRecord(state, today);
    var prevAction = rec.actions[item.id] ? JSON.parse(JSON.stringify(rec.actions[item.id])) : null;
    var hadSaved = isItemSaved(item.id);
    var nowIso = new Date().toISOString();

    function apply() {
      if (action === "save") delete removedSavedIds[item.id];
      state = MirrorSwipe.applyAction(state, today, item, action, nowIso);
      summaryExpanded = false;
      persistLocal();
      schedulePush();
      busy = false;
      els.card.style.transform = "";
      els.card.classList.remove("is-leaving-left", "is-leaving-right", "is-leaving-up", "is-dragging");
      paintGesture(null);
      render();
      var label = action === "skip" ? "Dismissed" : action === "save" ? "Saved to reading list" : "Marked read";
      els.live.textContent = label + ".";
      showToast(label, function () {
        state = MirrorSwipe.undoAction(state, today, item.id, prevAction, hadSaved, new Date().toISOString());
        if (!hadSaved) removedSavedIds[item.id] = true;
      });
      if (mode === "swipe" && viewMode === "cards" && !els.card.hidden) els.card.focus();
    }

    if (!item || busy) return;
    if (action !== "skip" && action !== "understood" && action !== "save") return;
    if (animate && !reduced) {
      busy = true;
      els.card.style.transform = "";
      els.card.classList.add(action === "skip" ? "is-leaving-left" : action === "save" ? "is-leaving-up" : "is-leaving-right");
      window.setTimeout(apply, 180);
      return;
    }
    apply();
  }

  function restoreItem(item) {
    var rec = MirrorSwipe.dayRecord(state, today);
    var prevAction = rec.actions[item.id] ? JSON.parse(JSON.stringify(rec.actions[item.id])) : null;
    var hadSaved = isItemSaved(item.id);
    state = MirrorSwipe.undoAction(state, today, item.id, null, hadSaved, new Date().toISOString());
    persistLocal();
    schedulePush();
    render();
    showToast("Restored to unread", function () {
      if (prevAction && prevAction.action) {
        state = MirrorSwipe.applyAction(state, today, item, prevAction.action, new Date().toISOString());
      }
    });
  }

  function unsaveWithUndo(item) {
    var snapshot = JSON.parse(JSON.stringify(item));
    removedSavedIds[item.id] = true;
    state = MirrorSwipe.removeSaved(state, item.id, new Date().toISOString());
    persistLocal();
    schedulePush();
    render();
    showToast("Removed from Saved", function () {
      delete removedSavedIds[snapshot.id];
      var next = MirrorSwipe.cloneState(state);
      next.saved.push(snapshot);
      next.updatedAt = new Date().toISOString();
      state = next;
    });
  }

  function commit(action, animate) {
    if (!currentItem) return;
    triageItem(currentItem, action, animate);
  }

  function showMode(next) {
    mode = next;
    els.brief.hidden = next !== "brief";
    els.swipe.hidden = next !== "swipe";
    els.saved.hidden = next !== "saved";
    Object.keys(els.tabs).forEach(function (key) {
      var on = key === next;
      els.tabs[key].setAttribute("aria-selected", on ? "true" : "false");
      if (on) els.tabs[key].removeAttribute("tabindex");
      else els.tabs[key].setAttribute("tabindex", "-1");
    });
    document.title = next === "swipe" ? "Mirror — News" : next === "saved" ? "Mirror — Saved" : "Mirror — Morning Brief";
    if (next === "saved") renderSaved();
  }

  function moveTab(step) {
    var order = ["brief", "swipe", "saved"];
    var index = order.indexOf(mode);
    var next = order[(index + step + order.length) % order.length];
    showMode(next);
    els.tabs[next].focus();
  }

  function mergeWithLocalDeletes(remote) {
    var merged = MirrorSwipe.mergeState(state, remote);
    var ids = Object.keys(removedSavedIds);
    if (ids.length) {
      merged.saved = (merged.saved || []).filter(function (s) {
        return !s || !removedSavedIds[s.id];
      });
    }
    return merged;
  }

  function schedulePush() {
    if (!readConfig() || !window.GhSync) {
      els.sync.textContent = "Saved on this device";
      return;
    }
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      saveTimer = null;
      pushNow();
    }, 1500);
  }

  function pushNow() {
    if (!readConfig() || !window.GhSync) return Promise.resolve();
    if (pushing) {
      queued = true;
      return Promise.resolve();
    }
    pushing = true;
    els.sync.textContent = "Syncing\u2026";
    return GhSync.save(STATE_APP, function () {
      return state;
    }, function (remote) {
      state = mergeWithLocalDeletes(remote);
      persistLocal();
      render();
    }, { quiet: true }).then(function () {
      removedSavedIds = Object.create(null);
      els.sync.textContent = "Synced";
    }, function (err) {
      els.sync.textContent = err && err.message ? err.message : "Sync failed";
    }).then(function () {
      pushing = false;
      if (!queued) return;
      queued = false;
      return pushNow();
    });
  }

  function flushPush() {
    if (!saveTimer) return;
    clearTimeout(saveTimer);
    saveTimer = null;
    pushNow();
  }

  function applySelection(parts) {
    var selected;
    lastParts = {
      dated: parts && parts.dated ? parts.dated : null,
      latest: parts && parts.latest ? parts.latest : null,
      aiNews: parts && parts.aiNews ? parts.aiNews : null
    };
    selected = MirrorSwipe.selectFeed({
      today: today,
      dated: lastParts.dated,
      latest: lastParts.latest,
      aiNews: lastParts.aiNews,
      mirrorDay: mirrorDay(today),
      wikiPool: wikiPool
    });
    feed = selected.feed;
    source = selected.source;
    render();
  }

  function loadWikiPool() {
    return fetch("wiki-pool.json", { cache: "default" }).then(function (res) {
      if (!res.ok) return null;
      return res.json();
    }).then(function (data) {
      if (!data || !Array.isArray(data.concepts)) return;
      wikiPool = data;
      wikiCards = MirrorSwipe.wikiCardsFromPool(wikiPool, today, 8, 0);
      if (!feed.items.length || source === "empty" || source === "wiki-pool") {
        applySelection(lastParts);
      } else {
        render();
      }
    }, function () {});
  }

  function loadFeed() {
    if (!readConfig()) {
      applySelection({ dated: null, latest: null, aiNews: null });
      return Promise.resolve();
    }
    source = "loading";
    render();
    return readPrivateJson("news-swipe/" + today + ".json").then(function (dated) {
      if (dated && dated.date === today && Array.isArray(dated.items) && dated.items.length) {
        return { dated: dated, latest: null, aiNews: null };
      }
      return readPrivateJson("news-swipe/latest.json").then(function (latest) {
        if (latest && latest.date === today && Array.isArray(latest.items) && latest.items.length) {
          return { dated: null, latest: latest, aiNews: null };
        }
        return readPrivateJson("ai-news.json").then(function (aiNews) {
          return { dated: null, latest: latest, aiNews: aiNews };
        });
      });
    }).then(function (parts) {
      applySelection(parts);
    }, function () {
      source = "error";
      feed = { items: [] };
      render();
    });
  }

  function loadState() {
    if (!readConfig() || !window.GhSync) {
      els.sync.textContent = "Saved on this device";
      return Promise.resolve();
    }
    return GhSync.load(STATE_APP, function (remote) {
      state = mergeWithLocalDeletes(remote);
      persistLocal();
    }).then(function () {
      els.sync.textContent = "Synced";
      render();
    }, function () {
      render();
    });
  }

  function loadAll() {
    today = MirrorCore.lisbonToday(new Date());
    if (wikiPool) wikiCards = MirrorSwipe.wikiCardsFromPool(wikiPool, today, 8, 0);
    return Promise.all([loadState(), loadFeed(), loadWikiPool()]);
  }

  // Event wiring
  els.tabs.brief.addEventListener("click", function () { showMode("brief"); });
  els.tabs.swipe.addEventListener("click", function () { showMode("swipe"); });
  els.tabs.saved.addEventListener("click", function () { showMode("saved"); });

  els.digestOpenAll.addEventListener("click", function () { showMode("swipe"); });
  els.digestCtaSwipe.addEventListener("click", function () {
    var stats = allSessionStats();
    if (feed.items.length && stats.remaining === 0) {
      showMode("saved");
      return;
    }
    persistViewMode("cards");
    showMode("swipe");
    render();
  });
  els.digestCtaList.addEventListener("click", function () {
    persistViewMode("list");
    showMode("swipe");
    render();
  });

  els.wikiShuffle.addEventListener("click", function () {
    wikiOffset += 1;
    renderWikiSpot();
  });
  els.wikiSave.addEventListener("click", function () {
    var item = currentSpotlightConcept();
    if (!item) return;
    if (isItemSaved(item.id)) {
      unsaveWithUndo(item);
    } else {
      triageItem(item, "save", false);
    }
  });

  els.viewCards.addEventListener("click", function () {
    persistViewMode("cards");
    render();
  });
  els.viewList.addEventListener("click", function () {
    persistViewMode("list");
    render();
  });

  els.expand.addEventListener("click", function (event) {
    event.stopPropagation();
    summaryExpanded = !summaryExpanded;
    if (currentItem) renderCard(currentItem, currentSession().peek);
  });

  els.skip.addEventListener("click", function () { commit("skip", true); });
  els.save.addEventListener("click", function () { commit("save", true); });
  els.understood.addEventListener("click", function () { commit("understood", true); });
  els.undoBtn.addEventListener("click", runUndo);
  els.toastUndo.addEventListener("click", runUndo);

  els.listMarkAll.addEventListener("click", function () {
    var rec = MirrorSwipe.dayRecord(state, today);
    var items = filteredItems().filter(function (it) {
      return !(rec.actions && rec.actions[it.id] && rec.actions[it.id].action);
    });
    if (!items.length) return;
    var snapshot = MirrorSwipe.cloneState(state);
    state = MirrorSwipe.applyBatchAction(state, today, items, "understood", new Date().toISOString());
    persistLocal();
    schedulePush();
    render();
    showToast("Marked " + items.length + " items read", function () {
      state = snapshot;
    });
  });

  els.triagedToggle.addEventListener("click", function () {
    showTriaged = !showTriaged;
    render();
  });

  els.more.addEventListener("click", function () {
    state = MirrorSwipe.extendDay(state, today, new Date().toISOString());
    persistLocal();
    schedulePush();
    render();
    if (viewMode === "cards" && !els.card.hidden) els.card.focus();
  });

  els.openSaved.addEventListener("click", function () { showMode("saved"); });
  els.browseWiki.addEventListener("click", function () {
    topic = "wiki";
    render();
  });
  els.reviewCleared.addEventListener("click", function () {
    persistViewMode("list");
    showTriaged = true;
    render();
  });
  els.savedGoNews.addEventListener("click", function () { showMode("swipe"); });

  els.noticeConnect.addEventListener("click", function () {
    try { document.dispatchEvent(new CustomEvent("mirror-connect-request")); } catch (err) {}
  });

  document.addEventListener("mirror-connected", function () {
    loadAll();
  });

  // Pointer swipe gesture on active card
  els.card.addEventListener("pointerdown", function (event) {
    if (event.button != null && event.button !== 0) return;
    if (event.target.closest && event.target.closest("a, button")) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, dy: 0 };
    try { els.card.setPointerCapture(event.pointerId); } catch (err) {}
    els.card.classList.add("is-dragging");
  });

  els.card.addEventListener("pointermove", function (event) {
    if (!drag || event.pointerId !== drag.id) return;
    drag.dx = event.clientX - drag.x;
    drag.dy = event.clientY - drag.y;
    if (!reduced) {
      els.card.style.transform = "translate(" + drag.dx + "px," + drag.dy + "px) rotate(" + (drag.dx / 24) + "deg)";
    }
    paintGesture(MirrorSwipe.gestureAction(drag.dx, drag.dy, 72));
  });

  function endDrag(event) {
    var dx;
    var dy;
    var action;
    if (!drag || event.pointerId !== drag.id) return;
    dx = drag.dx;
    dy = drag.dy;
    action = MirrorSwipe.gestureAction(dx, dy, 72);
    drag = null;
    els.card.classList.remove("is-dragging");
    if (Math.abs(dx) > 10 || Math.abs(dy) > 10) suppressClick = true;
    if (!action) {
      els.card.style.transform = "";
      paintGesture(null);
      return;
    }
    commit(action, true);
  }

  els.card.addEventListener("pointerup", endDrag);
  els.card.addEventListener("pointercancel", function (event) {
    if (!drag || event.pointerId !== drag.id) return;
    drag = null;
    els.card.style.transform = "";
    els.card.classList.remove("is-dragging");
    paintGesture(null);
  });
  els.card.addEventListener("click", function (event) {
    if (!suppressClick) return;
    suppressClick = false;
    event.preventDefault();
    event.stopPropagation();
  }, true);

  document.addEventListener("keydown", function (event) {
    var role;
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    role = event.target && event.target.getAttribute ? event.target.getAttribute("role") : "";
    if (role === "tab" && (event.key === "ArrowRight" || event.key === "ArrowLeft")) {
      event.preventDefault();
      moveTab(event.key === "ArrowRight" ? 1 : -1);
      return;
    }
    if (mode !== "swipe") return;
    if (event.key === "z" || event.key === "Z") {
      if (lastUndo) {
        event.preventDefault();
        runUndo();
      }
      return;
    }
    if (viewMode !== "cards") return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      commit("skip", true);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      commit("understood", true);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      commit("save", true);
    }
  });

  document.addEventListener("mirror-brief", function () {
    if (source === "fallback" || source === "empty" || source === "wiki-pool") applySelection(lastParts);
    else renderWikiSpot();
  });

  document.addEventListener("visibilitychange", function () {
    var next;
    if (document.visibilityState === "hidden") {
      flushPush();
      return;
    }
    next = MirrorCore.lisbonToday(new Date());
    if (next !== today) loadAll();
  });
  window.addEventListener("pagehide", flushPush);

  els.ring.style.strokeDasharray = String(RING);
  els.ring.style.strokeDashoffset = String(RING);
  if (readConfig()) source = "loading";
  showMode("brief");
  render();
  loadAll();
})();
