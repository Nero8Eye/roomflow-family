/* Overview and statistics of the baby diary: a 24-hour grid per day and daily charts per category. */

// Sibling modules are loaded with the same version query as this one so that a new release never mixes cached old files.
const query = new URL(import.meta.url).search;

const { h, s } = await import(`./dom.js${query}`);
const { formatMinutes, formatNumber, toLocalIso } = await import(`./model.js${query}`);

const DAY_MINUTES = 1440;
// Feedings closer together than this belong to one session (for example left and then right).
export const SESSION_GAP_MINUTES = 30;
// Entries without a duration are drawn this wide so that they stay visible.
const MARK_MINUTES = 12;

/** Category of an entry in the overview, which also gives its colour (class `cat-<category>`). */
export function categoryOf(event) {
  if (event.type === "sleep") return "sleep";
  if (event.type === "feeding") {
    if (event.kind === "breast") return event.side === "left" ? "left" : event.side === "right" ? "right" : "breast";
    return event.kind === "bottle" ? "bottle" : "solid";
  }
  if (event.type === "diaper") return "diaper";
  if (event.type === "pumping") return "pumping";
  if (event.type === "activity") return "activity";
  if (["medication", "symptom", "doctor", "bilirubin"].includes(event.type)) return "health";
  return "other";
}

export const CATEGORIES = ["sleep", "left", "right", "breast", "bottle", "solid", "pumping", "diaper", "activity", "health", "other"];

const minutesOf = (iso) => Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16));
const dayOf = (iso) => iso.slice(0, 10);

function addDays(dayIso, days) {
  const date = new Date(`${dayIso}T12:00:00`);
  date.setDate(date.getDate() + days);
  return toLocalIso(date).slice(0, 10);
}

/** End of an entry as local "YYYY-MM-DDTHH:MM": its end, its duration, `now` while it runs, or a short mark. */
function endOf(event, nowIso) {
  if (event.end) return event.end;
  if ((event.type === "sleep" && !event.end) || event.running) return nowIso > event.time ? nowIso : event.time;
  if (event.duration_min) {
    const date = new Date(`${event.time}:00`);
    date.setMinutes(date.getMinutes() + Number(event.duration_min));
    return toLocalIso(date);
  }
  return null;
}

/**
 * Segments of the entries for the days `firstDay` .. `firstDay + days - 1`, split at midnight:
 * [{ day (index), from, to (minutes of the day), category, event, mark }]. `mark` is true for entries without a duration.
 */
export function timelineSegments(events, firstDay, days, now = new Date()) {
  const nowIso = toLocalIso(now);
  const lastDay = addDays(firstDay, days - 1);
  const index = (dayIso) => Math.round((new Date(`${dayIso}T12:00:00`) - new Date(`${firstDay}T12:00:00`)) / 86400000);
  const segments = [];
  for (const event of events) {
    const category = categoryOf(event);
    const end = endOf(event, nowIso);
    if (!end) {
      const day = dayOf(event.time);
      if (day < firstDay || day > lastDay) continue;
      const from = minutesOf(event.time);
      segments.push({ day: index(day), from, to: Math.min(DAY_MINUTES, from + MARK_MINUTES), category, event, mark: true });
      continue;
    }
    let day = dayOf(event.time);
    let from = minutesOf(event.time);
    // A sleep over midnight continues on the next day.
    while (day <= dayOf(end)) {
      const to = day === dayOf(end) ? minutesOf(end) : DAY_MINUTES;
      if (day >= firstDay && day <= lastDay && to > from) segments.push({ day: index(day), from, to, category, event, mark: false });
      day = addDays(day, 1);
      from = 0;
    }
  }
  return segments;
}

/**
 * The overview: one row per day (newest on top), 24 hours wide, with sleep, feedings and other entries as coloured
 * blocks, the night shaded and a line for now. `filter` (a set of categories) limits what is drawn.
 */
