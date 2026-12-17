/* Views shared by the panel and the dashboard card: person summary, growth charts and the pregnancy overview. */

// Sibling modules are loaded with the same version query as this one so that a new release never mixes cached old files.
const query = new URL(import.meta.url).search;

const { lineChart, ring } = await import(`./charts.js${query}`);
const { h, s } = await import(`./dom.js${query}`);
const {
  METRICS,
  METRIC_BY_KEY,
  bmi,
  datePoints,
  formatDate,
  formatDay,
  formatNumber,
  formatValue,
  growthPoints,
  monthTicks,
  percentileLabel,
  percentileZone,
  temperatureZone,
} = await import(`./model.js${query}`);

export const curveKey = (metric, sex) => `${metric}:${sex}`;

const signed = (value, language) => `${value > 0 ? "+" : value < 0 ? "−" : "±"}${formatNumber(Math.abs(value), language, 2)}`;

/** Cards with the latest numeric values of a person. */
export function personSummary({ person, t, language }) {
  const cards = [];
  for (const [key, info] of Object.entries(person.latest || {})) {
    const metric = METRIC_BY_KEY[key];
    if (!metric || metric.kind !== "number" || metric.group === "shoes" || metric.group === "clothes") continue;
    if (key === "bp_diastolic" && person.latest?.bp_systolic) continue;
    const zone = percentileZone(info.percentile ?? null);
    const pressure = key === "bp_systolic" && person.latest?.bp_diastolic;
    const value = pressure
      ? `${formatNumber(info.value, language, 0)}/${formatNumber(person.latest.bp_diastolic.value, language, 0)} mmHg`
      : formatValue(key, info.value, language);
    cards.push(
      h(
        "div",
        { class: "value-card" },
        h("div", { class: "label" }, pressure ? t("bloodPressure") : t(`metric_${key}`)),
        h("div", { class: "number" }, value),
        h(
          "div",
          { class: "sub" },
          info.change !== null && info.change !== undefined && !pressure ? `${signed(info.change, language)} · ` : "",
          formatDate(info.date, language),
        ),
        info.percentile === undefined
          ? null
          : h("span", { class: `badge ${zone}`, title: zoneText(zone, t) }, t("percentileShort", { p: percentileLabel(info.percentile) })),
        info.status
          ? h("span", { class: `badge ${temperatureZone(info.status)}`, title: t("tempNote") }, t(`tempStatus_${info.status}`))
          : null,
        info.status ? h("div", { class: "sub" }, t(`tempSite_${info.site}`)) : null,
        info.infant_alert ? h("div", { class: "alert" }, t("tempInfantAlert")) : null,
      ),
    );
  }
  const weight = person.latest?.weight?.value;
  const height = person.latest?.height?.value;
  if (!person.has_percentiles && weight && height) {
    cards.push(
      h(
        "div",
        { class: "value-card" },
        h("div", { class: "label" }, t("bmi")),
        h("div", { class: "number" }, formatNumber(bmi(weight, height), language, 1)),
      ),
    );
  }
  if (!cards.length) return h("div", { class: "empty" }, t("noEntries"));
  return h("div", { class: "values" }, ...cards);
}

const REVIEW_METRICS = ["weight", "height", "head"];
// A change of the percentile by this many points counts as a trend, by the larger value as a clear change.
const PERCENTILE_TREND = 10;
const PERCENTILE_CLEAR = 25;

/**
 * Review of growth since the previous measurement, for example "Weight +350 g since 01.10. (31 days, ≈ 11 g per day) ·
 * percentile 45 → 48, steady". Returns rows { metric, text, zone } for weight, height and head circumference.
 */
