/* History: measurements and diary entries of one person in time order, with filters and a plain-text copy. */

// Sibling modules are loaded with the same version query as this one so that a new release never mixes cached old files.
const query = new URL(import.meta.url).search;

const { h, s } = await import(`./dom.js${query}`);
const {
  HISTORY_PERIODS, ITEM_BY_KEY, buildHistory, formatDate, formatValue, historyFilters, itemIcon, percentileLabel,
  percentileZone, temperatureZone,
} = await import(`./model.js${query}`);
const { EVENT_ICONS, describeEvent } = await import(`./diary.js${query}`);

/** Name of a measuring item, for example "Temperature" or "Blood pressure". */
export const itemName = (itemKey, t) => (itemKey === "blood_pressure" ? t("bloodPressure") : t(`metric_${itemKey}`));

/**
 * The values of a measurement row as parts { label, value, badge?, zone? }; systolic and diastolic blood pressure are
 * shown together as "120/80 mmHg".
 */
export function measurementParts(row, t, language) {
  const { entry } = row;
  const parts = [];
  for (const key of row.metrics) {
    if (key === "bp_diastolic" && row.metrics.includes("bp_systolic")) continue;
    if (key === "bp_systolic" && entry.values.bp_diastolic !== undefined && row.metrics.includes("bp_diastolic")) {
      parts.push({ label: t("bloodPressure"), value: `${entry.values.bp_systolic}/${entry.values.bp_diastolic} mmHg` });
      continue;
    }
    const part = { label: t(`metric_${key}`), value: formatValue(key, entry.values[key], language) };
    const percentile = entry.percentiles?.[key];
    if (percentile) {
      part.badge = t("percentileShort", { p: percentileLabel(percentile.percentile) });
      part.zone = percentileZone(percentile.percentile);
    }
    if (key === "temperature" && entry.temperature_status) {
      part.badge = `${t(`tempStatus_${entry.temperature_status.status}`)} · ${t(`tempSite_${entry.temperature_status.site}`)}`;
      part.zone = temperatureZone(entry.temperature_status.status);
    }
    parts.push(part);
  }
  return parts;
}

/** The rows as plain text, oldest first, for example to read out or send to the doctor. */
export function historyText(rows, person, t, language) {
  const lines = [`${person.name} – ${t("historyTitle")}`];
  for (const row of [...rows].reverse()) {
    const when = `${formatDate(row.date, language)} ${row.time || "--:--"}`;
    if (row.kind === "entry") {
      const values = measurementParts(row, t, language)
        .map((part) => `${part.label} ${part.value}${part.badge ? ` (${part.badge})` : ""}`)
        .join(", ");
      lines.push(`${when}  ${values}${row.entry.note ? ` – ${row.entry.note}` : ""}`);
    } else {
      lines.push(`${when}  ${t(`diaryType_${row.event.type}`)}: ${describeEvent(row.event, t, language)}`);
    }
  }
  return lines.join("\n");
}

const HOUR = 3600000;
const TICK_STEPS = [3, 6, 12, 24, 48, 168].map((hours) => hours * HOUR);

/** Milliseconds of a local "YYYY-MM-DDTHH:MM"; a measurement without a time is placed at noon. */
const msOf = (row) => new Date(`${row.date}T${row.time || "12:00"}`).getTime();

/**
 * The temperature points and the medication (medicines and vaccinations, no vitamins) of the rows, oldest first:
 * { points: [{ ms, value, zone, row }], doses: [{ ms, row }] }.
 */
export function temperatureSeries(rows) {
  const points = [];
  const doses = [];
  for (const row of rows) {
    if (row.kind === "entry" && row.metrics.includes("temperature")) {
      points.push({ ms: msOf(row), value: row.entry.values.temperature, zone: temperatureZone(row.entry.temperature_status?.status), row });
    } else if (row.kind === "event" && row.event.type === "medication" && row.event.kind !== "vitamin") {
      // Daily vitamins would cover the chart without explaining the course of a fever.
      doses.push({ ms: msOf(row), row });
    }
  }
  return { points: points.sort((a, b) => a.ms - b.ms), doses: doses.sort((a, b) => a.ms - b.ms) };
}

/**
 * Temperature over time with the medication as dashed markers, so that one sees when the fever went down after a dose.
 * The coloured bands are a rough orientation (elevated from 37.5 °C, fever from 38 °C); each point has the colour of
 * its own assessment, which takes age and measuring site into account. Returns null with fewer than two temperatures.
 */