export function dayGrid({ events, days = 14, now = new Date(), filter = new Set(), t, language, compact = false }) {
  const today = toLocalIso(now).slice(0, 10);
  const firstDay = addDays(today, -(days - 1));
  const segments = timelineSegments(events, firstDay, days, now).filter((seg) => !filter.size || filter.has(seg.category));
  const left = compact ? 0 : 46;
  const width = 360;
  const top = 16;
  const row = compact ? 26 : 24;
  const height = top + days * row + 2;
  const x = (minutes) => left + ((width - left) * minutes) / DAY_MINUTES;
  // Rows from newest (top) to oldest.
  const y = (dayIndex) => top + (days - 1 - dayIndex) * row;
  const parts = [];
  for (let d = 0; d < days; d += 1) {
    const dayIso = addDays(firstDay, d);
    parts.push(
      s("rect", { x: left, y: y(d) + 1, width: x(7 * 60) - left, height: row - 2, class: "night" }),
      s("rect", { x: x(19 * 60), y: y(d) + 1, width: x(DAY_MINUTES) - x(19 * 60), height: row - 2, class: "night" }),
    );
    if (!compact) {
      const date = new Date(`${dayIso}T12:00:00`);
      parts.push(
        s("text", { x: 2, y: y(d) + row / 2 - 1, class: "day-label" }, date.toLocaleDateString(language, { day: "2-digit", month: "2-digit" })),
        s("text", { x: 2, y: y(d) + row / 2 + 8, class: "day-label sub" }, date.toLocaleDateString(language, { weekday: "short" })),
      );
    }
  }
  for (let hour = 0; hour <= 24; hour += 2) {
    parts.push(s("line", { x1: x(hour * 60), x2: x(hour * 60), y1: top, y2: height - 2, class: hour % 6 ? "hour" : "hour major" }));
    if (hour < 24 && hour % (compact ? 4 : 2) === 0) parts.push(s("text", { x: x(hour * 60) + 1, y: top - 4, class: "hour-label" }, String(hour).padStart(2, "0")));
  }
  for (const seg of segments) {
    const tall = seg.category === "sleep";
    const inset = tall ? 2 : 6;
    parts.push(
      s(
        "rect",
        {
          x: x(seg.from),
          y: y(seg.day) + inset,
          width: Math.max(2, x(seg.to) - x(seg.from)),
          height: row - inset * 2,
          rx: 2,
          class: `seg cat-${seg.category}${seg.mark ? " mark" : ""}`,
        },
        s("title", {}, `${seg.event.time.slice(11, 16)} ${t(`cat_${seg.category}`)}`),
      ),
    );
  }
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  parts.push(s("line", { x1: x(nowMinutes), x2: x(nowMinutes), y1: y(days - 1), y2: y(days - 1) + row, class: "now" }));
  return s("svg", { viewBox: `0 0 ${width} ${height}`, class: `day-grid${compact ? " compact" : ""}`, role: "img", "aria-label": t("overviewTitle") }, ...parts);
}

/** Chips to switch categories of the overview on and off. */
export function categoryChips({ events, filter, t, onChange }) {
  const present = CATEGORIES.filter((category) => events.some((event) => categoryOf(event) === category));
  return h(
    "div",
    { class: "filter-row" },
    ...present.map((category) =>
      h(
        "button",
        {
          type: "button",
          class: `fchip${filter.has(category) ? " on" : ""}`,
          onClick: () => {
            if (filter.has(category)) filter.delete(category);
            else filter.add(category);
            onChange();
          },
        },
        h("span", { class: `dot cat-${category}` }),
        t(`cat_${category}`),
      ),
    ),
  );
}

/** Groups feedings into sessions: a feeding within SESSION_GAP_MINUTES after the previous one belongs to its session. */
export function feedingSessions(feedings) {
  const sorted = [...feedings].sort((a, b) => (a.time < b.time ? -1 : 1));
  let sessions = 0;
  let lastEnd = null;
  for (const feeding of sorted) {
    const start = new Date(`${feeding.time}:00`);
    if (!lastEnd || (start - lastEnd) / 60000 > SESSION_GAP_MINUTES) sessions += 1;
    const end = new Date(start.getTime() + (Number(feeding.duration_min) || 0) * 60000);
    lastEnd = !lastEnd || end > lastEnd ? end : lastEnd;
  }
  return sessions;
}

/**
 * Daily totals of the last `days` days (oldest first): feedings by kind and as sessions, milk, breastfeeding minutes,
 * sleep at night and in naps (by the day the sleep started), diapers and pumping.
 */
