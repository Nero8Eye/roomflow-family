/* Measuring instructions: a small illustration (where on the body, or what to look at) and a short text per value. */

// Sibling modules are loaded with the same version query as this one so that a new release never mixes cached old files.
const query = new URL(import.meta.url).search;

const { h, s } = await import(`./dom.js${query}`);
const { bodyModel, figureKind } = await import(`./figure.js${query}`);
const { armAxis, armPath, bodyOutline, figureGroup, heightOf, measurementSegments } = await import(`./body.js${query}`);

const fix = (value) => Number(value).toFixed(2);

// Circumferences are shown as a ring around the part; lengths only as a line.
const LENGTH_KEYS = new Set(["shoulder", "arm_length", "inseam"]);

/** Half of the visible height as a fraction of the body height, per measured part. */
const LINE_ZOOM = {
  head: 0.09, neck: 0.12, shoulder: 0.15, chest: 0.16, underbust: 0.16, waist: 0.16, belly: 0.16, hip: 0.17,
  upper_arm: 0.12, wrist: 0.09, arm_length: 0.27, thigh: 0.13, knee: 0.1, calf: 0.1, ankle: 0.08, inseam: 0.27,
};
const CENTERED_ON_SEGMENT = new Set(["upper_arm", "wrist", "arm_length", "thigh", "knee", "calf", "ankle", "inseam"]);

/** Highlighted body zones in cm for clothing sizes, and the visible area around them. */
const ZONES = {
  top: (m, a) => ({
    rects: [[m.y.shoulder - m.height * 0.02, m.y.hip], [m.y.shoulder, a.start.y + m.armLength * 0.45]],
    view: { cy: (m.y.shoulder + m.y.hip) / 2, half: 0.25 },
  }),
  jacket: (m, a) => ({
    rects: [[m.y.shoulder - m.height * 0.02, m.y.hip + m.height * 0.05], [m.y.shoulder, a.start.y + m.armLength]],
    view: { cy: (m.y.shoulder + m.y.hip) / 2 + m.height * 0.05, half: 0.3 },
  }),
  dress: (m) => ({
    rects: [[m.y.shoulder - m.height * 0.02, m.y.knee]],
    view: { cy: (m.y.shoulder + m.y.knee) / 2, half: 0.33 },
  }),
  pants: (m) => ({
    rects: [[m.y.waist - m.height * 0.02, m.y.floor]],
    view: { cy: (m.y.waist + m.y.ankle) / 2, half: 0.33 },
  }),
  underwear: (m) => ({
    rects: [[m.y.hip - m.height * 0.03, m.y.crotch + m.height * 0.05]],
    view: { cy: (m.y.hip + m.y.crotch) / 2, half: 0.13 },
  }),
  bra: (m) => ({
    rects: [[m.y.chest - m.height * 0.03, m.y.chest + m.height * 0.045]],
    view: { cy: m.y.chest + m.height * 0.01, half: 0.13 },
  }),
  socks: (m) => ({
    rects: [[m.y.calf + (m.y.ankle - m.y.calf) * 0.3, m.y.floor + 1]],
    view: { cy: (m.y.calf + m.y.floor) / 2, half: 0.12 },
  }),
  gloves: (m, a) => ({
    rects: [[a.start.y + m.armLength * 0.97, a.start.y + m.armLength + m.handLength + 2]],
    view: { cx: a.start.x + a.dir.x * (m.armLength + m.handLength / 2), cy: a.start.y + a.dir.y * (m.armLength + m.handLength / 2), half: 0.12 },
  }),
  hat: (m) => ({
    rects: [[-5, m.headH * 0.42]],
    view: { cx: 0, cy: m.headH * 0.3, half: 0.09 },
  }),
};
ZONES.pants_length = ZONES.pants;

let clipCounter = 0;

function frame(view, extra = {}) {
  return s("svg", { class: "help-svg", viewBox: view, role: "img", ...extra });
}

