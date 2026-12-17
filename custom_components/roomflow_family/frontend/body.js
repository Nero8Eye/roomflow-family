/* Line-art body figures (man, woman, boy, girl, baby) that follow the measurements, and the family lineup. */

// Sibling modules are loaded with the same version query as this one so that a new release never mixes cached old files.
const query = new URL(import.meta.url).search;

const { h, s } = await import(`./dom.js${query}`);
const { bodyModel, figureKind, legCenter, legWidth, maxHalfWidth, torsoHalfWidth } = await import(`./figure.js${query}`);
const { ageYears, blend, clamp, formatNumber, formatValue, fruitEmoji, initials, spreadLabels } = await import(`./model.js${query}`);

const SVG_HEIGHT = 380;
const COLUMN_WIDTH = 140;
const FIGURE_CX = COLUMN_WIDTH / 2;
const TOP_MARGIN = 26;
const BOTTOM_MARGIN = 14;

const BASE_HEIGHT = { newborn: 50 };

/** Rough height in cm of a person without a measured height, from the age alone. */
export function estimateHeight(years) {
  if (years < 1) return BASE_HEIGHT.newborn + 25 * years;
  if (years < 2) return 75 + 12 * (years - 1);
  if (years < 18) return 87 + ((years - 2) * 83) / 16;
  return 170;
}

export function latestValue(person, key) {
  const item = person.latest?.[key];
  return item && typeof item.value === "number" ? item.value : undefined;
}

/** Height of a person for drawing: the latest measurement, otherwise an estimate from the age. */
export function heightOf(person) {
  const measured = latestValue(person, "height");
  if (measured) return { cm: measured, measured: true };
  return { cm: estimateHeight(ageYears(person)), measured: false };
}

/** The model of a person's figure from the latest measured values. */
export function modelOf(person) {
  const { cm } = heightOf(person);
  const values = {};
  for (const key of Object.keys(person.latest || {})) {
    const value = latestValue(person, key);
    if (value !== undefined) values[key] = value;
  }
  const kind = figureKind(person);
  return { model: bodyModel({ height: cm, years: kind.years, sex: kind.sex, values }), kind };
}

// ----- paths -----

const fix = (value) => value.toFixed(2);

