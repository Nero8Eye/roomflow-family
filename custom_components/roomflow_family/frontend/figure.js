/* Geometry of the stylised body figures in centimetres (no DOM): landmarks and widths per kind of person. */

// Sibling modules are loaded with the same version query as this one so that a new release never mixes cached old files.
const query = new URL(import.meta.url).search;

const { ageYears, blend, clamp, growthShare } = await import(`./model.js${query}`);

// A body is roughly elliptical: its frontal width is about circumference / 2.59, limbs and neck about / 3.2, the head / 3.6.
const BODY_DIVISOR = 2.59;
const LIMB_DIVISOR = 3.2;
const HEAD_DIVISOR = 3.6;

/** Landmarks as fractions of the height measured from the top of the head (ankle: height of the ankle bone). */
const LANDMARKS = {
  newborn: { chin: 0.245, shoulder: 0.285, chest: 0.345, waist: 0.47, hip: 0.54, crotch: 0.585, ankle: 0.95, kneeRatio: 0.53, calfRatio: 0.73 },
  male: { chin: 0.13, shoulder: 0.185, chest: 0.265, waist: 0.385, hip: 0.5, crotch: 0.53, ankle: 0.955, kneeRatio: 0.435, calfRatio: 0.635 },
  female: { chin: 0.131, shoulder: 0.187, chest: 0.272, waist: 0.385, hip: 0.505, crotch: 0.535, ankle: 0.955, kneeRatio: 0.435, calfRatio: 0.635 },
};

/** Frontal widths (not circumferences) as fractions of the height. */
const WIDTHS = {
  newborn: { head: 0.19, neck: 0.12, shoulder: 0.245, chest: 0.255, waist: 0.26, hip: 0.24, upperArm: 0.08, wrist: 0.062, thigh: 0.13, knee: 0.1, calf: 0.095, ankle: 0.073, arm: 0.3 },
  male: { head: 0.089, neck: 0.067, shoulder: 0.255, chest: 0.217, waist: 0.182, hip: 0.206, upperArm: 0.058, wrist: 0.032, thigh: 0.105, knee: 0.073, calf: 0.071, ankle: 0.043, arm: 0.335 },
  female: { head: 0.092, neck: 0.062, shoulder: 0.228, chest: 0.205, waist: 0.164, hip: 0.227, upperArm: 0.055, wrist: 0.03, thigh: 0.115, knee: 0.075, calf: 0.07, ankle: 0.042, arm: 0.325 },
};

const FOOT_LENGTH = 0.15;
const HAND_LENGTH = 0.105;

const smoothstep = (x) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};

/** Kind of figure: group (baby under 2, child under 18, adult), sex and the key used for styling. */
export function figureKind(person) {
  const years = ageYears(person);
  const sex = person.sex === "male" || person.sex === "female" ? person.sex : "unknown";
  const group = years < 2 ? "baby" : years < 18 ? "child" : "adult";
  let key;
  if (group === "baby") key = "baby";
  else if (sex === "unknown") key = group;
  else if (group === "adult") key = sex === "male" ? "man" : "woman";
  else key = sex === "male" ? "boy" : "girl";
  return { group, sex, key, years };
}

function mix(table, years, sex) {
  const femaleness = sex === "female" ? 1 : sex === "male" ? 0 : 0.5;
  // The differences between the sexes only appear with puberty.
  const dimorphism = smoothstep((years - 9) / 8);
  const f = 0.5 + (femaleness - 0.5) * dimorphism;
  const share = growthShare(years);
  const result = {};
  for (const key of Object.keys(table.newborn)) {
    result[key] = blend(table.newborn[key], blend(table.male[key], table.female[key], f), share);
  }
  return result;
}

/**
 * Landmarks and widths of a figure in centimetres. `values` are the latest measurements by metric key; circumferences
 * set the widths, lengths set the lengths, and everything missing is estimated from the height, age and sex.
 * `measured` tells which parts come from real measurements.
 */
