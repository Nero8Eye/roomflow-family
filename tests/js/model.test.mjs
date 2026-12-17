import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import {
  METRICS,
  METRIC_GROUPS,
  formatMinutes,
  groupByDay,
  inDiary,
  sleepMinutes,
  temperatureZone,
  timeOf,
  isRelevant,
  bmi,
  dayNumber,
  formatDate,
  formatValue,
  growthPoints,
  growthShare,
  initialPerson,
  initials,
  latestOf,
  linearScale,
  metricsWithData,
  monthTicks,
  niceTicks,
  parseNumberInput,
  percentileLabel,
  percentileZone,
  personKind,
  spreadLabels,
  toIso,
} from "../../custom_components/roomflow_family/frontend/model.js";

test("niceTicks covers the range with round steps", () => {
  const result = niceTicks(3.3, 12.4, 5);
  assert.equal(result.min, 2);
  assert.equal(result.max, 14);
  assert.deepEqual(result.ticks, [2, 4, 6, 8, 10, 12, 14]);
  const flat = niceTicks(5, 5);
  assert.ok(flat.max > flat.min);
});

test("niceTicks avoids floating point noise", () => {
  const result = niceTicks(0.1, 0.9, 4);
  for (const tick of result.ticks) assert.equal(tick, Number(tick.toFixed(10)));
});

test("linearScale maps the domain", () => {
  const scale = linearScale(0, 10, 100, 200);
  assert.equal(scale(0), 100);
  assert.equal(scale(5), 150);
  assert.equal(scale(10), 200);
});

test("monthTicks returns month starts inside the range and thins out long ranges", () => {
  const first = dayNumber("2025-11-15");
  const last = dayNumber("2026-11-10");
  const ticks = monthTicks(first, last, 6);
  assert.ok(ticks.length >= 2 && ticks.length <= 7);
  for (const tick of ticks) {
    assert.ok(tick >= first && tick <= last);
    assert.equal(new Date(tick * 86400000).getUTCDate(), 1);
  }
});

test("percentile labels and zones", () => {
  assert.equal(percentileLabel(0.1), "<1");
  assert.equal(percentileLabel(99.9), ">99");
  assert.equal(percentileLabel(52.6), "53");
  assert.equal(percentileLabel(null), "");
  assert.equal(percentileZone(50), "normal");
  assert.equal(percentileZone(10), "edge");
  assert.equal(percentileZone(90), "edge");
  assert.equal(percentileZone(2), "outside");
  assert.equal(percentileZone(98), "outside");
  assert.equal(percentileZone(null), "none");
});

test("number input parsing accepts comma and rejects junk", () => {
  assert.equal(parseNumberInput("9,6"), 9.6);
  assert.equal(parseNumberInput(" 12 "), 12);
  assert.equal(parseNumberInput(""), null);
  assert.equal(parseNumberInput("abc"), null);
});

test("dates are formatted and converted without timezone shifts", () => {
  assert.equal(toIso(new Date(2026, 10, 10, 23, 59)), "2026-11-10");
  assert.equal(formatDate("2026-11-10", "de"), "10.11.2026");
  assert.equal(dayNumber("2026-11-11") - dayNumber("2026-11-10"), 1);
});

test("values are formatted with units", () => {
  assert.equal(formatValue("weight", 9.6, "en"), "9.6 kg");
  assert.equal(formatValue("height", 75.7, "de"), "75,7 cm");
  assert.equal(formatValue("bra", "75B", "en"), "75B");
  assert.equal(formatValue("shoe", 38.5, "en"), "38.5");
  assert.equal(formatValue("weight", undefined, "en"), "–");
});

test("people helpers", () => {
  assert.equal(initials("Jana Carol"), "JC");
  assert.equal(initials("luca"), "LU");
  assert.equal(personKind({ status: "unborn" }), "unborn");
  assert.equal(personKind({ status: "born", age: { total_days: 365 } }), "baby");
  assert.equal(personKind({ status: "born", age: { total_days: 365 * 8 } }), "child");
  assert.equal(personKind({ status: "born", age: { total_days: 365 * 34 } }), "adult");
  const people = [
    { id: "a", status: "unborn" },
    { id: "b", status: "born", user_id: "u1" },
    { id: "c", status: "born", user_id: "u2" },
  ];
  assert.equal(initialPerson(people, "u2", null), "c");
  assert.equal(initialPerson(people, "zz", null), "b");
  assert.equal(initialPerson(people, "u2", "a"), "a");
  assert.equal(initialPerson(people, "u2", "gone"), "c");
});

test("latestOf and metricsWithData", () => {
  const entries = [
    { id: "1", date: "2026-01-01", values: { weight: 60, bra: "75B" } },
    { id: "2", date: "2026-02-01", values: { weight: 61 } },
  ];
  assert.equal(latestOf(entries, "weight").value, 61);
  assert.equal(latestOf(entries, "bra").value, "75B");
  assert.equal(latestOf(entries, "head"), null);
  assert.deepEqual(metricsWithData(entries), ["weight"]);
  assert.deepEqual(metricsWithData(entries, ["number", "text"]), ["weight", "bra"]);
});

