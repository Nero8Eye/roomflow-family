import assert from "node:assert/strict";
import { test } from "node:test";

import { bodyModel, figureKind, legCenter, legWidth, maxHalfWidth, torsoHalfWidth } from "../../custom_components/roomflow_family/frontend/figure.js";

const person = (sex, years) => ({ sex, status: "born", age: { total_days: years * 365.25 } });

test("figure kind follows age and sex", () => {
  assert.equal(figureKind(person("male", 1)).key, "baby");
  assert.equal(figureKind(person("female", 1)).key, "baby");
  assert.equal(figureKind(person("male", 6)).key, "boy");
  assert.equal(figureKind(person("female", 6)).key, "girl");
  assert.equal(figureKind(person("male", 35)).key, "man");
  assert.equal(figureKind(person("female", 35)).key, "woman");
  assert.equal(figureKind(person("unknown", 35)).key, "adult");
  assert.equal(figureKind(person("unknown", 7)).key, "child");
});

test("landmarks run from head to floor in order", () => {
  for (const [sex, years, height] of [["male", 35, 182], ["female", 35, 168], ["male", 6, 118], ["female", 1, 76], ["male", 0, 50]]) {
    const { y } = bodyModel({ height, years, sex });
    const order = ["chin", "shoulder", "chest", "waist", "hip", "crotch", "thigh", "knee", "calf", "ankle", "floor"];
    for (let i = 1; i < order.length; i += 1) assert.ok(y[order[i]] > y[order[i - 1]], `${order[i]} below ${order[i - 1]} (${sex} ${years})`);
  }
});

test("adult men and women differ in the usual ways", () => {
  const man = bodyModel({ height: 175, years: 35, sex: "male" });
  const woman = bodyModel({ height: 175, years: 35, sex: "female" });
  assert.ok(man.shoulderW > woman.shoulderW, "men have broader shoulders");
  assert.ok(woman.hipW / woman.waistW > man.hipW / man.waistW, "women have the stronger waist-to-hip difference");
  const girl = bodyModel({ height: 120, years: 6, sex: "female" });
  const boy = bodyModel({ height: 120, years: 6, sex: "male" });
  assert.ok(Math.abs(girl.shoulderW - boy.shoulderW) < 0.5, "children of both sexes look alike before puberty");
});

test("babies have big heads and short legs", () => {
  const baby = bodyModel({ height: 75, years: 1, sex: "male" });
  const adult = bodyModel({ height: 180, years: 35, sex: "male" });
  assert.ok(baby.headH / baby.height > 0.2);
  assert.ok(adult.headH / adult.height < 0.15);
  assert.ok((baby.height - baby.y.crotch) / baby.height < (adult.height - adult.y.crotch) / adult.height);
});

test("measurements override the estimates", () => {
  const values = { head: 57, chest: 100, waist: 90, belly: 95, hip: 98, neck: 38, shoulder: 48, thigh: 58, knee: 40, calf: 38, ankle: 23, upper_arm: 33, wrist: 18, arm_length: 62, inseam: 84 };
  const m = bodyModel({ height: 180, years: 35, sex: "male", values });
  assert.ok(Math.abs(m.headW - 57 / 3.6) < 1e-9);
  assert.ok(Math.abs(m.chestW - 100 / 2.59) < 1e-9);
  assert.ok(Math.abs(m.bellyW - 95 / 2.59) < 1e-9);
  assert.equal(m.shoulderW, 48);
  assert.equal(m.armLength, 62);
  assert.equal(m.y.crotch, 180 - 84);
  assert.ok(Math.abs(m.thighW - 58 / 3.2) < 1e-9);
  assert.ok(Object.values(m.measured).every(Boolean));
  const estimated = bodyModel({ height: 180, years: 35, sex: "male" });
  assert.ok(Object.values(estimated.measured).every((flag) => !flag));
});

test("the hips are wide enough for both thighs and legs never cross", () => {
  const m = bodyModel({ height: 170, years: 30, sex: "female", values: { hip: 80, thigh: 70 } });
  assert.ok(m.hipW >= 2 * m.thighW + m.gap - 1e-9);
  for (let y = m.y.thigh; y <= m.y.ankle; y += 5) {
    assert.ok(legCenter(m, y) - legWidth(m, y) / 2 >= m.gap / 2 - 1.5, `legs cross at ${y}`);
  }
  assert.ok(torsoHalfWidth(m, m.y.waist) > 0);
  assert.ok(maxHalfWidth(m) >= m.hipW / 2);
});