/** Closed smooth curve through the points (Catmull-Rom); points flagged `sharp` stay corners. */
function smoothClosed(points) {
  const n = points.length;
  let d = `M${fix(points[0].x)},${fix(points[0].y)}`;
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    const c1 = p1.sharp ? p1 : { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = p2.sharp ? p2 : { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C${fix(c1.x)},${fix(c1.y)} ${fix(c2.x)},${fix(c2.y)} ${fix(p2.x)},${fix(p2.y)}`;
  }
  return `${d} Z`;
}

const pt = (x, y, sharp = false) => ({ x, y, sharp });

/** Outline of torso and legs as one closed shape: right side from the neck down to the crotch, then mirrored. */
export function bodyOutline(m) {
  const { y } = m;
  const right = [];
  right.push(pt(m.neckW / 2, y.chin - m.height * 0.01));
  right.push(pt((m.neckW / 2) * 1.06, blend(y.chin, y.shoulder, 0.62)));
  right.push(pt(blend(m.neckW / 2, m.shoulderW / 2, 0.55), y.shoulder - m.height * 0.01));
  right.push(pt(m.shoulderW / 2, y.shoulder + m.height * 0.012));
  right.push(pt(m.chestW / 2, y.chest));
  right.push(pt(m.waistW / 2, y.waist));
  right.push(pt(m.bellyW / 2, y.belly));
  right.push(pt(m.hipW / 2, y.hip));
  const outer = (yy) => legCenter(m, yy) + legWidth(m, yy) / 2;
  const inner = (yy) => Math.max(legCenter(m, yy) - legWidth(m, yy) / 2, m.gap / 2);
  right.push(pt(outer(y.thigh), y.thigh));
  right.push(pt(outer(y.knee), y.knee));
  right.push(pt(outer(y.calf), y.calf));
  right.push(pt(outer(y.ankle), y.ankle));
  const footOut = outer(y.ankle) + m.ankleW * 0.35;
  const footIn = Math.max(inner(y.ankle) - m.ankleW * 0.12, m.gap / 2 + 0.3);
  right.push(pt(footOut, y.floor - m.height * 0.004, true));
  right.push(pt(footIn, y.floor - m.height * 0.004, true));
  right.push(pt(inner(y.ankle), y.ankle));
  right.push(pt(inner(y.calf), y.calf));
  right.push(pt(inner(y.knee), y.knee));
  right.push(pt(inner(y.thigh), y.thigh));
  right.push(pt(m.gap / 2, y.crotch, true));
  const left = [...right].reverse().map((p) => pt(-p.x, p.y, p.sharp));
  return smoothClosed([...right, ...left]);
}

/** Geometry of one arm (side -1 = left of the viewer, 1 = right): axis start, direction and normal. */
export function armAxis(m, side, group) {
  const angle = ((group === "adult" ? 7 : 10) * Math.PI) / 180;
  const start = { x: side * (m.shoulderW / 2 - m.upperArmW * 0.38), y: m.y.shoulder + m.height * 0.022 };
  const dir = { x: side * Math.sin(angle), y: Math.cos(angle) };
  const normal = { x: side * Math.cos(angle), y: -Math.sin(angle) };
  return { start, dir, normal };
}

export function armPath(m, side, group) {
  const { start, dir, normal } = armAxis(m, side, group);
  const length = m.armLength;
  const up = m.upperArmW;
  const wrist = m.wristW;
  const profile = [
    [-up * 0.42, 0.18],
    [0, up * 0.5],
    [length * 0.3, up * 0.5],
    [length * 0.52, blend(up, wrist, 0.5) * 0.5],
    [length * 0.78, blend(up, wrist, 0.82) * 0.5],
    [length, wrist * 0.5],
    [length + m.handLength * 0.35, wrist * 0.62],
    [length + m.handLength * 0.8, wrist * 0.46],
    [length + m.handLength, 0.25],
  ];
  const at = (t, offset) => pt(start.x + dir.x * t + normal.x * offset, start.y + dir.y * t + normal.y * offset);
  const outerSide = profile.map(([t, w]) => at(t, w));
  const innerSide = [...profile].reverse().map(([t, w]) => at(t, -w));
  return smoothClosed([...outerSide, ...innerSide.slice(1, -1)]);
}

// ----- figure -----

/** Hair as shapes behind the head (bun, pigtails), a cap on top of it and loose strokes (a baby's tuft). */
function hair(m, key) {
  const rx = m.headW / 2;
  const ry = m.headH / 2;
  const cap = (grow, hairline) =>
    `M${fix(-rx * 0.99)},${fix(ry * 0.9)} A${fix(rx * grow)},${fix(ry * grow)} 0 0 1 ${fix(rx * 0.99)},${fix(ry * 0.9)} Q0,${fix(ry * hairline)} ${fix(-rx * 0.99)},${fix(ry * 0.9)} Z`;
  if (key === "baby") {
    const tuft = `M${fix(-rx * 0.05)},${fix(ry * 0.08)} C${fix(-rx * 0.35)},${fix(-ry * 0.2)} ${fix(rx * 0.35)},${fix(-ry * 0.3)} ${fix(rx * 0.3)},${fix(-ry * 0.05)}`;
    return { back: [], cap: null, strokes: [tuft] };
  }
  if (key === "woman") {
    const bun = `M${fix(-rx * 0.42)},${fix(ry * 0.04)} a${fix(rx * 0.42)},${fix(rx * 0.42)} 0 1 1 ${fix(rx * 0.84)},0 Z`;
    return { back: [bun], cap: cap(1.06, 0.55), strokes: [] };
  }
  if (key === "girl") {
    const tails = [-1, 1].map((side) => `M${fix(side * rx * 1.2)},${fix(ry * 0.8)} a${fix(rx * 0.3)},${fix(ry * 0.55)} 0 1 1 0.01,0 Z`);
    return { back: tails, cap: cap(1.06, 0.55), strokes: [] };
  }
  return { back: [], cap: cap(1.05, 0.5), strokes: [] };
}

function faceShapes(m) {
  const rx = m.headW / 2;
  const ry = m.headH / 2;
  const eyes = [-1, 1].map((side) => s("circle", { class: "fig-dot", cx: fix(side * rx * 0.38), cy: fix(ry * 1.15), r: fix(Math.max(rx * 0.09, 0.35)) }));
  const smile = s("path", { class: "fig-detail", d: `M${fix(-rx * 0.3)},${fix(ry * 1.5)} Q0,${fix(ry * 1.75)} ${fix(rx * 0.3)},${fix(ry * 1.5)}`, fill: "none" });
  return [...eyes, smile];
}

function clothing(m, key) {
  const { y } = m;
  const nodes = [];
  const line = (d, extra = "fig-detail") => nodes.push(s("path", { class: extra, d, fill: "none" }));
  const legEdges = (yy) => {
    const c = legCenter(m, yy);
    const w = legWidth(m, yy) / 2;
    return { inner: Math.max(c - w, m.gap / 2), outer: c + w };
  };

  if (key === "baby") {
    const top = y.waist + m.height * 0.03;
    const half = torsoHalfWidth(m, top) + 0.3;
    nodes.push(
      s("path", {
        class: "fig-diaper",
        d: `M${fix(-half)},${fix(top)} L${fix(half)},${fix(top)} L${fix(half * 0.97)},${fix(y.crotch - m.height * 0.01)} Q0,${fix(y.crotch + m.height * 0.11)} ${fix(-half * 0.97)},${fix(y.crotch - m.height * 0.01)} Z`,
      }),
    );
    return nodes;
  }

  const waistBand = y.hip - m.height * 0.03;
  const half = torsoHalfWidth(m, waistBand);
  line(`M${fix(-half)},${fix(waistBand)} L${fix(half)},${fix(waistBand)}`);
  const longShorts = key === "man" || key === "boy" || key === "adult" || key === "child";
  if (longShorts) {
    const hem = y.crotch + m.height * 0.065;
    for (const side of [-1, 1]) {
      const e = legEdges(hem);
      line(`M${fix(side * e.inner)},${fix(hem)} L${fix(side * e.outer)},${fix(hem)}`);
    }
    line(`M0,${fix(waistBand)} L0,${fix(y.crotch - m.height * 0.02)}`);
  } else {
    for (const side of [-1, 1]) {
      line(`M${fix(side * half)},${fix(waistBand)} Q${fix(side * half * 0.7)},${fix(y.crotch + m.height * 0.01)} ${fix(side * m.gap / 2)},${fix(y.crotch + m.height * 0.025)}`);
    }
  }
  return nodes;
}

function bustLines(m, key) {
  if (key !== "woman" && key !== "girl" && key !== "adult") return [];
  const strength = key === "woman" ? 1 : key === "adult" ? 0.5 : clamp((m.height - 120) / 50, 0, 0.7);
  if (strength <= 0.05) return [];
  const half = m.chestW / 2;
  const yc = m.y.chest;
  const drop = m.height * 0.05 * strength;
  const nodes = [];
  for (const side of [-1, 1]) {
    nodes.push(
      s("path", {
        class: "fig-detail",
        d: `M${fix(side * half * 0.06)},${fix(yc - m.height * 0.012)} Q${fix(side * half * 0.38)},${fix(yc + drop)} ${fix(side * half * 0.78)},${fix(yc - m.height * 0.004)}`,
        fill: "none",
      }),
    );
  }
  return nodes;
}

/** The figure as an SVG group in centimetres, origin at the top centre of the head. */
export function figureGroup(m, kind) {
  const key = kind.key;
  const group = s("g", { class: "fig" });
  group.append(s("ellipse", { class: "fig-shadow", cx: 0, cy: fix(m.height), rx: fix(maxHalfWidth(m) * 0.9), ry: fix(m.height * 0.012) }));
  for (const side of [-1, 1]) group.append(s("path", { class: "fig-body", d: armPath(m, side, kind.group) }));
  group.append(s("path", { class: "fig-body", d: bodyOutline(m) }));
  group.append(...clothing(m, key), ...bustLines(m, key));
  group.append(s("circle", { class: "fig-dot", cx: 0, cy: fix(blend(m.y.waist, m.y.hip, 0.5)), r: fix(m.height * 0.004) }));
  const rx = m.headW / 2;
  const ry = m.headH / 2;
  const style = hair(m, key);
  for (const path of style.back) group.append(s("path", { class: "fig-hair", d: path }));
  for (const side of [-1, 1]) {
    group.append(s("ellipse", { class: "fig-body", cx: fix(side * rx * 0.98), cy: fix(ry * 1.15), rx: fix(rx * 0.14), ry: fix(ry * 0.22) }));
  }
  group.append(s("ellipse", { class: "fig-body", cx: 0, cy: fix(ry), rx: fix(rx), ry: fix(ry) }));
  if (style.cap) group.append(s("path", { class: "fig-hair", d: style.cap }));
  for (const path of style.strokes) group.append(s("path", { class: "fig-detail", d: path }));
  if (kind.group !== "adult") group.append(...faceShapes(m));
  return group;
}

// ----- measurement lines -----

/**
 * Lines for every length and circumference metric, in cm relative to the top centre of the head. Each has the metric
 * key, a segment (x0,y0 to x1,y1) and the preferred side for its label (-1 left, 1 right).
 */
export function measurementSegments(m, kind) {
  const lines = [];
  const add = (key, x0, y0, x1, y1, side) => lines.push({ key, x0, y0, x1, y1, side });
  const { y } = m;
  add("head", -m.headW / 2, m.headH * 0.4, m.headW / 2, m.headH * 0.4, 1);
  add("neck", -m.neckW / 2, blend(y.chin, y.shoulder, 0.55), m.neckW / 2, blend(y.chin, y.shoulder, 0.55), -1);
  add("shoulder", -m.shoulderW / 2, y.shoulder + m.height * 0.01, m.shoulderW / 2, y.shoulder + m.height * 0.01, 1);
  add("chest", -m.chestW / 2, y.chest, m.chestW / 2, y.chest, -1);
  const underbustY = y.chest + m.height * 0.03;
  const underbustHalf = torsoHalfWidth(m, underbustY);
  add("underbust", -underbustHalf, underbustY, underbustHalf, underbustY, 1);
  add("waist", -m.waistW / 2, y.waist, m.waistW / 2, y.waist, 1);
  add("belly", -m.bellyW / 2, y.belly, m.bellyW / 2, y.belly, -1);
  add("hip", -m.hipW / 2, y.hip, m.hipW / 2, y.hip, 1);
  for (const [key, yy, width] of [
    ["thigh", y.thigh, m.thighW],
    ["knee", y.knee, m.kneeW],
    ["calf", y.calf, m.calfW],
    ["ankle", y.ankle, m.ankleW],
  ]) {
    const c = legCenter(m, yy);
    add(key, c - width / 2, yy, c + width / 2, yy, 1);
  }
  const left = armAxis(m, -1, kind.group);
  for (const [key, t, width] of [
    ["upper_arm", m.armLength * 0.3, m.upperArmW],
    ["wrist", m.armLength, m.wristW],
  ]) {
    const centre = { x: left.start.x + left.dir.x * t, y: left.start.y + left.dir.y * t };
    add(key, centre.x - left.normal.x * width / 2, centre.y - left.normal.y * width / 2, centre.x + left.normal.x * width / 2, centre.y + left.normal.y * width / 2, -1);
  }
  const edge = m.height * 0.008;
  const startOff = m.upperArmW * 0.5 + edge;
  const endOff = m.wristW * 0.5 + edge;
  add(
    "arm_length",
    left.start.x + left.normal.x * startOff,
    left.start.y + left.normal.y * startOff,
    left.start.x + left.dir.x * m.armLength + left.normal.x * endOff,
    left.start.y + left.dir.y * m.armLength + left.normal.y * endOff,
    -1,
  );
  const innerAnkle = legCenter(m, y.ankle) - m.ankleW / 2;
  add("inseam", m.gap / 2 + 0.3, y.crotch, Math.max(innerAnkle, m.gap / 2 + 0.3), y.ankle, 1);
  return lines;
}

/** The lines of the measurements that were really taken. */
export function measurementLines(m, kind, person) {
  return measurementSegments(m, kind).filter((line) => latestValue(person, line.key) !== undefined);
}

// ----- detail view -----

const DETAIL_HEIGHT = 560;
const LABEL_WIDTH = 118;
const LABEL_GAP = 28;

/**
 * The figure of one person at a large scale with a labelled line for every measurement. Clicking a label calls
 * `onMetric(key)` so that the value can be updated on its own.
 */
export function bodyDetail({ person, language, t, onMetric }) {
  const { model: m, kind } = modelOf(person);
  const k = (DETAIL_HEIGHT - 70) / Math.max(m.height, 40);
  const half = maxHalfWidth(m) * k;
  const labelX = half + 26;
  const width = 2 * (labelX + LABEL_WIDTH + 40);
  const cx = width / 2;
  const top = 36;
  const svg = s("svg", { class: "detail-svg", viewBox: `0 0 ${fix(width)} ${DETAIL_HEIGHT}`, role: "img" });

  const figure = figureGroup(m, kind);
  const scaled = s("g", { transform: `translate(${fix(cx)} ${top}) scale(${fix(k)})` }, figure);
  const lines = measurementLines(m, kind, person);
  const lineGroup = s("g", { class: "measure-lines" });
  for (const line of lines) {
    lineGroup.append(s("line", { class: "measure-line", x1: fix(line.x0), y1: fix(line.y0), x2: fix(line.x1), y2: fix(line.y1) }));
  }
  scaled.append(lineGroup);
  svg.append(scaled);

  const px = (x, y) => ({ x: cx + x * k, y: top + y * k });
  const bySide = { "-1": [], 1: [] };
  for (const line of lines) {
    const end = line.side === -1 ? (line.x0 < line.x1 ? { x: line.x0, y: line.y0 } : { x: line.x1, y: line.y1 }) : line.x1 > line.x0 ? { x: line.x1, y: line.y1 } : { x: line.x0, y: line.y0 };
    bySide[line.side].push({ line, anchor: px(end.x, end.y) });
  }
  for (const side of [-1, 1]) {
    const items = bySide[side];
    if (!items.length) continue;
    const ys = spreadLabels(
      items.map((item) => item.anchor.y),
      LABEL_GAP,
      top + 6,
      DETAIL_HEIGHT - 20,
    );
    items.forEach((item, i) => {
      const x = cx + side * labelX;
      const y = ys[i];
      const anchorX = side === 1 ? x + 0 : x - 0;
      svg.append(
        s("polyline", {
          class: "leader",
          fill: "none",
          points: `${fix(item.anchor.x)},${fix(item.anchor.y)} ${fix(x - side * 12)},${fix(y)} ${fix(anchorX)},${fix(y)}`,
        }),
      );
      const label = s(
        "g",
        {
          class: "measure-tag",
          tabindex: 0,
          role: "button",
          onClick: () => onMetric?.(item.line.key),
          onKeydown: (event) => {
            if (event.key === "Enter" || event.key === " ") onMetric?.(item.line.key);
          },
        },
        s("title", {}, t("updateValueTitle", { name: t(`metric_${item.line.key}`) })),
        s("rect", { class: "tag-hit", x: fix(side === 1 ? x : x - LABEL_WIDTH), y: fix(y - 13), width: LABEL_WIDTH, height: 26, rx: 4 }),
        s(
          "text",
          { class: "tag-name", x: fix(x + side * 4), y: fix(y - 2), "text-anchor": side === 1 ? "start" : "end" },
          t(`metric_${item.line.key}`),
        ),
        s(
          "text",
          { class: "tag-value", x: fix(x + side * 4), y: fix(y + 10), "text-anchor": side === 1 ? "start" : "end" },
          formatValue(item.line.key, latestValue(person, item.line.key), language),
        ),
      );
      svg.append(label);
    });
  }

  // Height as a dimension line on the far left.
  const dimX = cx - labelX - LABEL_WIDTH - 24;
  const bottom = top + m.height * k;
  svg.append(
    s("line", { class: "dimension", x1: fix(dimX), y1: top, x2: fix(dimX), y2: fix(bottom) }),
    s("line", { class: "dimension", x1: fix(dimX - 6), y1: top, x2: fix(dimX + 6), y2: top }),
    s("line", { class: "dimension", x1: fix(dimX - 6), y1: fix(bottom), x2: fix(dimX + 6), y2: fix(bottom) }),
    s(
      "text",
      { class: "dimension-label", x: fix(dimX - 8), y: fix((top + bottom) / 2), "text-anchor": "middle", transform: `rotate(-90 ${fix(dimX - 8)} ${fix((top + bottom) / 2)})` },
      `${t("metric_height")} ${formatNumber(m.height, language, 1)} cm${person.latest?.height ? "" : " ~"}`,
    ),
  );
  return svg;
}

// ----- lineup -----

function sizeChips(person, language, t) {
  const text = (key) => person.latest?.[key]?.value;
  const chips = [
    ["chipShoe", text("shoe")],
    ["chipShoeHeels", text("shoe_heels")],
    ["chipBra", text("bra")],
    ["chipTop", text("top")],
    ["chipPants", text("pants")],
    ["chipPantsLength", text("pants_length")],
  ].filter(([, value]) => value !== undefined && value !== null && value !== "");
  return h(
    "div",
    { class: "chips" },
    ...chips.map(([key, value]) => h("span", { class: "chip" }, t(key, { v: typeof value === "number" ? formatNumber(value, language, 1) : value }))),
  );
}

function unbornFigure(person) {
  const svg = s("svg", { class: "figure-svg", viewBox: `0 0 ${COLUMN_WIDTH} ${SVG_HEIGHT}`, width: COLUMN_WIDTH, height: SVG_HEIGHT });
  svg.append(s("text", { class: "fruit", x: FIGURE_CX, y: SVG_HEIGHT - BOTTOM_MARGIN - 6, "text-anchor": "middle" }, fruitEmoji(person.pregnancy?.fruit)));
  return svg;
}

/**
 * Builds the lineup of all people at a common scale next to a ruler. `people` are person views from the snapshot.
 * Options: selectedId, onSelect(personId), language, t.
 */
export function familyLineup({ people, selectedId, onSelect, language, t }) {
  const sized = people.map((person) => (person.status === "unborn" ? { person, unborn: true } : { person, ...heightOf(person) }));
  const tallest = Math.max(100, ...sized.filter((item) => !item.unborn).map((item) => item.cm));
  const maxCm = Math.ceil((tallest + 8) / 10) * 10;
  const k = (SVG_HEIGHT - TOP_MARGIN - BOTTOM_MARGIN) / maxCm;
  const base = SVG_HEIGHT - BOTTOM_MARGIN;

  const ruler = s("svg", { class: "ruler", viewBox: `0 0 40 ${SVG_HEIGHT}`, width: 40, height: SVG_HEIGHT });
  for (let cm = 0; cm <= maxCm; cm += 10) {
    const y = base - cm * k;
    const major = cm % 50 === 0;
    ruler.append(s("line", { class: major ? "ruler-major" : "ruler-minor", x1: major ? 20 : 28, x2: 38, y1: y, y2: y }));
    if (major) ruler.append(s("text", { class: "ruler-label", x: 17, y: y + 4, "text-anchor": "end" }, cm));
  }

  const columns = sized.map((item) => {
    const { person } = item;
    const color = person.color || "#888";
    let svg;
    let subtitle;
    if (item.unborn) {
      svg = unbornFigure(person);
      subtitle = person.pregnancy?.week_label ? t("weeksShort", { label: person.pregnancy.week_label }) : t("kindUnborn");
    } else {
      const { model: m, kind } = modelOf(person);
      svg = s("svg", { class: "figure-svg", viewBox: `0 0 ${COLUMN_WIDTH} ${SVG_HEIGHT}`, width: COLUMN_WIDTH, height: SVG_HEIGHT });
      svg.append(s("line", { class: "ground", x1: 4, x2: COLUMN_WIDTH - 4, y1: base, y2: base }));
      const top = base - m.height * k;
      svg.append(s("g", { transform: `translate(${FIGURE_CX} ${fix(top)}) scale(${fix(k)})` }, figureGroup(m, kind)));
      svg.append(
        s(
          "text",
          { class: "height-label", x: FIGURE_CX, y: Math.max(top - 6, 12), "text-anchor": "middle" },
          `${formatNumber(m.height, language, 1)} cm${item.measured ? "" : " ~"}`,
        ),
      );
      subtitle = person.age_text || "";
    }
    const selected = person.id === selectedId;
    return h(
      "button",
      {
        class: `column${selected ? " selected" : ""}`,
        type: "button",
        style: `--person-color:${color}`,
        onClick: () => onSelect?.(person.id),
        "aria-pressed": selected ? "true" : "false",
      },
      svg,
      h("div", { class: "column-name" }, h("span", { class: "avatar" }, initials(person.name)), person.name),
      h("div", { class: "column-sub" }, subtitle),
      item.unborn || item.measured ? null : h("div", { class: "column-hint" }, t("noHeightHint")),
      item.unborn ? null : sizeChips(person, language, t),
    );
  });

  return h("div", { class: "lineup" }, h("div", { class: "ruler-wrap" }, ruler), ...columns);
}
