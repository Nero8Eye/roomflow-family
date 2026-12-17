import assert from "node:assert/strict";
import { test } from "node:test";

import { categoryOf, dailyStats, feedingSessions, timelineSegments } from "../../custom_components/roomflow_family/frontend/insights.js";
import { historyCsv } from "../../custom_components/roomflow_family/frontend/history.js";
import { sinceText, startActions } from "../../custom_components/roomflow_family/frontend/app.js";
import { translator } from "../../custom_components/roomflow_family/frontend/i18n.js";
import { EVENT_TYPES } from "../../custom_components/roomflow_family/frontend/model.js";

const t = translator("de");
const now = new Date(2026, 10, 23, 12, 0);

test("overview: a night sleep is split at midnight, running timers end now, marks are short", () => {
  const events = [
    { id: "s", type: "sleep", time: "2026-11-22T20:00", end: "2026-11-23T06:30" },
    { id: "f", type: "feeding", kind: "breast", side: "left", time: "2026-11-23T11:40", running: true },
    { id: "d", type: "diaper", time: "2026-11-23T09:00", urine: true, stool: false },
  ];
  const segments = timelineSegments(events, "2026-11-22", 2, now);
  const sleep = segments.filter((seg) => seg.event.id === "s");
  assert.deepEqual(sleep.map((seg) => [seg.day, seg.from, seg.to]), [[0, 1200, 1440], [1, 0, 390]]);
  const feeding = segments.find((seg) => seg.event.id === "f");
  assert.deepEqual([feeding.from, feeding.to, feeding.category], [700, 720, "left"]);
  assert.equal(segments.find((seg) => seg.event.id === "d").mark, true);
  assert.equal(categoryOf({ type: "medication" }), "health");
});

test("statistics per day and feeding sessions", () => {
  const events = [
    { type: "feeding", kind: "breast", side: "left", time: "2026-11-23T06:00", duration_min: 10 },
    { type: "feeding", kind: "breast", side: "right", time: "2026-11-23T06:15", duration_min: 8 },
    { type: "feeding", kind: "bottle", time: "2026-11-23T10:00", amount_ml: 120 },
    { type: "sleep", time: "2026-11-23T09:00", end: "2026-11-23T10:00" },
    { type: "diaper", time: "2026-11-23T08:00", urine: true, stool: true },
    { type: "diaper", time: "2026-11-23T11:00", urine: false, stool: false },
    { type: "pumping", time: "2026-11-23T07:00", amount_ml: 90 },
  ];
  const rows = dailyStats(events, 3, now);
  assert.equal(rows.length, 3);
  const today = rows[2];
  assert.deepEqual(
    [today.left, today.right, today.bottle, today.sessions, today.milk_ml, today.breast_min, today.nap_min, today.urine, today.stool, today.dry, today.pumped_ml],
    [1, 1, 1, 2, 120, 18, 60, 1, 1, 1, 90],
  );
  assert.equal(feedingSessions([]), 0);
});

test("CSV export: semicolons, quoting and oldest first", () => {
  const rows = [
    { kind: "event", date: "2026-11-23", time: "10:00", event: { type: "feeding", kind: "bottle", amount_ml: 120, time: "2026-11-23T10:00", note: 'mit "Brei"; satt' } },
    { kind: "event", date: "2026-11-23", time: "08:00", event: { type: "diaper", urine: true, stool: false, time: "2026-11-23T08:00" } },
  ];
  const csv = historyCsv(rows, t, "de");
  const lines = csv.replace("﻿", "").trim().split("\r\n");
  assert.equal(lines[0], "Datum;Uhrzeit;Ende;Art;Beschreibung;ml;min;Notiz");
  assert.ok(lines[1].startsWith("2026-11-23;08:00;;Windel;Urin"));
  assert.ok(lines[2].endsWith(';120;;"mit ""Brei""; satt"'));
});

test("start actions and time since", () => {
  const actions = startActions(t);
  assert.ok(actions.length >= 20);
  assert.equal(new Set(actions.map((a) => a.key)).size, actions.length);
  for (const action of actions) if (action.event) assert.ok(EVENT_TYPES.includes(action.event.type), action.key);
  const last = actions.find((a) => a.key === "urine").last([{ type: "diaper", urine: true, time: "2026-11-23T11:30" }, { type: "diaper", urine: false, time: "2026-11-23T11:50" }]);
  assert.equal(last, "2026-11-23T11:30");
  assert.equal(sinceText("2026-11-23T11:30", now, t), "vor 30 min");
  assert.equal(sinceText("2026-11-23T07:00", now, t), "vor 5 h");
  assert.equal(sinceText("2026-11-20T12:00", now, t), "vor 3 T.");
  assert.equal(sinceText(null, now, t), "noch nie");
});