test("growthPoints needs the age of the entry", () => {
  const entries = [
    { id: "1", date: "2026-01-01", age_months: 2, values: { weight: 5.5 }, percentiles: { weight: { percentile: 48 } } },
    { id: "2", date: "2026-01-02", values: { weight: 5.6 } },
    { id: "3", date: "2026-03-01", age_months: 4, values: { height: 60 } },
  ];
  const points = growthPoints(entries, "weight");
  assert.equal(points.length, 1);
  assert.deepEqual(points[0], { x: 2, y: 5.5, percentile: 48, date: "2026-01-01", id: "1" });
});

test("bmi", () => {
  assert.ok(Math.abs(bmi(70, 175) - 22.857) < 0.01);
  assert.equal(bmi(null, 170), null);
});

test("growthShare goes from newborn to adult", () => {
  assert.equal(growthShare(0), 0);
  assert.equal(growthShare(18), 1);
  assert.equal(growthShare(40), 1);
  assert.ok(growthShare(1) > 0.1 && growthShare(1) < 0.3);
});

test("spreadLabels keeps order and distance inside the bounds", () => {
  const result = spreadLabels([100, 102, 104, 300], 14, 10, 400);
  for (let i = 1; i < 3; i += 1) assert.ok(result[i] - result[i - 1] >= 14 - 1e-9);
  assert.equal(result[3], 300);
  const crowded = spreadLabels([395, 396, 397], 14, 10, 400);
  assert.ok(Math.max(...crowded) <= 400 && Math.min(...crowded) >= 10);
  assert.ok(crowded[1] - crowded[0] >= 14 - 1e-9 && crowded[2] - crowded[1] >= 14 - 1e-9);
  const reversed = spreadLabels([300, 100], 14, 10, 400);
  assert.deepEqual(reversed, [300, 100]);
});

test("metric table matches the backend order", () => {
  const source = readFileSync(new URL("../../custom_components/roomflow_family/const.py", import.meta.url), "utf8");
  const block = source.match(/METRIC_ORDER = \(([\s\S]*?)\)/)[1];
  const backend = [...block.matchAll(/"(\w+)"/g)].map((match) => match[1]);
  assert.deepEqual(METRICS.map((m) => m.key), backend);
  assert.equal(formatValue("fetal_weight", 1750.4, "en"), "1,750 g");
  assert.equal(formatValue("bra", "75B", "en"), "75B");
  assert.ok(METRICS.every((m) => METRIC_GROUPS.includes(m.group)));
});

test("every born person can record every size, the unborn only ultrasound values", () => {
  const born = (sex, days) => ({ status: "born", sex, age: { total_days: days }, latest: {} });
  const unborn = { status: "unborn", sex: "unknown", latest: {} };
  for (const person of [born("female", 365.25 * 30), born("male", 365.25 * 30), born("unknown", 180)]) {
    for (const key of ["bra", "underbust", "dress", "shoe_heels", "ring_left", "ring_right", "socks", "height"]) {
      assert.equal(isRelevant(person, key), true, key);
    }
    assert.equal(isRelevant(person, "fetal_weight"), false);
  }
  assert.equal(isRelevant(unborn, "fetal_weight"), true);
  assert.equal(isRelevant(unborn, "height"), false);
});

test("diary helpers", () => {
  const events = [
    { id: "a", type: "feeding", time: "2026-11-10T21:00" },
    { id: "b", type: "sleep", time: "2026-11-11T13:00", end: "2026-11-11T14:30" },
    { id: "c", type: "diaper", time: "2026-11-11T08:15" },
  ];
  const days = groupByDay(events);
  assert.deepEqual(days.map((d) => d.day), ["2026-11-11", "2026-11-10"]);
  assert.deepEqual(days[0].events.map((e) => e.id), ["b", "c"]);
  assert.equal(sleepMinutes(events[1]), 90);
  assert.equal(sleepMinutes({ type: "sleep", time: "2026-11-11T13:00" }), 0);
  assert.equal(formatMinutes(90), "1 h 30 min");
  assert.equal(formatMinutes(120), "2 h");
  assert.equal(formatMinutes(45), "45 min");
  assert.equal(timeOf("2026-11-11T08:15"), "08:15");
  const child = (years) => ({ status: "born", age: { total_days: 365.25 * years } });
  assert.equal(inDiary(child(1)), true);
  assert.equal(inDiary(child(6)), false);
  assert.equal(inDiary({ status: "unborn" }), false);
  assert.equal(temperatureZone("normal"), "normal");
  assert.equal(temperatureZone("fever"), "outside");
  assert.equal(formatValue("bp_systolic", 121.4, "en"), "121 mmHg");
  assert.equal(formatValue("temperature", 37.45, "en"), "37.5 °C");
});