export function temperatureChart(rows, t, language) {
  const { points, doses } = temperatureSeries(rows);
  if (points.length < 2) return null;
  const width = 640;
  const height = 230;
  const left = 38;
  const right = 12;
  const top = 30;
  const bottom = 30;
  const first = Math.min(points[0].ms, doses[0]?.ms ?? Infinity);
  const last = Math.max(points[points.length - 1].ms, doses[doses.length - 1]?.ms ?? -Infinity);
  const pad = Math.max((last - first) * 0.04, HOUR / 2);
  const x0 = first - pad;
  const x1 = last + pad;
  const values = points.map((p) => p.value);
  const y0 = Math.min(35.5, Math.floor((Math.min(...values) - 0.3) * 2) / 2);
  const y1 = Math.max(40, Math.ceil((Math.max(...values) + 0.3) * 2) / 2);
  const x = (ms) => left + ((ms - x0) / (x1 - x0)) * (width - left - right);
  const y = (value) => top + ((y1 - value) / (y1 - y0)) * (height - top - bottom);
  const clock = (ms) => {
    const d = new Date(ms);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  };
  const day = (ms) => new Date(ms).toLocaleDateString(language, { day: "2-digit", month: "2-digit" });

  const step = TICK_STEPS.find((candidate) => (x1 - x0) / candidate <= 7) || TICK_STEPS[TICK_STEPS.length - 1];
  const start = new Date(x0);
  start.setHours(0, 0, 0, 0);
  const ticks = [];
  for (let ms = start.getTime(); ms <= x1; ms += step) if (ms >= x0) ticks.push(ms);

  const yTicks = [];
  for (let value = Math.ceil(y0); value <= y1; value += 1) yTicks.push(value);

  const band = (from, to, cls) => s("rect", { x: left, width: width - left - right, y: y(Math.min(to, y1)), height: Math.max(0, y(Math.max(from, y0)) - y(Math.min(to, y1))), class: cls });
  const line = points.map((p, index) => `${index ? "L" : "M"}${x(p.ms).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");

  return h(
    "div",
    { class: "temp-chart-wrap" },
    s(
      "svg",
      { viewBox: `0 0 ${width} ${height}`, class: "temp-chart", role: "img", "aria-label": t("tempChartTitle") },
      band(37.5, 38, "band-elevated"),
      band(38, y1, "band-fever"),
      ...yTicks.map((value) =>
        s("g", {}, s("line", { x1: left, x2: width - right, y1: y(value), y2: y(value), class: "grid" }), s("text", { x: left - 6, y: y(value) + 4, "text-anchor": "end", class: "axis" }, `${value}°`)),
      ),
      ...ticks.map((ms) =>
        s(
          "g",
          {},
          s("line", { x1: x(ms), x2: x(ms), y1: top, y2: height - bottom, class: "grid" }),
          s("text", { x: x(ms), y: height - bottom + 14, "text-anchor": "middle", class: "axis" }, step < 24 * HOUR && new Date(ms).getHours() ? clock(ms) : day(ms)),
        ),
      ),
      ...doses.map((dose, index) => {
        const event = dose.row.event;
        const label = [event.label, event.dose].filter(Boolean).join(" ");
        return s(
          "g",
          { class: "dose" },
          s("title", {}, `${day(dose.ms)} ${clock(dose.ms)} · ${t(`medKind_${event.kind}`)}: ${label}`),
          s("line", { x1: x(dose.ms), x2: x(dose.ms), y1: top - 4, y2: height - bottom, class: "dose-line" }),
          s("text", { x: x(dose.ms), y: top - 8 - (index % 2) * 11, "text-anchor": "middle", class: "dose-label" }, `💊 ${clock(dose.ms)}`),
        );
      }),
      s("path", { d: line, class: "temp-line" }),
      ...points.map((p) =>
        s(
          "circle",
          { cx: x(p.ms), cy: y(p.value), r: 4.5, class: `temp-point ${p.zone}` },
          s("title", {}, `${day(p.ms)} ${p.row.time || ""} · ${formatValue("temperature", p.value, language)}${p.row.entry.temperature_status ? ` · ${t(`tempStatus_${p.row.entry.temperature_status.status}`)}` : ""}`),
        ),
      ),
    ),
    h(
      "div",
      { class: "legend" },
      h("span", { class: "key fever" }),
      t("tempChartFever"),
      h("span", { class: "key elevated" }),
      t("tempChartElevated"),
      doses.length ? [h("span", { class: "key dose" }), t("tempChartDose")] : null,
    ),
  );
}

function chip(label, on, onClick) {
  return h("button", { type: "button", class: `fchip${on ? " on" : ""}`, "aria-pressed": on ? "true" : "false", onClick }, label);
}

/**
 * The history card. `state` holds { items: Set, types: Set, days } and is changed in place before `onChange()` is
 * called; the callbacks edit or delete a measurement or a diary entry, `onCopy(text)` copies the visible rows.
 */
export function historyCard({
  person, entries, events, state, t, language, onChange, onEditEntry, onDeleteEntry, onEditEvent, onDeleteEvent, onCopy, onPrint,
  onExport, note = null, maxRows = 0, compact = false, search = false,
}) {
  const available = historyFilters(entries, events);
  // Filters of values that no longer occur are dropped so that the view never stays empty without a visible reason.
  for (const key of [...state.items]) if (!available.items.includes(key)) state.items.delete(key);
  for (const key of [...state.types]) if (!available.types.includes(key)) state.types.delete(key);
  const rows = buildHistory({ entries, events, items: state.items, types: state.types, days: state.days });
  const toggle = (set, key) => () => {
    if (set.has(key)) set.delete(key);
    else set.add(key);
    onChange();
  };
  const filtered = state.items.size > 0 || state.types.size > 0;

  const filterRows = [];
  if (available.items.length) {
    filterRows.push(
      h(
        "div",
        { class: "filter-row" },
        h("span", { class: "filter-label" }, t("filterMeasurements")),
        ...available.items.map((key) => chip(`${itemIcon(key)} ${itemName(key, t)}`, state.items.has(key), toggle(state.items, key))),
      ),
    );
  }
  if (available.types.length) {
    filterRows.push(
      h(
        "div",
        { class: "filter-row" },
        h("span", { class: "filter-label" }, t("filterDiary")),
        ...available.types.map((type) => chip(`${EVENT_ICONS[type]} ${t(`diaryType_${type}`)}`, state.types.has(type), toggle(state.types, type))),
      ),
    );
  }
  const presets = [];
  if (available.items.includes("temperature")) {
    const fever = state.items.size === 1 && state.items.has("temperature") && state.types.size === (available.types.includes("medication") ? 1 : 0);
    presets.push(
      chip(`🤒 ${t("presetFever")}`, fever, () => {
        state.items = new Set(["temperature"]);
        state.types = new Set(available.types.includes("medication") ? ["medication"] : []);
        onChange();
      }),
    );
  }
  const period = h(
    "select",
    { class: "period", "aria-label": t("filterPeriod") },
    ...HISTORY_PERIODS.map((days) => h("option", { value: String(days), selected: days === state.days }, t(`period_${days}`))),
  );
  period.addEventListener("change", () => {
    state.days = Number(period.value);
    onChange();
  });

  const toolbar = h(
    "div",
    { class: "filter-row" },
    h("span", { class: "filter-label" }, t("filterPeriod")),
    period,
    ...presets,
    filtered ? h("button", { type: "button", class: "link", onClick: () => { state.items.clear(); state.types.clear(); onChange(); } }, t("filterReset")) : null,
    h("span", { class: "grow" }),
    rows.length && onPrint ? h("button", { type: "button", class: "secondary small", onClick: () => onPrint(rows) }, `🖨️ ${t("printReport")}`) : null,
    rows.length && onCopy ? h("button", { type: "button", class: "secondary small", onClick: () => onCopy(historyText(rows, person, t, language)) }, `📋 ${t("copyHistory")}`) : null,
    rows.length && onExport ? h("button", { type: "button", class: "secondary small", onClick: () => onExport(historyCsv(visibleRows(), t, language)) }, `⬇️ ${t("exportCsv")}`) : null,
  );
  // The search hides rows in place, so that typing never redraws the card and the input keeps its focus.
  const matches = (row) => !state.query || rowText(row, t, language).toLowerCase().includes(state.query.toLowerCase());
  const visibleRows = () => rows.filter(matches);
  const count = h("span", {}, t("historyCount", { count: visibleRows().length }));
  const searchInput = search
    ? h("input", { type: "search", class: "history-search", placeholder: `🔎 ${t("historySearch")}`, value: state.query || "" })
    : null;
  const shown = maxRows ? rows.slice(0, maxRows) : rows;
  const listWithSearch = () => {
    const list = historyList(shown, { t, language, onEditEntry, onDeleteEntry, onEditEvent, onDeleteEvent });
    const apply = () => {
      const items = list.querySelectorAll(".diary-event");
      shown.forEach((row, index) => {
        items[index].style.display = matches(row) ? "" : "none";
      });
      for (const day of list.querySelectorAll(".diary-day")) {
        day.style.display = [...day.querySelectorAll(".diary-event")].some((item) => item.style.display !== "none") ? "" : "none";
      }
      count.textContent = t("historyCount", { count: visibleRows().length });
    };
    searchInput?.addEventListener("input", () => {
      state.query = searchInput.value.trim();
      apply();
    });
    apply();
    return list;
  };

  return h(
    "div",
    { class: compact ? "history" : "panel-card history" },
    compact ? null : h("h2", {}, `${t("historyTitle")} – ${person.name}`),
    compact ? null : h("p", { class: "hint" }, t(events.length ? "historyHintDiary" : "historyHint")),
    h("div", { class: "filters" }, toolbar, ...filterRows),
    temperatureChart(rows, t, language),
    searchInput,
    h("div", { class: "hint" }, count, note ? ` · ${note}` : ""),
    shown.length ? listWithSearch() : h("div", { class: "empty" }, t("historyEmpty")),
  );
}

/** The rows grouped by day, newest first. */
function historyList(rows, { t, language, onEditEntry, onDeleteEntry, onEditEvent, onDeleteEvent }) {
  const days = [];
  for (const row of rows) {
    if (!days.length || days[days.length - 1].date !== row.date) days.push({ date: row.date, rows: [] });
    days[days.length - 1].rows.push(row);
  }
  const editable = !!(onEditEntry && onDeleteEntry && onEditEvent && onDeleteEvent);
  const actions = (onEdit, onDelete) =>
    !editable
      ? null
      : h(
      "span",
      { class: "row-actions" },
      h("button", { class: "icon", title: t("edit"), onClick: onEdit }, "✎"),
      h("button", { class: "icon danger", title: t("delete"), onClick: onDelete }, "✕"),
    );
  return h(
    "div",
    { class: "diary-days" },
    ...days.map((day) =>
      h(
        "div",
        { class: "diary-day" },
        h("h4", {}, formatDate(day.date, language)),
        ...day.rows.map((row) => {
          if (row.kind === "event") {
            const { event } = row;
            return h(
              "div",
              { class: `diary-event type-${event.type}` },
              h("span", { class: "diary-icon" }, EVENT_ICONS[event.type]),
              h("span", { class: "diary-time" }, row.time),
              h("span", { class: "diary-text" }, h("b", {}, t(`diaryType_${event.type}`)), ` ${describeEvent(event, t, language)}`),
              actions(() => onEditEvent?.(event), () => onDeleteEvent?.(event)),
            );
          }
          const parts = measurementParts(row, t, language);
          return h(
            "div",
            { class: "diary-event type-measure" },
            h("span", { class: "diary-icon", title: ITEM_BY_KEY[row.item] ? itemName(row.item, t) : "" }, itemIcon(row.item)),
            h("span", { class: `diary-time${row.time ? "" : " none"}`, title: row.time ? "" : t("noTime") }, row.time || "–"),
            h(
              "span",
              { class: "diary-text" },
              ...parts.map((part, index) =>
                h(
                  "span",
                  { class: "measure-part" },
                  index ? " · " : "",
                  `${part.label} `,
                  h("b", {}, part.value),
                  part.badge ? [" ", h("span", { class: `badge ${part.zone}` }, part.badge)] : null,
                ),
              ),
              row.entry.note ? h("div", { class: "hint" }, row.entry.note) : null,
            ),
            actions(() => onEditEntry?.(row.entry), () => onDeleteEntry?.(row.entry)),
          );
        }),
      ),
    ),
  );
}

const escapeHtml = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// Fixed colours for the printed report, which has no Home Assistant theme.
const REPORT_STYLES = `
body { font: 12px/1.45 -apple-system, "Segoe UI", Roboto, sans-serif; color: #212121; margin: 24px; }
h1 { font-size: 20px; margin: 0 0 4px; } h2 { font-size: 14px; margin: 18px 0 6px; }
.meta { color: #555; margin-bottom: 4px; }
table { border-collapse: collapse; width: 100%; }
th, td { text-align: left; padding: 4px 6px; border-bottom: 1px solid #ddd; vertical-align: top; }
th { font-size: 11px; color: #555; }
td.when { white-space: nowrap; font-variant-numeric: tabular-nums; }
.badge { font-size: 10px; padding: 0 6px; border-radius: 8px; border: 1px solid #999; }
.badge.outside { border-color: #e53935; color: #e53935; } .badge.edge { border-color: #c79100; color: #8a6400; }
svg { width: 100%; max-width: 760px; }
.grid { stroke: #ddd; } .axis { font-size: 10px; fill: #666; }
.band-fever { fill: #e53935; opacity: .1; } .band-elevated { fill: #f9a825; opacity: .14; }
.temp-line { fill: none; stroke: #444; stroke-width: 1.5; }
.temp-point { fill: #43a047; stroke: #fff; } .temp-point.edge { fill: #f9a825; } .temp-point.outside { fill: #e53935; }
.dose-line { stroke: #1976d2; stroke-width: 1.5; stroke-dasharray: 4 3; } .dose-label { font-size: 10px; fill: #1976d2; font-weight: 600; }
.foot { margin-top: 18px; color: #777; font-size: 11px; }
@media print { body { margin: 12mm; } }
`;

/**
 * A printable report of the rows (oldest first) for the doctor: person, age, latest weight and height, the temperature
 * chart and the timeline. `facts` are extra lines (for example age and weight), `period` describes the filter.
 */
export function historyReport({ person, rows, facts = [], period, t, language }) {
  const chart = temperatureChart(rows, t, language);
  const lines = [...rows].reverse().map((row) => {
    const when = `${formatDate(row.date, language)} ${row.time || "--:--"}`;
    let what;
    if (row.kind === "entry") {
      what = measurementParts(row, t, language)
        .map((part) => `${escapeHtml(part.label)} <b>${escapeHtml(part.value)}</b>${part.badge ? ` <span class="badge ${part.zone}">${escapeHtml(part.badge)}</span>` : ""}`)
        .join(" · ");
      if (row.entry.note) what += ` – ${escapeHtml(row.entry.note)}`;
    } else {
      what = `<b>${escapeHtml(t(`diaryType_${row.event.type}`))}</b> ${escapeHtml(describeEvent(row.event, t, language))}`;
    }
    return `<tr><td class="when">${escapeHtml(when)}</td><td>${what}</td></tr>`;
  });
  return `<!DOCTYPE html><html lang="${escapeHtml(language)}"><head><meta charset="utf-8"><title>${escapeHtml(person.name)} – ${escapeHtml(t("reportTitle"))}</title><style>${REPORT_STYLES}</style></head><body>
<h1>${escapeHtml(person.name)} – ${escapeHtml(t("reportTitle"))}</h1>
${facts.map((fact) => `<div class="meta">${escapeHtml(fact)}</div>`).join("")}
<div class="meta">${escapeHtml(period)}</div>
${chart ? `<h2>${escapeHtml(t("tempChartTitle"))}</h2>${chart.querySelector("svg").outerHTML}` : ""}
<h2>${escapeHtml(t("historyTitle"))}</h2>
<table><thead><tr><th>${escapeHtml(t("reportWhen"))}</th><th>${escapeHtml(t("reportWhat"))}</th></tr></thead><tbody>${lines.join("")}</tbody></table>
<div class="foot">${escapeHtml(t("reportFoot", { date: new Date().toLocaleString(language) }))}</div>
</body></html>`;
}

/** One row as plain text, for the search and the export. */
export function rowText(row, t, language) {
  if (row.kind === "entry") {
    const values = measurementParts(row, t, language).map((part) => `${part.label} ${part.value}${part.badge ? ` (${part.badge})` : ""}`);
    return `${values.join(", ")}${row.entry.note ? ` – ${row.entry.note}` : ""}`;
  }
  return `${t(`diaryType_${row.event.type}`)}: ${describeEvent(row.event, t, language)}`;
}

const csvCell = (value) => {
  const text = String(value ?? "");
  return /[;"\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** The rows as CSV (semicolon separated, oldest first) with date, time, end, kind, description, amounts and note. */
export function historyCsv(rows, t, language) {
  const header = [t("csvDate"), t("csvTime"), t("csvEnd"), t("csvKind"), t("csvWhat"), "ml", "min", t("note")];
  const lines = [header];
  for (const row of [...rows].reverse()) {
    if (row.kind === "entry") {
      lines.push([row.date, row.time, "", t("csvMeasurement"), rowText(row, t, language).replace(/ – .*$/, ""), "", "", row.entry.note || ""]);
    } else {
      const event = row.event;
      lines.push([
        row.date,
        row.time,
        event.end ? event.end.slice(11, 16) : "",
        t(`diaryType_${event.type}`),
        describeEvent({ ...event, note: "" }, t, language),
        event.amount_ml ?? "",
        event.duration_min ?? "",
        event.note || "",
      ]);
    }
  }
  // The byte order mark lets spreadsheet programs read the umlauts correctly.
  return `\ufeff${lines.map((line) => line.map(csvCell).join(";")).join("\r\n")}\r\n`;
}

/** Offers a text as a file to download. */
export function downloadFile(name, text, type = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
