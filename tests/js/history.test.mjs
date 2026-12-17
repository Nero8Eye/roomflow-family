import assert from "node:assert/strict";
import { test } from "node:test";

import {
  HISTORY_PERIODS, MEASURE_GROUP_ORDER, MEASURE_ITEMS, METRICS, buildHistory, historyFilters, itemOfMetric, measureGroupsFor,
  suggestedItems,
} from "../../custom_components/roomflow_family/frontend/model.js";
import { translator } from "../../custom_components/roomflow_family/frontend/i18n.js";
import { historyText, measurementParts } from "../../custom_components/roomflow_family/frontend/history.js";

const child = { status: "born", birth_date: "2025-10-01", name: "Luca" };
const unborn = { status: "unborn", due_date: "2027-03-01", name: "Baby" };
const now = new Date(2026, 10, 20, 21, 0);

test("every metric belongs to exactly one measuring item", () => {
  for (const metric of METRICS) {
    assert.equal(MEASURE_ITEMS.filter((item) => item.metrics.includes(metric.key)).length, 1, metric.key);
  }
  assert.deepEqual(itemOfMetric("bp_diastolic").metrics, ["bp_systolic", "bp_diastolic"]);
});

test("categories follow the person", () => {
  assert.deepEqual(measureGroupsFor(unborn), ["fetal"]);
  assert.equal(measureGroupsFor(child)[0], "vitals");
  assert.ok(!measureGroupsFor(child).includes("fetal"));
});

test("suggestions prefer what was measured, then typical values", () => {
  const entries = [
    { date: "2026-11-19", values: { temperature: 38.5 } },
    { date: "2026-11-20", values: { temperature: 39.0, bp_systolic: 100 } },
  ];
  const items = suggestedItems(child, entries, 4, now);
  assert.equal(items[0], "temperature");
  assert.equal(items.length, 4);
  assert.deepEqual(suggestedItems(unborn, [], 2, now), ["fetal_weight", "fetal_length"]);
});

test("the history mixes measurements and diary entries in time order and filters them", () => {
  const entries = [
    { id: "a", date: "2026-11-20", time: "08:00", values: { temperature: 38.9, weight: 9.5 } },
    { id: "b", date: "2026-11-20", time: "11:30", values: { temperature: 37.8 } },
    { id: "c", date: "2026-11-20", values: { height: 76 } },
    { id: "d", date: "2026-10-01", time: "10:00", values: { temperature: 36.8 } },
  ];
  const events = [
    { id: "m", type: "medication", time: "2026-11-20T08:15", kind: "medicine", label: "Paracetamol", dose: "2.5 ml" },
    { id: "f", type: "feeding", time: "2026-11-20T09:00", kind: "bottle", amount_ml: 120 },
  ];
  const all = buildHistory({ entries, events, now });
  assert.deepEqual(all.map((row) => row.entry?.id || row.event.id), ["b", "f", "m", "a", "c", "d"]);

  const fever = buildHistory({ entries, events, items: new Set(["temperature"]), types: new Set(["medication"]), days: 7, now });
  assert.deepEqual(fever.map((row) => row.entry?.id || row.event.id), ["b", "m", "a"]);
  assert.deepEqual(fever[2].metrics, ["temperature"]);

  const day = buildHistory({ entries, events, days: 1, now });
  assert.ok(day.every((row) => row.date === "2026-11-20"));

  assert.deepEqual(historyFilters(entries, events), { items: ["height", "weight", "temperature"], types: ["feeding", "medication"] });
});

test("blood pressure is shown as one value and the history copies as text", () => {
  const t = translator("de");
  const row = { kind: "entry", date: "2026-11-20", time: "08:00", metrics: ["bp_systolic", "bp_diastolic"], entry: { values: { bp_systolic: 120, bp_diastolic: 80 } } };
  assert.deepEqual(measurementParts(row, t, "de"), [{ label: "Blutdruck", value: "120/80 mmHg" }]);
  const text = historyText([row], { name: "Jana" }, t, "de");
  assert.match(text, /20\.11\.2026 08:00 {2}Blutdruck 120\/80 mmHg/);
});

test("texts of categories and periods exist in both languages", () => {
  for (const language of ["en", "de"]) {
    const t = translator(language);
    for (const key of [...MEASURE_GROUP_ORDER.map((g) => `measureGroup_${g}`), ...HISTORY_PERIODS.map((d) => `period_${d}`)]) {
      assert.notEqual(t(key), key, `${language}: ${key}`);
    }
  }
});

test("temperature chart series: points and medication oldest first", async () => {
  const { temperatureSeries } = await import("../../custom_components/roomflow_family/frontend/history.js");
  const rows = buildHistory({
    entries: [
      { id: "a", date: "2026-11-20", time: "08:00", values: { temperature: 39.1 }, temperature_status: { status: "fever", site: "ear" } },
      { id: "b", date: "2026-11-20", time: "11:00", values: { temperature: 37.6 } },
      { id: "c", date: "2026-11-20", time: "12:00", values: { weight: 9.4 } },
    ],
    events: [{ id: "m", type: "medication", time: "2026-11-20T08:10", kind: "medicine", label: "Ibuprofen" }],
    now,
  });
  const { points, doses } = temperatureSeries(rows);
  assert.deepEqual(points.map((p) => p.value), [39.1, 37.6]);
  assert.equal(points[0].zone, "outside");
  assert.equal(doses.length, 1);
  assert.ok(points[0].ms < doses[0].ms && doses[0].ms < points[1].ms);
});