/** The neutral figure of the person (no measured values) with a highlighted part. */
function figureIllustration(person, key) {
  const kind = figureKind(person);
  const { cm } = heightOf(person);
  const m = bodyModel({ height: cm, years: kind.years, sex: kind.sex });
  const arm = armAxis(m, -1, kind.group);
  const segment = measurementSegments(m, kind).find((line) => line.key === key);
  const overlay = [];
  let view;

  if (key === "height") {
    const x = m.shoulderW * 0.75;
    overlay.push(
      s("line", { class: "help-line", x1: fix(x), y1: 0, x2: fix(x), y2: fix(m.height) }),
      s("line", { class: "help-line", x1: fix(x - m.height * 0.03), y1: 0, x2: fix(x + m.height * 0.03), y2: 0 }),
      s("line", { class: "help-line", x1: fix(x - m.height * 0.03), y1: fix(m.height), x2: fix(x + m.height * 0.03), y2: fix(m.height) }),
    );
    view = { cx: 0, cy: m.height / 2, halfHeight: m.height / 2 + m.height * 0.03, aspect: 0.55 };
  } else if (segment) {
    const midX = (segment.x0 + segment.x1) / 2;
    const midY = (segment.y0 + segment.y1) / 2;
    overlay.push(s("line", { class: "help-line", x1: fix(segment.x0), y1: fix(segment.y0), x2: fix(segment.x1), y2: fix(segment.y1) }));
    if (!LENGTH_KEYS.has(key)) {
      const length = Math.hypot(segment.x1 - segment.x0, segment.y1 - segment.y0);
      const angle = (Math.atan2(segment.y1 - segment.y0, segment.x1 - segment.x0) * 180) / Math.PI;
      overlay.push(
        s("ellipse", {
          class: "help-ring",
          cx: fix(midX),
          cy: fix(midY),
          rx: fix(length / 2),
          ry: fix(Math.max(length * 0.2, m.height * 0.008)),
          transform: `rotate(${fix(angle)} ${fix(midX)} ${fix(midY)})`,
        }),
      );
    }
    view = { cx: key === "arm_length" ? midX * 0.7 : CENTERED_ON_SEGMENT.has(key) ? midX : 0, cy: key === "head" ? m.headH / 2 : midY, halfHeight: LINE_ZOOM[key] * m.height };
  } else {
    const zone = ZONES[key](m, arm);
    clipCounter += 1;
    const clipId = `rf-help-clip-${clipCounter}`;
    const clip = s(
      "clipPath",
      { id: clipId },
      s("path", { d: bodyOutline(m) }),
      s("path", { d: armPath(m, -1, kind.group) }),
      s("path", { d: armPath(m, 1, kind.group) }),
      s("ellipse", { cx: 0, cy: fix(m.headH / 2), rx: fix(m.headW / 2), ry: fix(m.headH / 2) }),
    );
    const zoneGroup = s("g", { class: "help-zones", "clip-path": `url(#${clipId})` });
    for (const [y0, y1] of zone.rects) {
      zoneGroup.append(s("rect", { class: "help-zone", x: fix(-m.height), y: fix(y0), width: fix(2 * m.height), height: fix(y1 - y0) }));
    }
    overlay.push(clip, zoneGroup);
    if (key === "pants_length") {
      const innerAnkle = Math.max(m.gap / 2 + 0.3, 0);
      overlay.push(s("line", { class: "help-line", x1: fix(innerAnkle), y1: fix(m.y.crotch), x2: fix(innerAnkle), y2: fix(m.y.floor) }));
    }
    view = { cx: 0, ...zone.view, halfHeight: zone.view.half * m.height };
  }

  const halfHeight = view.halfHeight;
  const halfWidth = halfHeight * (view.aspect || 1);
  const box = [view.cx - halfWidth, view.cy - halfHeight, 2 * halfWidth, 2 * halfHeight].map(fix).join(" ");
  const svg = frame(box);
  svg.append(figureGroup(m, kind), ...overlay);
  return svg;
}

const accentLine = (x1, y1, x2, y2) => s("line", { class: "help-line", x1, y1, x2, y2 });

