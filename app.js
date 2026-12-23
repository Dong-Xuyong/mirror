(function () {
  "use strict";

  if (!window.MirrorCore) throw new Error("MirrorCore is not loaded");
  if (!window.GhSync) throw new Error("GhSync is not loaded");
  if (
    typeof MirrorCore.label !== "function" ||
    typeof MirrorCore.mergeStores !== "function" ||
    typeof MirrorCore.blankStore !== "function" ||
    typeof MirrorCore.minutes !== "function" ||
    typeof MirrorCore.lisbonToday !== "function"
  ) {
    throw new Error("MirrorCore is missing a function");
  }

  var STORE_KEY = "mirror-brief";
  var SUN_FALLBACK = "Morning sunlight. No caffeine after 14:00.";
  var RATES = [1, 1.25, 1.5];
  var els = {
    syncLabel: must("sync-label"),
    briefDate: must("brief-date"),
    todayLink: must("brief-today-link"),
    weatherIcon: must("weather-icon"),
    weather: must("weather"),
    weatherSub: must("weather-sub"),
    weatherTemps: must("weather-temps"),
    sunlight: must("sunlight"),
    brief: must("brief"),
    play: must("play"),
    playLabel: must("play-label"),
    playRate: must("play-rate"),
    mins: must("mins"),
    briefText: must("brief-text"),
    connect: must("connect"),
    connectBtn: must("connect-btn")
  };
  var store = readStore();
  var cur = lisbonDay();
  var speechGen = 0;
  var rateIndex = 0;
  var refreshTimer = null;

  var WEATHER_SVGS = {
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>',
    "partly-cloudy": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v2M4.93 4.93l1.41 1.41M20 12h2M17.66 6.34l1.41-1.41M8 12a4 4 0 0 1 7.46-2"/><path d="M16 19H7a4 4 0 1 1 .8-7.92A5 5 0 0 1 17.5 13 3 3 0 0 1 16 19z"/></svg>',
    cloud: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H7a4 4 0 1 1 .9-7.9A5.5 5.5 0 0 1 18.5 12a3.5 3.5 0 0 1-1 7z"/></svg>',
    fog: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 10h16M3 14h18M6 18h12M7 6h10"/></svg>',
    rain: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 13H7a4 4 0 1 1 .8-7.9A5 5 0 0 1 17.5 7a3 3 0 0 1-1.5 6z"/><path d="M8 17v3M12 17v3M16 17v3"/></svg>',
    snow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"/></svg>',
    storm: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 13H7a4 4 0 1 1 .8-7.9A5 5 0 0 1 17.5 7a3 3 0 0 1-1.5 6z"/><path d="M13 13l-2 4h3l-2 4"/></svg>'
  };

  var SUN_SVG = '<svg class="sun-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>';
  var PLAY_SVG = '<svg class="btn-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.14v14l11-7-11-7z"/></svg>';
  var STOP_SVG = '<svg class="btn-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>';

  function must(id) {
    var el = document.getElementById(id);
    if (!el) throw new Error("missing #" + id);
    return el;
  }

  function readStore() {
    var raw;
    var data;
    try {
      raw = localStorage.getItem(STORE_KEY);
    } catch (err) {
      return MirrorCore.blankStore();
    }
    if (!raw) return MirrorCore.blankStore();
    try {
      data = JSON.parse(raw);
    } catch (err) {
      return MirrorCore.blankStore();
    }
    if (!data || typeof data !== "object" || !data.days || typeof data.days !== "object") return MirrorCore.blankStore();
    return data;
  }

  function persist() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (err) {}
    try {
      document.dispatchEvent(new CustomEvent("mirror-brief", { detail: store }));
    } catch (err) {}
  }

  function node(tag, className, text) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    if (text != null) el.textContent = text;
    return el;
  }

  function lisbonDay() {
    return MirrorCore.lisbonToday(new Date());
  }

  function readKey() {
    var hash = location.hash.replace(/^#/, "");
    if (/^\d{4}-\d{2}-\d{2}$/.test(hash)) {
      try {
        MirrorCore.label(hash);
        return hash;
      } catch (err) {}
    }
    return lisbonDay();
  }

  function dayOf(key) {
    var day = store.days[key];
    if (!day || typeof day !== "object") return null;
    return day;
  }

  function asText(value) {
    return typeof value === "string" ? value : "";
  }

  function briefString(day) {
    return day && typeof day.brief === "string" ? day.brief : "";
  }

  function sunLine(day) {
    var sun = day && day.sunCaffeine && typeof day.sunCaffeine === "object" ? day.sunCaffeine : null;
    var text = sun && typeof sun.text === "string" ? sun.text.trim() : "";
    return text || SUN_FALLBACK;
  }

  function paintWeather(day) {
    var todayKey = lisbonDay();
    var weather = day && day.weather && typeof day.weather === "object" ? day.weather : null;
    var hubWeather = day && day.hubWeather && typeof day.hubWeather === "object" ? day.hubWeather : null;
    var meta = MirrorCore.weatherMeta(weather, hubWeather);
    var summary = weather ? asText(weather.summary).trim() : "";
    var subParts = [];

    els.briefDate.textContent = MirrorCore.label(cur);
    els.todayLink.hidden = cur === todayKey;
    els.weatherIcon.innerHTML = WEATHER_SVGS[meta.icon] || WEATHER_SVGS.sun;
    els.weather.textContent = summary || "No forecast loaded yet.";

    if (meta.condition) subParts.push(meta.condition);
    if (meta.rainMm != null && meta.rainMm > 0) subParts.push(meta.rainMm + " mm rain");
    if (subParts.length) {
      els.weatherSub.textContent = subParts.join(" \u00b7 ");
      els.weatherSub.hidden = false;
    } else {
      els.weatherSub.textContent = "";
      els.weatherSub.hidden = true;
    }

    els.weatherTemps.textContent = "";
    if (meta.hiC != null && meta.loC != null) {
      els.weatherTemps.appendChild(document.createTextNode(meta.hiC + "\u00b0 "));
      els.weatherTemps.appendChild(node("span", "temp-lo", "/ " + meta.loC + "\u00b0"));
      els.weatherTemps.hidden = false;
    } else if (meta.hiC != null) {
      els.weatherTemps.textContent = meta.hiC + "\u00b0";
      els.weatherTemps.hidden = false;
    } else {
      els.weatherTemps.hidden = true;
    }
  }

  function paintSunlight(day) {
    els.sunlight.innerHTML = SUN_SVG;
    els.sunlight.appendChild(node("p", "sun-text", sunLine(day)));
  }

  function paintPlayButton(playing) {
    els.play.innerHTML = (playing ? STOP_SVG : PLAY_SVG) + '<span id="play-label">' + (playing ? "Stop" : "Listen") + "</span>";
    els.playLabel = els.play.querySelector("#play-label");
    els.play.setAttribute("aria-pressed", playing ? "true" : "false");
  }

  function paintBrief(day) {
    var brief = briefString(day).trim();
    var mins = brief ? MirrorCore.minutes(brief) : 0;
    var parsed = MirrorCore.parseBrief(brief);
    var i;
    var block;
    var box;

    els.briefText.textContent = "";
    if (!brief || parsed.mode === "empty") {
      els.briefText.appendChild(
        node(
          "p",
          "brief-para brief-para--muted",
          hasToken() ? "No brief written for this day yet." : "Connect GitHub below to load your daily Morning Brief."
        )
      );
    } else if (parsed.mode === "structured") {
      for (i = 0; i < parsed.blocks.length; i++) {
        block = parsed.blocks[i];
        if (block.label) {
          box = node("div", "brief-block brief-block--" + block.kind);
          box.appendChild(node("span", "brief-block-label", block.label));
          box.appendChild(node("p", "brief-block-text", block.text));
          els.briefText.appendChild(box);
        } else {
          els.briefText.appendChild(node("p", "brief-para", block.text));
        }
      }
    } else {
      for (i = 0; i < parsed.blocks.length; i++) {
        els.briefText.appendChild(node("p", "brief-para", parsed.blocks[i].text));
      }
    }

    els.mins.textContent = mins ? "~" + mins + " min listen" : "";
    els.play.disabled = !brief;
    els.playRate.disabled = !brief;
    if (!brief) stopSpeech();
  }

  function render() {
    var day = dayOf(cur);
    paintWeather(day);
    paintSunlight(day);
    paintBrief(day);
  }

  function pickVoice(lang) {
    var voices = window.speechSynthesis ? window.speechSynthesis.getVoices() : [];
    var prefix = lang.toLowerCase().slice(0, 2);
    var i;
    var voice;
    for (i = 0; i < voices.length; i++) {
      voice = voices[i];
      if (!voice.lang || voice.lang.toLowerCase().indexOf(prefix) !== 0) continue;
      if (prefix === "en" && /samantha|google uk english female|google us english/i.test(voice.name)) {
        return voice;
      }
      if (prefix === "pt" && /pt-pt|portugal|joana|catarina|google portugu/i.test(voice.name + " " + voice.lang)) {
        return voice;
      }
    }
    for (i = 0; i < voices.length; i++) {
      voice = voices[i];
      if (voice.lang && voice.lang.toLowerCase().indexOf(prefix) === 0) return voice;
    }
    return null;
  }

  function rememberLabel(label) {
    try { localStorage.setItem("mirror-voice", label); } catch (err) {}
  }

  function finishSpeech(gen) {
    if (gen !== speechGen) return;
    paintPlayButton(false);
  }

  function stopSpeech() {
    speechGen += 1;
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    finishSpeech(speechGen);
  }

  function startSpeech(text) {
    var utt;
    var lang;
    var voice;
    var gen;
    if (!window.speechSynthesis || typeof SpeechSynthesisUtterance !== "function") return false;
    speechGen += 1;
    gen = speechGen;
    window.speechSynthesis.cancel();
    lang = MirrorCore.detectSpeechLang(text);
    utt = new SpeechSynthesisUtterance(text);
    voice = pickVoice(lang);
    if (voice) {
      utt.voice = voice;
      utt.lang = voice.lang || lang;
      rememberLabel(voice.name + " " + (voice.lang || ""));
    } else {
      utt.lang = lang;
    }
    utt.rate = RATES[rateIndex] || 1;
    utt.onend = function () { finishSpeech(gen); };
    utt.onerror = function () { finishSpeech(gen); };
    function say() {
      if (gen !== speechGen) return;
      window.speechSynthesis.speak(utt);
    }
    if (window.speechSynthesis.getVoices().length === 0 && window.speechSynthesis.addEventListener) {
      window.speechSynthesis.addEventListener("voiceschanged", function once() {
        window.speechSynthesis.removeEventListener("voiceschanged", once);
        voice = pickVoice(lang);
        if (voice) utt.voice = voice;
        say();
      });
    }
    say();
    return true;
  }

  function onPlay() {
    var brief = briefString(dayOf(cur)).trim();
    if (!brief) return;
    if (window.speechSynthesis && window.speechSynthesis.speaking) {
      stopSpeech();
      return;
    }
    if (!startSpeech(brief)) {
      if (els.playLabel) els.playLabel.textContent = "Speech unavailable";
      return;
    }
    paintPlayButton(true);
  }

  function onRateClick() {
    rateIndex = (rateIndex + 1) % RATES.length;
    els.playRate.textContent = RATES[rateIndex] + "\u00d7";
    if (window.speechSynthesis && window.speechSynthesis.speaking) {
      var brief = briefString(dayOf(cur)).trim();
      if (brief) {
        startSpeech(brief);
        paintPlayButton(true);
      }
    }
  }

  function mergeIn(remote) {
    store = MirrorCore.mergeStores(store, remote);
    persist();
    render();
  }

  function hasToken() {
    try {
      return !!localStorage.getItem("dong-gh-sync");
    } catch (err) {
      return false;
    }
  }

  function showConnect() {
    els.connect.hidden = hasToken();
  }

  function fail(err) {
    els.syncLabel.textContent = err && err.message ? err.message : "Sync failed";
    showConnect();
  }

  function autoLoad() {
    showConnect();
    if (!hasToken()) {
      els.syncLabel.textContent = "Local mode";
      return;
    }
    els.syncLabel.textContent = "Syncing\u2026";
    GhSync.load("mirror", mergeIn).then(function () {
      els.syncLabel.textContent = "Synced";
      showConnect();
    }, function (err) {
      fail(err);
    });
  }

  function connectAndLoad() {
    els.syncLabel.textContent = "Syncing\u2026";
    GhSync.load("mirror", mergeIn).then(function () {
      els.syncLabel.textContent = "Synced";
      showConnect();
      try { document.dispatchEvent(new CustomEvent("mirror-connected")); } catch (err) {}
    }, function (err) {
      fail(err);
    });
  }

  function showToday() {
    cur = readKey();
    stopSpeech();
    render();
  }

  els.play.addEventListener("click", onPlay);
  els.playRate.addEventListener("click", onRateClick);
  els.connectBtn.addEventListener("click", connectAndLoad);
  els.todayLink.addEventListener("click", function (event) {
    event.preventDefault();
    location.hash = "";
    showToday();
  });

  document.addEventListener("mirror-connect-request", connectAndLoad);
  window.addEventListener("hashchange", showToday);
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") {
      if (cur !== lisbonDay() && !/^\d{4}-\d{2}-\d{2}$/.test(location.hash.replace(/^#/, ""))) {
        showToday();
      }
      if (hasToken()) autoLoad();
    }
  });

  refreshTimer = window.setInterval(function () {
    if (document.visibilityState === "visible" && hasToken()) autoLoad();
  }, 60000);

  showToday();
  autoLoad();
})();
