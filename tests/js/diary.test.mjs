import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import {
  ACTIVITY_KINDS, EVENT_TYPES, FEEDING_KINDS, MEDICATION_KINDS, SIDES,
} from "../../custom_components/roomflow_family/frontend/model.js";
import { translator } from "../../custom_components/roomflow_family/frontend/i18n.js";
import { describeEvent } from "../../custom_components/roomflow_family/frontend/diary.js";

const backend = readFileSync(new URL("../../custom_components/roomflow_family/diary.py", import.meta.url), "utf8");

/** The tuple assigned to a constant in diary.py, for example EVENT_TYPES = ("a", "b"). */
function pythonTuple(name) {
  const match = backend.match(new RegExp(`^${name} = \\(([^)]*)\\)`, "m"));
  assert.ok(match, `${name} not found`);
  return [...match[1].matchAll(/"([a-z_]+)"/g)].map((m) => m[1]);
}

test("event kinds match the backend", () => {
  assert.deepEqual(EVENT_TYPES, pythonTuple("EVENT_TYPES"));
  assert.deepEqual(FEEDING_KINDS, pythonTuple("FEEDING_KINDS"));
  assert.deepEqual(SIDES, pythonTuple("SIDES"));
  assert.deepEqual(MEDICATION_KINDS, pythonTuple("MEDICATION_KINDS"));
  assert.deepEqual(ACTIVITY_KINDS, pythonTuple("ACTIVITY_KINDS"));
});

test("every event type and kind has a text in both languages", () => {
  const keys = [
    ...EVENT_TYPES.map((v) => `diaryType_${v}`),
    ...FEEDING_KINDS.map((v) => `feedKind_${v}`),
    ...SIDES.map((v) => `side_${v}`),
    ...MEDICATION_KINDS.map((v) => `medKind_${v}`),
    ...ACTIVITY_KINDS.map((v) => `activityKind_${v}`),
  ];
  for (const language of ["en", "de"]) {
    const t = translator(language);
    for (const key of keys) assert.notEqual(t(key), key, `${language}: ${key}`);
  }
});

test("events are described in one line", () => {
  const t = translator("de");
  assert.equal(describeEvent({ type: "feeding", kind: "breast", side: "left", duration_min: 15 }, t, "de"), "Brust · Links · 15 min");
  assert.equal(describeEvent({ type: "pumping", side: "both", amount_ml: 90 }, t, "de"), "Beide · 90 ml");
  assert.equal(describeEvent({ type: "medication", kind: "vitamin", label: "Vitamin D", dose: "1 Tropfen" }, t, "de"), "Vitamin · Vitamin D · 1 Tropfen");
  assert.equal(describeEvent({ type: "activity", kind: "walk", duration_min: 45 }, t, "de"), "Spaziergang · 45 min");
  assert.match(describeEvent({ type: "sleep", time: "2026-11-11T13:00", end: "2026-11-11T14:30" }, t, "de"), /13:00–14:30 · 1 h 30 min/);
});