export function growthReviewRows(person, t, language) {
  const rows = [];
  for (const key of REVIEW_METRICS) {
    const info = person.latest?.[key];
    if (!info || info.change === null || info.change === undefined || !info.previous_date) continue;
    const days = Math.round((new Date(`${info.date}T12:00`) - new Date(`${info.previous_date}T12:00`)) / 86400000);
    if (days <= 0) continue;
    const grams = key === "weight" && Math.abs(info.change) < 2;
    const change = grams ? `${signed(Math.round(info.change * 1000), language)} g` : `${signed(info.change, language)} ${METRIC_BY_KEY[key].unit}`;
    const parts = [t("reviewChange", { name: t(`metric_${key}`), change, date: formatDate(info.previous_date, language), days })];
    if (key === "weight" && person.age && person.age.total_days < 730) {
      parts.push(t("reviewPerDay", { grams: formatNumber(Math.round((info.change * 1000) / days), language, 0) }));
    }
    let zone = "none";
    if (info.percentile !== undefined && info.previous_percentile !== null && info.previous_percentile !== undefined) {
      const delta = info.percentile - info.previous_percentile;
      let trend = "steady";
      if (Math.abs(delta) >= PERCENTILE_CLEAR) trend = delta > 0 ? "clearUp" : "clearDown";
      else if (Math.abs(delta) >= PERCENTILE_TREND) trend = delta > 0 ? "up" : "down";
      zone = trend === "steady" ? "normal" : trend.startsWith("clear") ? "outside" : "edge";
      parts.push(t("reviewPercentile", { from: percentileLabel(info.previous_percentile), to: percentileLabel(info.percentile), trend: t(`reviewTrend_${trend}`) }));
    }
    rows.push({ metric: key, text: parts.join(" · "), zone });
  }
  return rows;
}

/** The growth review as a short block, or null when nothing was measured twice. */
export function growthReview({ person, t, language }) {
  const rows = growthReviewRows(person, t, language);
  if (!rows.length) return null;
  return h(
    "div",
    { class: "growth-review" },
    h("h3", { style: "margin:12px 0 4px" }, t("reviewTitle")),
    ...rows.map((row) => h("div", { class: `hint review ${row.zone}` }, row.text)),
    rows.some((row) => row.zone === "outside") ? h("div", { class: "hint" }, t("reviewClearHint")) : null,
  );
}

function zoneText(zone, t) {
  return { normal: t("withinNormal"), edge: t("nearEdge"), outside: t("outsideRange"), none: "" }[zone];
}

/** Metric picker (buttons) for the growth chart. */
export function metricTabs({ metrics, selected, onSelect, t }) {
  return h(
    "div",
    { class: "metric-tabs" },
    ...metrics.map((key) =>
      h("button", { type: "button", class: key === selected ? "on" : "", onClick: () => onSelect(key) }, t(`metric_${key}`)),
    ),
  );
}

/**
 * Growth chart of one metric. Children with WHO tables get the percentile bands; everybody else a time line.
 * `curvesCache` maps curveKey -> curves; `requestCurves(metric, sex)` loads missing curves and triggers a re-render.
 */
export function growthChart({ person, entries, metric, curvesCache, requestCurves, t, language, onPoint }) {
  const unit = METRIC_BY_KEY[metric].unit;
  const color = person.color;
  if (person.has_percentiles && person.percentile_metrics?.includes(metric)) {
    const curves = curvesCache[curveKey(metric, person.sex)];
    if (!curves) {
      requestCurves(metric, person.sex);
      return h("div", { class: "empty" }, t("loading"));
    }
    const points = growthPoints(entries, metric);
    const maxAge = Math.max(12, Math.ceil(Math.max(0, ...points.map((p) => p.x)) + 1));
    const limit = Math.min(Math.ceil(maxAge / 6) * 6, curves.max_month);
    const take = (name) => curves.months.map((month, i) => ({ x: month, y: curves.series[name][i] })).filter((p) => p.x <= limit);
    const xTicks = [];
    for (let m = 0; m <= limit; m += limit > 12 ? 3 : 1) xTicks.push({ value: m, label: String(m) });
    return lineChart({
      xDomain: [0, limit],
      xTicks,
      xTitle: t("ageMonths"),
      yTitle: unit,
      language,
      bands: [
        { upper: take("p97"), lower: take("p3"), className: "band" },
        { upper: take("p85"), lower: take("p15"), className: "band-inner" },
      ],
      lines: [
        { points: take("p3"), className: "ref-line", label: "P3" },
        { points: take("p15"), className: "ref-line" },
        { points: take("p50"), className: "ref-median", label: "P50" },
        { points: take("p85"), className: "ref-line" },
        { points: take("p97"), className: "ref-line", label: "P97" },
      ],
      series: [
        {
          color,
          points: points.map((p) => ({
            ...p,
            title:
              p.percentile === null
                ? t("pointTitle", { date: formatDate(p.date, language), value: formatValue(metric, p.y, language) })
                : t("pointTitlePercentile", {
                    date: formatDate(p.date, language),
                    value: formatValue(metric, p.y, language),
                    p: percentileLabel(p.percentile),
                  }),
          })),
        },
      ],
      onPoint,
    });
  }

  const points = datePoints(entries, metric);
  if (!points.length) return h("div", { class: "empty" }, t("noChartData"));
  let first = points[0].x;
  let last = points[points.length - 1].x;
  if (last - first < 30) {
    first -= 15;
    last += 15;
  }
  return lineChart({
    xDomain: [first, last],
    xTicks: monthTicks(first, last, 6).map((day) => ({ value: day, label: formatDay(day, language) })),
    yTitle: unit,
    language,
    series: [
      {
        color,
        points: points.map((p) => ({
          ...p,
          title: t("pointTitle", { date: formatDate(p.date, language), value: formatValue(metric, p.y, language) }),
        })),
      },
    ],
    onPoint,
  });
}