/** A foot length measured on a flat shoe or on a high-heeled shoe. */
function shoeIllustration(heels) {
  const svg = frame("0 0 170 110");
  const outline = heels
    ? "M26 36 Q22 54 36 64 L33 86 L40 86 L52 68 Q80 80 110 84 Q146 88 148 80 Q148 70 126 62 Q100 54 84 44 Q60 34 40 34 Q30 32 26 36 Z"
    : "M22 84 L22 48 Q22 38 34 38 Q60 38 78 44 Q104 54 128 62 Q150 66 150 78 Q150 84 142 84 Z";
  svg.append(
    s("path", { class: "help-shape", d: outline }),
    s("line", { class: "help-ground", x1: 10, y1: 86, x2: 160, y2: 86 }),
    accentLine(heels ? 33 : 22, 98, 150, 98),
    accentLine(heels ? 33 : 22, 93, heels ? 33 : 22, 103),
    accentLine(150, 93, 150, 103),
  );
  return svg;
}

/** The back of a hand with the ring finger highlighted; the right hand is the mirror image of the left one. */
function ringIllustration(side, t) {
  const svg = frame("0 0 140 160");
  const finger = (x, top, width = 14) => s("rect", { class: "help-shape", x, y: top, width, height: 90 - top, rx: width / 2 });
  const hand = s(
    "g",
    { transform: side === "right" ? "translate(140 0) scale(-1 1)" : "translate(10 0)" },
    s("rect", { class: "help-shape", x: 30, y: 74, width: 62, height: 66, rx: 20 }),
    finger(30, 62),
    finger(78, 46),
    finger(62, 36),
    s("rect", { class: "help-shape", x: 94, y: 100, width: 14, height: 44, rx: 7, transform: "rotate(-35 101 122)" }),
    s("rect", { class: "help-shape accent", x: 46, y: 44, width: 14, height: 46, rx: 7 }),
    s("rect", { class: "help-ring-band", x: 43, y: 68, width: 20, height: 8, rx: 3 }),
  );
  svg.append(hand, s("text", { class: "help-caption", x: side === "right" ? 126 : 14, y: 150, "text-anchor": side === "right" ? "end" : "start" }, t(side === "right" ? "helpIllustrationRight" : "helpIllustrationLeft")));
  return svg;
}

function scaleIllustration() {
  const svg = frame("0 0 150 110");
  svg.append(
    s("rect", { class: "help-shape", x: 20, y: 72, width: 110, height: 26, rx: 9 }),
    s("rect", { class: "help-shape", x: 56, y: 80, width: 38, height: 10, rx: 3 }),
    s("path", { class: "help-shape", d: "M40 66 A35 35 0 0 1 110 66 Z" }),
    s("line", { class: "help-line", x1: 75, y1: 66, x2: 92, y2: 40 }),
    s("circle", { class: "help-dot", cx: 75, cy: 66, r: 3.5 }),
  );
  return svg;
}


const heartPath = "M70 92 C30 66 34 36 56 34 C64 34 70 40 70 46 C70 40 76 34 84 34 C106 36 110 66 70 92 Z";

/** A thermometer for body temperature. */
function thermometerIllustration() {
  const svg = frame("0 0 140 120");
  svg.append(
    s("rect", { class: "help-shape", x: 30, y: 46, width: 80, height: 16, rx: 8 }),
    s("rect", { class: "help-shape accent", x: 34, y: 50, width: 36, height: 8, rx: 4 }),
    s("circle", { class: "help-shape accent", cx: 36, cy: 54, r: 10 }),
    s("rect", { class: "help-shape", x: 82, y: 50, width: 18, height: 8, rx: 2 }),
  );
  return svg;
}

/** An upper arm with a blood pressure cuff. */
function pressureIllustration() {
  const svg = frame("0 0 150 120");
  svg.append(
    s("rect", { class: "help-shape", x: 14, y: 46, width: 110, height: 38, rx: 18 }),
    s("rect", { class: "help-shape accent", x: 52, y: 40, width: 40, height: 50, rx: 6 }),
    s("path", { class: "help-line", d: "M92 66 C108 66 112 100 128 100", fill: "none" }),
    s("circle", { class: "help-shape accent", cx: 132, cy: 100, r: 8 }),
  );
  return svg;
}

/** A heart with a pulse line. */
function pulseIllustration() {
  const svg = frame("0 0 140 120");
  svg.append(
    s("path", { class: "help-shape", d: heartPath }),
    s("path", { class: "help-line", d: "M30 62 L56 62 L64 46 L76 78 L84 62 L110 62", fill: "none" }),
  );
  return svg;
}

