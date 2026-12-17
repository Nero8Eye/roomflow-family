import assert from "node:assert/strict";
import { test } from "node:test";

import { METRICS } from "../../custom_components/roomflow_family/frontend/model.js";
import { GERMAN_KEYS, TEXT_KEYS, translator } from "../../custom_components/roomflow_family/frontend/i18n.js";

test("German and English define the same keys", () => {
  assert.deepEqual([...GERMAN_KEYS].sort(), [...TEXT_KEYS].sort());
});

test("translator fills parameters and falls back to English", () => {
  assert.equal(translator("de")("dueIn", { n: 5 }), "noch 5 Tage");
  assert.equal(translator("en-GB")("dueIn", { n: 5 }), "5 days to go");
  assert.equal(translator("fr")("save"), "Save");
  assert.equal(translator("en")("unknownKey"), "unknownKey");
});

test("every metric has a name and measuring instructions in both languages", () => {
  for (const language of ["de", "en"]) {
    const t = translator(language);
    for (const { key } of METRICS) {
      assert.notEqual(t(`metric_${key}`), `metric_${key}`, `${language} name ${key}`);
      assert.notEqual(t(`help_${key}`), `help_${key}`, `${language} help ${key}`);
    }
  }
});
