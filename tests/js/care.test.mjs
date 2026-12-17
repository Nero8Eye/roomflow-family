import assert from "node:assert/strict";
import { test } from "node:test";

import { lastByType, templateFrom } from "../../custom_components/roomflow_family/frontend/diary.js";
import { growthReviewRows } from "../../custom_components/roomflow_family/frontend/sections.js";
import { historyReport } from "../../custom_components/roomflow_family/frontend/history.js";
import { translator } from "../../custom_components/roomflow_family/frontend/i18n.js";

const t = translator("de");

test("like last time: values of the last entry, the other breast, no identity", () => {
  const events = [
    { id: "1", type: "feeding", time: "2026-11-20T08:00", kind: "breast", side: "left", duration_min: 15, note: "x" },
    { id: "2", type: "feeding", time: "2026-11-20T11:00", kind: "bottle", amount_ml: 120 },
    { id: "3", type: "diaper", time: "2026-11-20T11:05", urine: true, stool: false },
  ];
  const last = lastByType(events);
  assert.equal(last.feeding.id, "2");
  assert.deepEqual(templateFrom("feeding", last.feeding), { type: "feeding", kind: "bottle", amount_ml: 120 });
  assert.equal(templateFrom("feeding", events[0]).side, "right");
  assert.equal(templateFrom("feeding", events[0]).note, undefined);
  assert.equal(templateFrom("diaper", last.diaper), null);
  assert.deepEqual(templateFrom("bilirubin", { type: "bilirubin", value: 120, unit: "umol", time: "x" }), { unit: "umol" });
});

test("growth review: change, grams per day and percentile trend", () => {
  const person = {
    age: { total_days: 380 },
    latest: {
      weight: { value: 9.4, date: "2026-11-01", change: 0.35, previous_date: "2026-10-01", percentile: 48, previous_percentile: 45 },
      height: { value: 76, date: "2026-11-01", change: 2, previous_date: "2026-10-01", percentile: 70, previous_percentile: 40 },
      head: { value: 46, date: "2026-11-01", change: null, previous_date: null },
    },
  };
  const rows = growthReviewRows(person, t, "de");
  assert.equal(rows.length, 2);
  assert.match(rows[0].text, /Gewicht \+350 g seit 01\.10\.2026 \(31 Tage\) · ≈ 11 g pro Tag · Perzentile 45 → 48, stabil/);
  assert.equal(rows[0].zone, "normal");
  assert.match(rows[1].text, /deutlich steigend/);
  assert.equal(rows[1].zone, "outside");
});

test("the report escapes text and lists rows oldest first", () => {
  const rows = [
    { kind: "event", date: "2026-11-20", time: "08:15", event: { type: "medication", kind: "medicine", label: "<Ibu>", dose: "2,5 ml", time: "2026-11-20T08:15" } },
    { kind: "entry", date: "2026-11-20", time: "08:00", metrics: ["temperature"], entry: { values: { temperature: 39 } } },
  ];
  const html = historyReport({ person: { name: "Luca" }, rows, facts: ["Geboren 02.11.2025"], period: "Zeitraum: Alles", t, language: "de" });
  assert.ok(html.includes("&lt;Ibu&gt;") && !html.includes("<Ibu>"));
  assert.ok(html.indexOf("08:00") < html.indexOf("08:15"));
  assert.ok(html.startsWith("<!DOCTYPE html>"));
});

test("timers: running sleep and feeding, elapsed time", async () => {
  const { elapsedText, runningTimers } = await import("../../custom_components/roomflow_family/frontend/diary.js");
  const events = [
    { id: "a", type: "sleep", time: "2026-11-23T19:00", end: "2026-11-23T19:40" },
    { id: "b", type: "sleep", time: "2026-11-23T20:00" },
    { id: "c", type: "feeding", kind: "breast", side: "left", time: "2026-11-23T20:30", running: true },
  ];
  const running = runningTimers(events);
  assert.equal(running.sleep.id, "b");
  assert.equal(running.feeding.id, "c");
  assert.equal(runningTimers([]).feeding, null);
  assert.equal(elapsedText("2026-11-23T20:30", new Date(2026, 10, 23, 20, 42, 5)), "12:05");
  assert.equal(elapsedText("2026-11-23T19:00", new Date(2026, 10, 23, 20, 42, 5)), "1:42:05");
});
