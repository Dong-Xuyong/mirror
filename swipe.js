(function () {
  "use strict";

  if (!window.MirrorSwipe) throw new Error("MirrorSwipe is not loaded");
  if (!window.MirrorCore || typeof MirrorCore.lisbonToday !== "function") {
    throw new Error("MirrorCore is not loaded");
  }

  var STATE_KEY = "mirror-swipe";
  var STATE_APP = "news-swipe-state";
  var RING = 2 * Math.PI * 46;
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
    live: must("swipe-live"),
    ringWrap: must("swipe-ring-wrap"),
    ring: must("swipe-ring"),
    count: must("swipe-count"),
    today: must("swipe-today"),
    bar: must("swipe-bar"),
    fill: must("swipe-fill"),
    sync: must("swipe-sync"),
    status: must("swipe-status"),
    card: must("swipe-card"),
    gesture: must("swipe-gesture"),
    topic: must("swipe-topic"),
    headline: must("swipe-headline"),
    summary: must("swipe-summary"),
    link: must("swipe-link"),
    actions: must("swipe-actions"),
    legend: must("swipe-legend"),
    done: must("swipe-done"),
    doneText: must("swipe-done-text"),
    more: must("swipe-more"),
    openSaved: must("swipe-open-saved"),
    skip: must("swipe-skip"),
    save: must("swipe-save"),
    understood: must("swipe-understood"),
    savedList: must("saved-list"),
    savedEmpty: must("saved-empty"),
    connectBtn: must("connect-btn")
  };
  var chips = Array.prototype.slice.call(document.querySelectorAll(".topic-chips .chip"));
  var state = readLocal();
  var today = MirrorCore.lisbonToday(new Date());
  var feed = { items: [] };
  var source = "empty";
  var lastParts = { dated: null, latest: null, aiNews: null };
  var topic = "all";
  var currentItem = null;
  var busy = false;
  var drag = null;
  var suppressClick = false;
  var saveTimer = null;
  var pushing = false;
  var queued = false;
  var mode = "brief";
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

  function topicName(id) {
    var known = MirrorSwipe.TOPICS[id];
    return known ? known.label : "AI/tech";
  }

  function emojiNode(id) {
    var emoji = node("span", "topic-emoji", topicEmoji(id));
    emoji.setAttribute("aria-hidden", "true");
    return emoji;
  }

  function topicEmoji(id) {
    if (id === "fitness") return "\uD83C\uDFCB\uFE0F";
    if (id === "academic") return "\uD83C\uDF93";
    return "\uD83E\uDD16";
  }

  function filteredItems() {
    return MirrorSwipe.filterItems(feed.items, topic);
  }

  function currentSession() {
    var rec = MirrorSwipe.dayRecord(state, today);
    return MirrorSwipe.session(filteredItems(), rec.actions, rec.extended);
  }

  function paintRing(done, total) {
    var ratio = total ? done / total : 0;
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
    els.gesture.textContent = action === "skip" ? "Skip" : action === "save" ? "Save" : "Understood";
    els.gesture.classList.add("is-on");
  }

  function showStatus(text) {
    els.status.hidden = !text;
    els.status.textContent = text || "";
  }

  function renderCard(item) {
    var time = MirrorSwipe.relativeTime(item.publishedAt, new Date());
    currentItem = item;
    els.card.hidden = false;
    els.actions.hidden = false;
    els.legend.hidden = false;
    els.done.hidden = true;
    showStatus("");
    els.topic.textContent = "";
    els.topic.className = "topic-pill topic-" + (item.topic || "ai");
    els.topic.appendChild(emojiNode(item.topic));
    els.topic.appendChild(document.createTextNode(" " + topicName(item.topic)));
    els.headline.textContent = item.headline;
    els.summary.textContent = item.summary || "";
    els.link.textContent = item.source + (time ? " \u00b7 " + time : "");
    els.link.href = item.url;
    els.card.setAttribute("aria-label", topicName(item.topic) + ". " + item.headline);
  }

  function render() {
    var view = currentSession();
    var total = view.total || MirrorSwipe.DAILY_GOAL;
    var noun = topic === "all" ? "cards" : topicName(topic) + " cards";
    els.today.textContent = view.label;
    els.count.textContent = view.done + "/" + (view.total || 0);
    els.bar.setAttribute("aria-valuemax", String(total));
    els.bar.setAttribute("aria-valuenow", String(view.done));
    els.fill.style.width = (view.total ? (100 * view.done / view.total) : 0) + "%";
    els.ringWrap.setAttribute("aria-label", view.done + " of " + (view.total || 0) + " " + noun + " today");
    paintRing(view.done, view.total);
    chips.forEach(function (chip) {
      var on = chip.getAttribute("data-topic") === topic;
      chip.classList.toggle("is-active", on);
      chip.setAttribute("aria-pressed", on ? "true" : "false");
    });
    if (!feed.items.length) {
      currentItem = null;
      els.card.hidden = true;
      els.actions.hidden = true;
      els.legend.hidden = true;
      els.done.hidden = true;
      if (!readConfig()) showStatus("Connect GitHub to load today's cards.");
      else if (source === "error") showStatus("Could not load today's cards.");
      else if (source === "loading") showStatus("Loading today's cards\u2026");
      else showStatus("No cards for today yet.");
      renderSaved();
      return;
    }
    if (!filteredItems().length) {
      currentItem = null;
      els.card.hidden = true;
      els.actions.hidden = true;
      els.legend.hidden = true;
      els.done.hidden = true;
      showStatus("No " + topicName(topic) + " cards in today's set.");
      renderSaved();
      return;
    }
    if (view.complete) {
      currentItem = null;
      els.card.hidden = true;
      els.actions.hidden = true;
      els.legend.hidden = true;
      showStatus("");
      els.done.hidden = false;
      els.doneText.textContent = view.canStudyMore || !MirrorSwipe.dayRecord(state, today).extended
        ? "Today's set is done. " + view.done + "/" + view.total + "."
        : "You went past today's goal. " + view.done + "/" + view.total + ".";
      els.more.hidden = !view.canStudyMore;
      renderSaved();
      return;
    }
    renderCard(view.next);
    renderSaved();
  }

  function renderSaved() {
    var items = MirrorSwipe.savedItems(state);
    els.savedList.textContent = "";
    els.savedEmpty.hidden = items.length > 0;
    items.forEach(function (item) {
      var article = node("article", "saved-item dx-card");
      var chip = node("p", "topic-pill topic-" + (item.topic || "ai"));
      var heading = node("h2", "saved-headline");
      var link = node("a", null, item.headline || "Saved item");
      var time = MirrorSwipe.relativeTime(item.savedAt, new Date());
      chip.appendChild(emojiNode(item.topic));
      chip.appendChild(document.createTextNode(" " + topicName(item.topic)));
      if (item.url) {
        link.href = item.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
      }
      heading.appendChild(link);
      article.appendChild(chip);
      article.appendChild(heading);
      if (item.summary) article.appendChild(node("p", "saved-summary", item.summary));
      article.appendChild(node("p", "swipe-meta", (item.source || "Saved") + (time ? " \u00b7 " + time : "")));
      els.savedList.appendChild(article);
    });
  }

  function commit(action, animate) {
    var item = currentItem;
    function apply() {
      state = MirrorSwipe.applyAction(state, today, item, action, new Date().toISOString());
      persistLocal();
      schedulePush();
      busy = false;
      els.card.style.transform = "";
      els.card.classList.remove("is-leaving-left", "is-leaving-right", "is-leaving-up", "is-dragging");
      paintGesture(null);
      render();
      els.live.textContent = (action === "skip" ? "Skipped" : action === "save" ? "Saved" : "Marked understood") + ".";
      if (mode === "swipe" && !els.card.hidden) els.card.focus();
    }
    if (!item || busy) return;
    if (action !== "skip" && action !== "understood" && action !== "save") return;
    busy = true;
    if (!animate || reduced) {
      apply();
      return;
    }
    els.card.style.transform = "";
    els.card.classList.add(action === "skip" ? "is-leaving-left" : action === "save" ? "is-leaving-up" : "is-leaving-right");
    window.setTimeout(apply, 180);
  }

  function setTitle(text) {
    var link = els.title.querySelector(".dx-title-link");
    if (link) link.textContent = text;
    else els.title.textContent = text;
    document.title = text;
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
    setTitle(next === "swipe" ? "Swipe News" : next === "saved" ? "Saved" : "Brief");
    if (next === "saved") renderSaved();
  }

  function moveTab(step) {
    var order = ["brief", "swipe", "saved"];
    var index = order.indexOf(mode);
    var next = order[(index + step + order.length) % order.length];
    showMode(next);
    els.tabs[next].focus();
  }

  function schedulePush() {
    if (!readConfig() || !window.GhSync) {
      els.sync.textContent = "On this phone";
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
      state = MirrorSwipe.mergeState(state, remote);
      persistLocal();
      render();
    }, { quiet: true }).then(function () {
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
      mirrorDay: mirrorDay(today)
    });
    feed = selected.feed;
    source = selected.source;
    render();
  }

  function loadFeed() {
    if (!readConfig()) {
      source = "empty";
      feed = { items: [] };
      render();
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
          return { dated: null, latest: null, aiNews: aiNews };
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
    if (!readConfig() || !window.GhSync) return Promise.resolve();
    return GhSync.load(STATE_APP, function (remote) {
      state = MirrorSwipe.mergeState(state, remote);
      persistLocal();
    }).then(function () {
      render();
    }, function () {
      render();
    });
  }

  function loadAll() {
    today = MirrorCore.lisbonToday(new Date());
    return Promise.all([loadState(), loadFeed()]);
  }

  els.tabs.brief.addEventListener("click", function () { showMode("brief"); });
  els.tabs.swipe.addEventListener("click", function () { showMode("swipe"); });
  els.tabs.saved.addEventListener("click", function () { showMode("saved"); });
  els.skip.addEventListener("click", function () { commit("skip", true); });
  els.save.addEventListener("click", function () { commit("save", true); });
  els.understood.addEventListener("click", function () { commit("understood", true); });
  els.more.addEventListener("click", function () {
    state = MirrorSwipe.extendDay(state, today, new Date().toISOString());
    persistLocal();
    schedulePush();
    render();
    if (!els.card.hidden) els.card.focus();
  });
  els.openSaved.addEventListener("click", function () { showMode("saved"); });
  chips.forEach(function (chip) {
    chip.addEventListener("click", function () {
      topic = chip.getAttribute("data-topic") || "all";
      render();
    });
  });
  els.connectBtn.addEventListener("click", function () {
    loadAll();
  });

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
      els.card.style.transform = "translate(" + drag.dx + "px," + drag.dy + "px) rotate(" + (drag.dx / 22) + "deg)";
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
    if (source === "fallback") applySelection(lastParts);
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