/** A diaper. */
function diaperIllustration() {
  const svg = frame("0 0 150 120");
  svg.append(
    s("path", { class: "help-shape", d: "M16 30 L134 30 L130 60 Q118 66 104 78 Q90 96 75 96 Q60 96 46 78 Q32 66 20 60 Z" }),
    s("rect", { class: "help-shape accent", x: 16, y: 30, width: 22, height: 14, rx: 3 }),
    s("rect", { class: "help-shape accent", x: 112, y: 30, width: 22, height: 14, rx: 3 }),
    s("line", { class: "help-line", x1: 38, y1: 22, x2: 112, y2: 22 }),
  );
  return svg;
}

/** An ultrasound image: the head, the abdomen or the body length marked in the sector. */
function ultrasoundIllustration(key) {
  const svg = frame("0 0 160 120");
  svg.append(s("path", { class: "help-shape", d: "M80 6 L16 104 Q80 126 144 104 Z" }));
  if (key === "fetal_head") {
    svg.append(s("circle", { class: "help-shape accent", cx: 80, cy: 70, r: 20 }), s("ellipse", { class: "help-ring", cx: 80, cy: 70, rx: 25, ry: 25 }));
  } else if (key === "fetal_bpd") {
    svg.append(
      s("circle", { class: "help-shape", cx: 80, cy: 70, r: 20 }),
      accentLine(60, 70, 100, 70),
      accentLine(60, 65, 60, 75),
      accentLine(100, 65, 100, 75),
    );
  } else if (key === "fetal_femur") {
    svg.append(
      s("path", { class: "help-curve", d: "M56 86 L104 54" }),
      s("circle", { class: "help-shape", cx: 56, cy: 86, r: 6 }),
      s("circle", { class: "help-shape", cx: 104, cy: 54, r: 6 }),
      accentLine(50, 96, 110, 60),
    );
  } else if (key === "fetal_heartrate") {
    svg.append(s("path", { class: "help-shape accent", d: "M80 90 C56 74 58 54 70 52 C75 52 80 56 80 60 C80 56 85 52 90 52 C102 54 104 74 80 90 Z" }));
  } else if (key === "fetal_fluid") {
    svg.append(s("path", { class: "help-shape", d: "M52 84 Q60 56 84 56 Q110 60 108 84 Z" }), accentLine(30, 52, 30, 100), accentLine(25, 52, 35, 52), accentLine(25, 100, 35, 100));
  } else if (key === "fetal_belly") {
    svg.append(s("circle", { class: "help-shape accent", cx: 80, cy: 72, r: 18 }), s("ellipse", { class: "help-ring", cx: 80, cy: 72, rx: 23, ry: 23 }));
  } else {
    svg.append(
      s("path", { class: "help-curve", d: "M50 88 Q54 58 82 54 Q108 52 112 80" }),
      s("circle", { class: "help-shape", cx: 52, cy: 78, r: 9 }),
      accentLine(46, 94, 114, 94),
      accentLine(46, 89, 46, 99),
      accentLine(114, 89, 114, 99),
    );
  }
  return svg;
}

/** The illustration for a metric. */
export function helpIllustration(person, key, t) {
  if (key === "weight" || key === "fetal_weight") return scaleIllustration();
  if (key.startsWith("fetal_")) return ultrasoundIllustration(key);
  if (key === "temperature") return thermometerIllustration();
  if (key === "bp_systolic" || key === "bp_diastolic") return pressureIllustration();
  if (key === "heart_rate" || key === "resting_pulse") return pulseIllustration();
  if (key === "diaper_size") return diaperIllustration();
  if (key === "shoe" || key === "shoe_heels") return shoeIllustration(key === "shoe_heels");
  if (key === "ring_left" || key === "ring_right") return ringIllustration(key === "ring_right" ? "right" : "left", t);
  return figureIllustration(person, key);
}

/** The instruction box of one value: illustration on the left, text on the right. */
export function helpPanel({ person, key, t }) {
  return h(
    "div",
    { class: "help", style: `--person-color:${person.color || "#4caf50"}` },
    h("div", { class: "help-figure" }, helpIllustration(person, key, t)),
    h("div", { class: "help-body" }, h("div", { class: "help-title" }, `${t("helpTitle")}: ${t(`metric_${key}`)}`), h("p", {}, t(`help_${key}`))),
  );
}