export function bodyModel({ height, years, sex, values = {} }) {
  const lm = mix(LANDMARKS, years, sex);
  const wd = mix(WIDTHS, years, sex);
  const has = (key) => typeof values[key] === "number" && values[key] > 0;
  const circ = (key, estimate, divisor) => (has(key) ? values[key] / divisor : estimate * height);

  const headW = circ("head", wd.head, HEAD_DIVISOR);
  const chestW = circ("chest", wd.chest, BODY_DIVISOR);
  const waistW = circ("waist", wd.waist, BODY_DIVISOR);
  const hipW = circ("hip", wd.hip, BODY_DIVISOR);
  // The belly sits between waist and hip; without a measurement it follows the waist and softens towards the hip.
  const bellyW = has("belly") ? values.belly / BODY_DIVISOR : waistW * 0.5 + blend(waistW, hipW, 0.5) * 0.5;
  const thighW = circ("thigh", wd.thigh, LIMB_DIVISOR);
  const kneeW = circ("knee", wd.knee, LIMB_DIVISOR);
  const calfW = circ("calf", wd.calf, LIMB_DIVISOR);
  const ankleW = circ("ankle", wd.ankle, LIMB_DIVISOR);
  const neckW = circ("neck", wd.neck, LIMB_DIVISOR);
  const upperArmW = circ("upper_arm", wd.upperArm, LIMB_DIVISOR);
  const wristW = circ("wrist", wd.wrist, LIMB_DIVISOR);
  const shoulderW = Math.max(has("shoulder") ? values.shoulder : wd.shoulder * height, chestW * 1.04);
  const gap = Math.max(hipW * 0.03, height * 0.004);
  // Two thighs plus the gap between them must fit into the hips.
  const hipWide = Math.max(hipW, 2 * thighW + gap);

  const crotch = has("inseam") ? Math.max(height - values.inseam, height * 0.3) : lm.crotch * height;
  const ankle = lm.ankle * height;
  const knee = crotch + lm.kneeRatio * (ankle - crotch);
  const calf = crotch + lm.calfRatio * (ankle - crotch);
  const waist = lm.waist * height;
  const hip = Math.min(lm.hip * height, crotch - height * 0.012);
  const y = {
    chin: lm.chin * height,
    shoulder: lm.shoulder * height,
    chest: lm.chest * height,
    waist,
    belly: blend(waist, hip, 0.45),
    hip,
    crotch,
    thigh: crotch + (ankle - crotch) * 0.07,
    knee,
    calf,
    ankle,
    floor: height,
  };

  return {
    height,
    y,
    headW,
    headH: y.chin,
    neckW,
    shoulderW,
    chestW,
    waistW,
    bellyW,
    hipW: hipWide,
    thighW,
    kneeW,
    calfW,
    ankleW,
    upperArmW,
    wristW,
    armLength: has("arm_length") ? values.arm_length : wd.arm * height,
    handLength: HAND_LENGTH * height,
    footLength: FOOT_LENGTH * height,
    gap,
    measured: Object.fromEntries(
      ["head", "neck", "shoulder", "chest", "waist", "belly", "hip", "upper_arm", "wrist", "arm_length", "thigh", "knee", "calf", "ankle", "inseam"].map(
        (key) => [key, has(key)],
      ),
    ),
  };
}

/** Horizontal centre line of a leg at the given y (the legs lean slightly towards each other down to the ankles). */
export function legCenter(model, y) {
  const top = model.gap / 2 + model.thighW / 2;
  const bottom = model.gap / 2 + model.ankleW / 2 + (model.thighW - model.ankleW) * 0.12;
  const t = clamp((y - model.y.thigh) / (model.y.ankle - model.y.thigh), 0, 1);
  return blend(top, bottom, t);
}

/** Width of a leg at y, interpolated between the thigh, knee, calf and ankle widths. */
export function legWidth(model, y) {
  const keys = [
    [model.y.thigh, model.thighW],
    [model.y.knee, model.kneeW],
    [model.y.calf, model.calfW],
    [model.y.ankle, model.ankleW],
  ];
  if (y <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i += 1) {
    if (y <= keys[i][0]) {
      const [y0, w0] = keys[i - 1];
      const [y1, w1] = keys[i];
      return blend(w0, w1, (y - y0) / (y1 - y0));
    }
  }
  return keys[keys.length - 1][1];
}

/** Half width of the torso at y (chest, waist, belly and hips). */
export function torsoHalfWidth(model, y) {
  const keys = [
    [model.y.shoulder, model.shoulderW / 2],
    [model.y.chest, model.chestW / 2],
    [model.y.waist, model.waistW / 2],
    [model.y.belly, model.bellyW / 2],
    [model.y.hip, model.hipW / 2],
    [model.y.crotch, model.hipW / 2 * 0.94],
  ].sort((a, b) => a[0] - b[0]);
  if (y <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i += 1) {
    if (y <= keys[i][0]) {
      const [y0, w0] = keys[i - 1];
      const [y1, w1] = keys[i];
      return blend(w0, w1, (y - y0) / (y1 - y0));
    }
  }
  return keys[keys.length - 1][1];
}

/** Largest half width of the figure including the arms, used to place labels beside it. */
export function maxHalfWidth(model) {
  return Math.max(model.shoulderW / 2 + model.upperArmW, model.hipW / 2, model.headW / 2);
}