/** Pregnancy overview of an unborn baby: ring, facts, trimester bar and the mother's weight and belly curves. */
export function pregnancyView({ baby, t, language, emoji, onAddFetal }) {
  const info = baby.pregnancy;
  if (!info) return h("div", { class: "empty" }, t("noPregnancy"));

  const started = info.status !== "not_started";
  const remaining = info.days_remaining;
  const dueText =
    remaining > 1
      ? t("dueIn", { n: remaining })
      : remaining === 1
        ? t("dueInOne")
        : remaining === 0
          ? t("dueToday")
          : remaining === -1
            ? t("overdueByOne")
            : t("overdueBy", { n: -remaining });

  const centre = [
    s("text", { class: "ring-text ring-week", x: 90, y: 88 }, started ? info.week_label : "–"),
    s("text", { class: "ring-text ring-sub", x: 90, y: 110 }, t("weekOf", { label: "" }).trim()),
  ];
  const facts = [
    fact(t("dueOn"), formatDate(info.due_date, language)),
    fact(t("progress"), started ? `${formatNumber(info.progress, language, 1)} %` : "–"),
    fact(t("remaining"), dueText),
  ];
  if (info.fruit) {
    facts.push(
      h("div", { class: "fact" }, h("div", { class: "label" }, t("sizeLike")), h("div", { class: "number" }, `${emoji(info.fruit)} ${info.fruit_name}`)),
    );
  }
  const trimesters = h(
    "div",
    { class: "trimesters" },
    ...[1, 2, 3].map((n) => h("span", { class: info.trimester === n ? "on" : "" }, t(`trimester${n}`))),
  );

  const header = h(
    "div",
    { class: "panel-card" },
    h("h2", {}, baby.name),
    h(
      "div",
      { class: "preg" },
      ring({ fraction: (info.progress || 0) / 100, color: baby.color }, ...centre),
      h(
        "div",
        {},
        h("div", { class: "preg-facts" }, ...facts),
        trimesters,
        started ? null : h("p", { class: "hint" }, t("notStarted", { date: formatDate(info.start_date, language) })),
      ),
    ),
    h("p", { class: "hint", style: "margin-top:12px" }, t("pregnancyHint")),
  );

  const parts = [header];
  parts.push(fetalSection({ baby, info, t, language, onAddFetal }));
  parts.push(motherCharts({ baby, info, t, language }));
  return h("div", {}, ...parts);
}

function fact(label, value) {
  return h("div", { class: "fact" }, h("div", { class: "label" }, label), h("div", { class: "number" }, value));
}