export function dailyStats(events, days, now = new Date()) {
  const today = toLocalIso(now).slice(0, 10);
  const rows = [];
  for (let d = days - 1; d >= 0; d -= 1) {
    const day = addDays(today, -d);
    const items = events.filter((event) => dayOf(event.time) === day);
    const feedings = items.filter((event) => event.type === "feeding");
    const count = (predicate) => items.filter(predicate).length;
    const sum = (list, key) => list.reduce((total, event) => total + (Number(event[key]) || 0), 0);
    const sleeps = items.filter((event) => event.type === "sleep" && event.end);
    const sleepMinutes = (event) => Math.max(0, Math.round((new Date(`${event.end}:00`) - new Date(`${event.time}:00`)) / 60000));
    const night = (event) => {
      const hour = Number(event.time.slice(11, 13));
      return hour >= 19 || hour < 6;
    };
    rows.push({
      day,
      left: feedings.filter((e) => e.kind === "breast" && e.side === "left").length,
      right: feedings.filter((e) => e.kind === "breast" && e.side === "right").length,
      breast: feedings.filter((e) => e.kind === "breast" && e.side !== "left" && e.side !== "right").length,
      bottle: feedings.filter((e) => e.kind === "bottle").length,
      solid: feedings.filter((e) => e.kind === "solid").length,
      sessions: feedingSessions(feedings),
      milk_ml: sum(feedings.filter((e) => e.kind === "bottle"), "amount_ml"),
      breast_min: sum(feedings.filter((e) => e.kind === "breast"), "duration_min"),
      night_min: sleeps.filter(night).reduce((total, e) => total + sleepMinutes(e), 0),
      nap_min: sleeps.filter((e) => !night(e)).reduce((total, e) => total + sleepMinutes(e), 0),
      naps: sleeps.filter((e) => !night(e)).length,
      urine: count((e) => e.type === "diaper" && e.urine),
      stool: count((e) => e.type === "diaper" && e.stool),
      dry: count((e) => e.type === "diaper" && !e.urine && !e.stool),
      pumped_ml: sum(items.filter((e) => e.type === "pumping"), "amount_ml"),
      pumpings: count((e) => e.type === "pumping"),
    });
  }
  return rows;
}

/** Stacked bars per day; `series` = [{ key, label, cls }], values come from `rows[key]`, `format` labels the totals. */
export function barChart({ rows, series, format = (value) => String(value), language }) {
  const width = 360;
  const height = 170;
  const left = 4;
  const bottom = 18;
  const top = 14;
  const totals = rows.map((row) => series.reduce((sum, item) => sum + (row[item.key] || 0), 0));
  const max = Math.max(1, ...totals);
  const slot = (width - left * 2) / rows.length;
  const y = (value) => top + (height - top - bottom) * (1 - value / max);
  const bars = rows.map((row, index) => {
    const x = left + index * slot + slot * 0.15;
    const w = slot * 0.7;
    let base = 0;
    const rects = series.map((item) => {
      const value = row[item.key] || 0;
      const rect = s("rect", { x, y: y(base + value), width: w, height: Math.max(0, y(base) - y(base + value)), class: `bar ${item.cls}` });
      base += value;
      return rect;
    });
    const date = new Date(`${row.day}T12:00:00`);
    return s(
      "g",
      {},
      ...rects,
      totals[index] ? s("text", { x: x + w / 2, y: y(totals[index]) - 3, "text-anchor": "middle", class: "bar-label" }, format(totals[index])) : null,
      rows.length <= 16 || index % 2 === 0
        ? s("text", { x: x + w / 2, y: height - 5, "text-anchor": "middle", class: "bar-label" }, date.toLocaleDateString(language, { day: "2-digit" }))
        : null,
    );
  });
  return h(
    "div",
    {},
    s("svg", { viewBox: `0 0 ${width} ${height}`, class: "stats-chart", role: "img" }, ...bars),
    series.length > 1 ? h("div", { class: "legend" }, ...series.flatMap((item) => [h("span", { class: `key ${item.cls}` }), item.label])) : null,
  );
}

/** Table of the daily values, newest first. `columns` = [{ key, label, format }]. */
export function statsTable({ rows, columns, language }) {
  return h(
    "table",
    { class: "entries" },
    h("thead", {}, h("tr", {}, h("th", {}, ""), ...columns.map((column) => h("th", {}, column.label)))),
    h(
      "tbody",
      {},
      ...[...rows].reverse().map((row) =>
        h(
          "tr",
          {},
          h("td", {}, new Date(`${row.day}T12:00:00`).toLocaleDateString(language, { weekday: "short", day: "2-digit", month: "2-digit" })),
          ...columns.map((column) => h("td", {}, column.format ? column.format(row) : String(row[column.key] || "–"))),
        ),
      ),
    ),
  );
}

