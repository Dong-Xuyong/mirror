import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const core = require("../core.js");

// Date label & reading minutes
assert.equal(core.label("2026-12-23"), "Wed 23 Dec 2026");
assert.throws(() => core.label("2026-02-30"));
assert.equal(core.minutes(""), 0);
assert.equal(core.minutes("Short morning update."), 1);
assert.equal(core.minutes("word ".repeat(450)), 3);

// Structured Lisbon brief parsing (preserves every line cleanly)
const ptBrief = [
  "Nevoeiro de manhã, sem chuva, 5–15°C: casaco quente de manhã, mais leve à tarde.",
  "Prioridade: tese no bloco de ginásio 09:00–10:45 (passadeira + cartões de chinês).",
  "Hoje: ginásio 09:00; ecocardiograma 12:10; piano 18:30.",
  "Em breve: job packs hoje, 14:30–15:00.",
  "Peso, horas de sono, mood e energia (1-5)? ex: 66.2 7.5 3 4"
].join("\n");

const structured = core.parseBrief(ptBrief);
assert.equal(structured.mode, "structured");
assert.equal(structured.blocks.length, 5);
assert.equal(structured.blocks[0].kind, "weather");
assert.equal(structured.blocks[1].kind, "priority");
assert.equal(structured.blocks[1].label, "Prioridade");
assert.equal(structured.blocks[2].kind, "today");
assert.equal(structured.blocks[3].kind, "upcoming");
assert.equal(structured.blocks[4].kind, "checkin");

// Spoken prose brief parsing (CONTRACT.md English style)
const enBrief = "Dry morning with light breeze. Last night you slept 7.5 hours against your 8 hour goal. Focus on finishing the retrieval benchmark before noon.";
const prose = core.parseBrief(enBrief);
assert.equal(prose.mode, "prose");
assert.equal(prose.blocks.length, 1);
assert.equal(prose.blocks[0].text, enBrief);
assert.equal(core.parseBrief("   ").mode, "empty");

// Weather WMO metadata
const fog = core.weatherMeta({ code: 45, hiC: 14.6, loC: 4.5, rainMm: 0 }, { emoji: "🌫️" });
assert.equal(fog.icon, "fog");
assert.equal(fog.condition, "Fog");
assert.equal(fog.hiC, 15);
assert.equal(fog.loC, 5);
assert.equal(fog.rainMm, 0);

const rain = core.weatherMeta({ code: 80, hiC: 13.1, loC: 7.1, rainMm: 4.5 }, null);
assert.equal(rain.icon, "rain");
assert.equal(rain.condition, "Rain");
assert.equal(rain.rainMm, 4.5);

assert.equal(core.weatherMeta({ code: 0 }, null).icon, "sun");
assert.equal(core.weatherMeta({ code: 2 }, null).icon, "partly-cloudy");
assert.equal(core.weatherMeta({ code: 95 }, null).icon, "storm");

// Speech language detection
assert.equal(core.detectSpeechLang(ptBrief), "pt-PT");
assert.equal(core.detectSpeechLang(enBrief), "en-US");

// Store merge preserves newer day and newer answer independently
const local = {
  version: 1,
  days: {
    "2026-12-23": {
      updatedAt: "2026-12-23T07:00:00Z",
      brief: "Old brief",
      answer: { text: "My local answer", updatedAt: "2026-12-23T09:00:00Z" }
    }
  }
};
const remote = {
  version: 1,
  days: {
    "2026-12-23": {
      updatedAt: "2026-12-23T08:00:00Z",
      brief: "New brief",
      answer: { text: "", updatedAt: "" }
    },
    "2026-12-22": {
      updatedAt: "2026-12-22T07:00:00Z",
      brief: "Yesterday brief"
    }
  }
};
const merged = core.mergeStores(local, remote);
assert.equal(merged.days["2026-12-23"].brief, "New brief");
assert.equal(merged.days["2026-12-23"].answer.text, "My local answer");
assert.equal(merged.days["2026-12-22"].brief, "Yesterday brief");

console.log("core tests ok");