function motherCharts({ baby, info, t, language }) {
  if (!info.mother_id || !info.mother) {
    return h("div", { class: "panel-card" }, h("p", { class: "hint" }, t("noMother")));
  }
  const points = info.mother.points;
  if (!points.length) return h("div", { class: "panel-card" }, h("p", { class: "hint" }, t("noMotherData")));

  const currentWeek = info.gestational_days / 7;
  const xBands = [
    { from: 0, to: 14, className: "xband", label: t("trimester1") },
    { from: 14, to: 28, className: "xband-alt", label: t("trimester2") },
    { from: 28, to: 44, className: "xband", label: t("trimester3") },
  ];
  const xTicks = [];
  for (let week = 0; week <= 42; week += 6) xTicks.push({ value: week, label: String(week) });
  const chart = (key, titleKey, unit) => {
    const series = points.filter((p) => p[key] !== undefined).map((p) => ({
      x: p.week,
      y: p[key],
      date: p.date,
      title: t("pointTitle", { date: formatDate(p.date, language), value: formatValue(key, p[key], language) }),
    }));
    if (!series.length) return null;
    return h(
      "div",
      { class: "panel-card" },
      h("h3", {}, t(titleKey)),
      lineChart({
        xDomain: [0, 44],
        xTicks,
        xTitle: t("weeksAxis"),
        yTitle: unit,
        language,
        xBands,
        vlines: currentWeek >= 0 ? [{ x: currentWeek, label: t("today") }] : [],
        series: [{ color: baby.color, points: series }],
      }),
      key === "weight" && info.mother.weight_gain !== null && info.mother.weight_gain !== undefined
        ? h("p", { class: "hint" }, t("weightGain", { value: formatValue("weight", info.mother.weight_gain, language) }))
        : null,
    );
  };
  return h("div", {}, chart("weight", "motherWeight", "kg"), chart("belly", "motherBelly", "cm"));
}

const FETAL_OTHER = METRICS.filter((m) => m.group === "fetal" && m.key !== "fetal_weight").map((m) => m.key);

/** Ultrasound estimates: estimated weight by week against the typical weight, and the other values as cards. */
function fetalSection({ baby, info, t, language, onAddFetal }) {
  const fetal = info.fetal || { points: [], reference_weight: [] };
  const weightPoints = fetal.points.filter((p) => p.fetal_weight !== undefined);
  const parts = [
    h(
      "div",
      { class: "toolbar" },
      h("h3", { class: "grow" }, t("fetalTitle")),
      onAddFetal ? h("button", { class: "primary", onClick: onAddFetal }, `+ ${t("addFetal")}`) : null,
    ),
  ];
  if (!fetal.points.length) {
    parts.push(h("p", { class: "hint" }, t("noFetal")));
    return h("div", { class: "panel-card" }, ...parts);
  }
  if (weightPoints.length) {
    const weeks = weightPoints.map((p) => p.week);
    const from = Math.min(20, Math.floor(Math.min(...weeks)));
    const to = Math.max(40, Math.ceil(Math.max(...weeks)));
    const xTicks = [];
    for (let week = from; week <= to; week += 2) xTicks.push({ value: week, label: String(week) });
    parts.push(
      h("h3", {}, t("fetalWeightChart")),
      lineChart({
        xDomain: [from, to],
        xTicks,
        xTitle: t("weeksAxis"),
        yTitle: "g",
        language,
        lines: [
          {
            points: fetal.reference_weight.filter((p) => p.week >= from && p.week <= to).map((p) => ({ x: p.week, y: p.value })),
            className: "ref-median",
            label: t("fetalReference"),
          },
        ],
        series: [
          {
            color: baby.color,
            points: weightPoints.map((p) => ({
              x: p.week,
              y: p.fetal_weight,
              date: p.date,
              title: t("pointTitle", { date: formatDate(p.date, language), value: formatValue("fetal_weight", p.fetal_weight, language) }),
            })),
          },
        ],
      }),
      h("p", { class: "hint" }, t("fetalNote")),
    );
  }
  const others = FETAL_OTHER.filter((key) => baby.latest?.[key]);
  if (others.length || baby.latest?.fetal_weight) {
    const keys = ["fetal_weight", ...others].filter((key) => baby.latest?.[key]);
    parts.push(
      h(
        "div",
        { class: "values" },
        ...keys.map((key) =>
          h(
            "div",
            { class: "value-card" },
            h("div", { class: "label" }, t(`metric_${key}`)),
            h("div", { class: "number" }, formatValue(key, baby.latest[key].value, language)),
            h("div", { class: "sub" }, formatDate(baby.latest[key].date, language)),
          ),
        ),
      ),
    );
  }
  return h("div", { class: "panel-card" }, ...parts);
}
