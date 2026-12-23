(function () {
  "use strict";

  var WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function parseDayKey(key) {
    if (typeof key !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(key)) {
      throw new Error("bad day key");
    }
    var year = Number(key.slice(0, 4));
    var monthIndex = Number(key.slice(5, 7)) - 1;
    var day = Number(key.slice(8, 10));
    var date = new Date(year, monthIndex, day);
    if (date.getFullYear() !== year || date.getMonth() !== monthIndex || date.getDate() !== day) {
      throw new Error("bad day key");
    }
    return date;
  }

  function label(key) {
    var date = parseDayKey(key);
    return WEEKDAYS[date.getDay()] + " " + date.getDate() + " " + MONTHS[date.getMonth()] + " " + date.getFullYear();
  }

  function blankStore() {
    return { version: 1, days: {} };
  }

  function stamp(entry) {
    if (!entry || typeof entry.updatedAt !== "string" || entry.updatedAt.length === 0) return null;
    return entry.updatedAt;
  }

  function choose(left, right) {
    var a = stamp(left);
    var b = stamp(right);
    if (a == null) return b == null ? left : right;
    if (b == null) return left;
    return b > a ? right : left;
  }

  function copyEntry(entry) {
    if (!entry || typeof entry !== "object") return entry;
    var copy = {};
    var keys = Object.keys(entry);
    var i;
    for (i = 0; i < keys.length; i++) copy[keys[i]] = entry[keys[i]];
    return copy;
  }

  function daysOf(store) {
    if (!store || !store.days || typeof store.days !== "object") return {};
    return store.days;
  }

  function versionOf(store) {
    var version = store && store.version;
    return typeof version === "number" && Number.isFinite(version) ? version : 1;
  }

  function answerOf(day) {
    if (!day || typeof day !== "object" || !Object.prototype.hasOwnProperty.call(day, "answer")) return undefined;
    return day.answer;
  }

  function mergeDays(localDays, remoteDays) {
    var names = Object.keys(localDays).concat(Object.keys(remoteDays));
    var out = {};
    var seen = Object.create(null);
    var i;
    for (i = 0; i < names.length; i++) {
      var key = names[i];
      if (seen[key]) continue;
      seen[key] = true;
      var inLocal = Object.prototype.hasOwnProperty.call(localDays, key);
      var inRemote = Object.prototype.hasOwnProperty.call(remoteDays, key);
      var localDay = localDays[key];
      var remoteDay = remoteDays[key];
      var chosen = inLocal && inRemote ? choose(localDay, remoteDay) : (inLocal ? localDay : remoteDay);
      var copy = copyEntry(chosen);
      if (inLocal && inRemote && copy && typeof copy === "object") {
        var answer = choose(answerOf(localDay), answerOf(remoteDay));
        if (typeof answer === "undefined") delete copy.answer;
        else copy.answer = copyEntry(answer);
      }
      out[key] = copy;
    }
    return out;
  }

  function mergeStores(local, remote) {
    return {
      version: Math.max(versionOf(local), versionOf(remote)),
      days: mergeDays(daysOf(local), daysOf(remote))
    };
  }

  function lisbonToday(date) {
    var when = date == null ? new Date() : date;
    var parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Europe/Lisbon",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(when);
    var year = "";
    var month = "";
    var day = "";
    var i;
    for (i = 0; i < parts.length; i++) {
      if (parts[i].type === "year") year = parts[i].value;
      if (parts[i].type === "month") month = parts[i].value;
      if (parts[i].type === "day") day = parts[i].value;
    }
    if (!/^\d{4}$/.test(year) || !/^\d{2}$/.test(month) || !/^\d{2}$/.test(day)) {
      throw new Error("bad Lisbon date");
    }
    return year + "-" + month + "-" + day;
  }

  function minutes(text) {
    var words;
    if (typeof text !== "string" || text.trim().length === 0) return 0;
    words = text.trim().split(/\s+/);
    return Math.max(1, Math.round(words.length / 150));
  }

  function parseBrief(text) {
    var raw = typeof text === "string" ? text.trim() : "";
    var lines;
    var blocks = [];
    var hasLabeled = false;
    var i;
    var line;
    var match;
    var labelKey;
    var kind;
    if (!raw) return { mode: "empty", blocks: [] };
    lines = raw.split(/\r?\n+/).map(function (l) { return l.trim(); }).filter(Boolean);
    if (lines.length <= 1) {
      return { mode: "prose", blocks: [{ kind: "paragraph", label: "", text: raw }] };
    }
    for (i = 0; i < lines.length; i++) {
      line = lines[i];
      match = line.match(/^(Prioridade|Priority|Hoje|Today|Em breve|Upcoming|Next|Corpo|Body|Mente|Mind|Foco|Focus|Nota|Note)\s*:\s*(.+)$/i);
      if (match) {
        hasLabeled = true;
        labelKey = match[1].toLowerCase();
        if (labelKey === "prioridade" || labelKey === "priority" || labelKey === "foco" || labelKey === "focus") kind = "priority";
        else if (labelKey === "hoje" || labelKey === "today") kind = "today";
        else if (labelKey === "em breve" || labelKey === "upcoming" || labelKey === "next") kind = "upcoming";
        else kind = "section";
        blocks.push({ kind: kind, label: match[1], text: match[2].trim() });
      } else if (i === lines.length - 1 && /\?/.test(line) && line.length <= 160) {
        blocks.push({ kind: "checkin", label: "Check-in", text: line });
      } else if (i === 0 && /°\s*C|\d+\s*[–-]\s*\d+\s*°/i.test(line)) {
        blocks.push({ kind: "weather", label: "Outlook", text: line });
      } else {
        blocks.push({ kind: "paragraph", label: "", text: line });
      }
    }
    return { mode: hasLabeled ? "structured" : "prose", blocks: blocks };
  }

  function weatherMeta(weather, hubWeather) {
    var code = weather && typeof weather.code === "number" && Number.isFinite(weather.code) ? weather.code : null;
    var emoji = hubWeather && typeof hubWeather.emoji === "string" && hubWeather.emoji.trim() ? hubWeather.emoji.trim() : "";
    var icon = "sun";
    var condition = "";
    if (code === 0) {
      icon = "sun";
      condition = "Clear";
    } else if (code === 1 || code === 2) {
      icon = "partly-cloudy";
      condition = "Partly cloudy";
    } else if (code === 3) {
      icon = "cloud";
      condition = "Overcast";
    } else if (code === 45 || code === 48) {
      icon = "fog";
      condition = "Fog";
    } else if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
      icon = "rain";
      condition = "Rain";
    } else if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
      icon = "snow";
      condition = "Snow";
    } else if (code >= 95 && code <= 99) {
      icon = "storm";
      condition = "Storm";
    }
    return {
      code: code,
      icon: icon,
      condition: condition,
      emoji: emoji,
      hiC: weather && Number.isFinite(weather.hiC) ? Math.round(weather.hiC) : null,
      loC: weather && Number.isFinite(weather.loC) ? Math.round(weather.loC) : null,
      rainMm: weather && Number.isFinite(weather.rainMm) ? weather.rainMm : null
    };
  }

  function detectSpeechLang(text) {
    var sample = typeof text === "string" ? text.toLowerCase() : "";
    if (!sample) return "en-US";
    if (/\b(hoje|amanhã|manhã|chuva|prioridade|ginásio|tese|casaco|sem chuva|em breve|nevoeiro|seco|noite)\b|[ãõçáéíóúàêô]/.test(sample)) {
      return "pt-PT";
    }
    return "en-US";
  }

  var api = {
    blankStore: blankStore,
    label: label,
    mergeStores: mergeStores,
    minutes: minutes,
    lisbonToday: lisbonToday,
    parseBrief: parseBrief,
    weatherMeta: weatherMeta,
    detectSpeechLang: detectSpeechLang
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.MirrorCore = api;
})();