export const STAT_TABS = ["feeding", "sleep", "diaper", "pumping"];

/**
 * The statistics of one category over `days` days as charts or as a table. `state` holds { tab, days, table, bundle }
 * and is changed in place before `onChange()`.
 */
export function statsView({ events, state, t, language, now = new Date() }) {
  const rows = dailyStats(events, state.days, now);
  const ml = (value) => `${formatNumber(value, language, 0)}`;
  const hours = (value) => formatNumber(value / 60, language, 1);
  const sections = [];
  const table = (columns) => statsTable({ rows, columns, language });
  if (state.tab === "feeding") {
    const kinds = [
      { key: "left", label: t("cat_left"), cls: "cat-left" },
      { key: "right", label: t("cat_right"), cls: "cat-right" },
      { key: "breast", label: t("cat_breast"), cls: "cat-breast" },
      { key: "bottle", label: t("cat_bottle"), cls: "cat-bottle" },
      { key: "solid", label: t("cat_solid"), cls: "cat-solid" },
    ].filter((item) => rows.some((row) => row[item.key]));
    if (state.table) {
      sections.push(
        table([
          { key: "count", label: t(state.bundle ? "statSessions" : "statFeedings"), format: (row) => String(state.bundle ? row.sessions : row.left + row.right + row.breast + row.bottle + row.solid) },
          { key: "milk_ml", label: t("statMilk"), format: (row) => (row.milk_ml ? `${ml(row.milk_ml)} ml` : "–") },
          { key: "breast_min", label: t("statBreastMin"), format: (row) => (row.breast_min ? formatMinutes(row.breast_min) : "–") },
        ]),
      );
    } else {
      sections.push(
        h("h4", {}, t(state.bundle ? "statSessions" : "statFeedings")),
        state.bundle
          ? barChart({ rows, series: [{ key: "sessions", label: t("statSessions"), cls: "cat-breast" }], language })
          : barChart({ rows, series: kinds.length ? kinds : [{ key: "bottle", label: t("cat_bottle"), cls: "cat-bottle" }], language }),
        h("h4", {}, `${t("statMilk")} (ml)`),
        barChart({ rows, series: [{ key: "milk_ml", label: t("statMilk"), cls: "cat-bottle" }], format: ml, language }),
        h("h4", {}, `${t("statBreastMin")} (min)`),
        barChart({ rows, series: [{ key: "breast_min", label: t("statBreastMin"), cls: "cat-left" }], language }),
      );
    }
  } else if (state.tab === "sleep") {
    const series = [
      { key: "night_min", label: t("colNight"), cls: "cat-sleep" },
      { key: "nap_min", label: t("colNaps"), cls: "cat-nap" },
    ];
    sections.push(
      state.table
        ? table([
            { key: "night_min", label: t("colNight"), format: (row) => (row.night_min ? formatMinutes(row.night_min) : "–") },
            { key: "nap_min", label: t("colNaps"), format: (row) => (row.nap_min ? formatMinutes(row.nap_min) : "–") },
            { key: "naps", label: t("colNapCount") },
          ])
        : [h("h4", {}, `${t("statSleepHours")} (h)`), barChart({ rows, series, format: hours, language })],
    );
  } else if (state.tab === "diaper") {
    const series = [
      { key: "urine", label: t("diaperUrine"), cls: "cat-urine" },
      { key: "stool", label: t("diaperStool"), cls: "cat-stool" },
      { key: "dry", label: t("diaperDry"), cls: "cat-diaper" },
    ];
    sections.push(
      state.table
        ? table(series.map((item) => ({ key: item.key, label: item.label })))
        : [h("h4", {}, t("statDiapers")), barChart({ rows, series, language })],
    );
  } else {
    sections.push(
      state.table
        ? table([
            { key: "pumpings", label: t("statPumpings") },
            { key: "pumped_ml", label: t("sumPumped"), format: (row) => (row.pumped_ml ? `${ml(row.pumped_ml)} ml` : "–") },
          ])
        : [h("h4", {}, `${t("sumPumped")} (ml)`), barChart({ rows, series: [{ key: "pumped_ml", label: t("sumPumped"), cls: "cat-pumping" }], format: ml, language })],
    );
  }
  return h("div", { class: "stats" }, ...sections.flat());
}
