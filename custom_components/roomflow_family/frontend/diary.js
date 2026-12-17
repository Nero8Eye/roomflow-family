/* Baby diary: today's totals, the recent days, the entries of the diary and the form of one entry. */

// Sibling modules are loaded with the same version query as this one so that a new release never mixes cached old files.
const query = new URL(import.meta.url).search;

const { h, s } = await import(`./dom.js${query}`);
const {
  ACTIVITY_KINDS, BILIRUBIN_UNITS, DOCTOR_KINDS, EVENT_TYPES, FEEDING_KINDS, MEDICATION_KINDS, MILK_TEETH, REACTIONS, SEVERITIES, SIDES,
  STOOL_COLORS, SYMPTOM_KINDS, formatDate,
  formatMinutes, formatNumber, groupByDay, parseNumberInput, sleepMinutes, timeOf, toLocalIso,
} = await import(`./model.js${query}`);

export const EVENT_ICONS = {
  feeding: "🍼", diaper: "🧷", sleep: "😴", bilirubin: "🟡", medication: "💊", activity: "🚶", pumping: "🥛", symptom: "🤧",
  doctor: "🩺", tooth: "🦷", other: "📝",
};

/** A one-line description of an entry, for example "Bottle · 120 ml" or "Urine + stool (green)". */
export function describeEvent(event, t, language = "en") {
  const parts = [];
  const amount = () => {
    if (event.amount_ml !== undefined) parts.push(`${formatNumber(event.amount_ml, language, 0)} ml`);
    if (event.duration_min !== undefined) parts.push(`${formatNumber(event.duration_min, language, 0)} min`);
  };
  if (event.type === "feeding") {
    parts.push(t(`feedKind_${event.kind}`));
    if (event.side) parts.push(t(`side_${event.side}`));
    if (event.running) parts.push(t("feedRunning"));
    if (event.food) parts.push(event.food);
    if (event.reaction && event.reaction !== "none") parts.push(`${t("reaction")}: ${t(`reaction_${event.reaction}`)}`);
    amount();
  } else if (event.type === "pumping") {
    if (event.side) parts.push(t(`side_${event.side}`));
    if (event.running) parts.push(t("feedRunning"));
    amount();
  } else if (event.type === "symptom") {
    parts.push(t(`symptom_${event.kind}`));
    if (event.severity) parts.push(t(`severity_${event.severity}`));
    if (event.label) parts.push(event.label);
  } else if (event.type === "doctor") {
    parts.push(t(`doctor_${event.kind}`));
    if (event.label) parts.push(event.label);
  } else if (event.type === "tooth") {
    parts.push(`${t(`toothName_${event.tooth % 10}`)} ${t(`toothJaw_${Math.floor(event.tooth / 10)}`)}`);
  } else if (event.type === "diaper") {
    parts.push([event.urine ? t("diaperUrine") : null, event.stool ? t("diaperStool") : null].filter(Boolean).join(" + ") || t("diaperDry"));
    if (event.stool_color) parts.push(t(`stoolColor_${event.stool_color}`));
  } else if (event.type === "sleep") {
    parts.push(event.end ? `${timeOf(event.time)}–${timeOf(event.end)} · ${formatMinutes(sleepMinutes(event))}` : t("sleepOngoing"));
  } else if (event.type === "bilirubin") {
    parts.push(`${formatNumber(event.value, language, 1)} ${t(`bilirubinUnit_${event.unit}`)}`);
  } else if (event.type === "medication") {
    // "Medication: Paracetamol" instead of "Medication: Medicine · Paracetamol"; vitamins and vaccinations are named.
    if (event.kind !== "medicine") parts.push(t(`medKind_${event.kind}`));
    parts.push(event.label);
    if (event.dose) parts.push(event.dose);
  } else if (event.type === "activity") {
    parts.push(t(`activityKind_${event.kind}`));
    if (event.duration_min !== undefined) parts.push(`${formatNumber(event.duration_min, language, 0)} min`);
  } else {
    parts.push(event.label);
  }
  if (event.note) parts.push(event.note);
  return parts.join(" · ");
}

/** "today 08:05", "yesterday 21:30" or "03.11. 12:00" for a local date and time. */
function whenText(iso, today, t, language) {
  const day = iso.slice(0, 10);
  const yesterday = new Date(`${today}T12:00:00`);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayIso = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, "0")}-${String(yesterday.getDate()).padStart(2, "0")}`;
  const label = day === today ? t("diaryToday") : day === yesterdayIso ? t("diaryYesterday") : formatDate(day, language);
  return `${label} ${timeOf(iso)}`;
}

const clock = (iso) => timeOf(iso);
/** A day label inside a sentence starts in lower case ("since today 11:00"). */
const inSentence = (text) => text.charAt(0).toLowerCase() + text.slice(1);

/** Stacked bars (night and naps) of the last days with the guideline range of the daily sleep. */
function sleepChart(stats, info, t) {
  const days = [...stats.days].reverse();
  const width = 320;
  const height = 130;
  const left = 8;
  const bottom = 18;
  const top = 14;
  const maxMinutes = Math.max(info.total_max_hours * 60 + 60, ...days.map((day) => day.total));
  const y = (minutes) => top + (height - top - bottom) * (1 - minutes / maxMinutes);
  const slot = (width - left * 2) / days.length;
  const bars = days.map((day, index) => {
    const x = left + index * slot + slot * 0.18;
    const w = slot * 0.64;
    return s(
      "g",
      {},
      s("rect", { x, y: y(day.night), width: w, height: Math.max(0, y(0) - y(day.night)), class: "bar-night" }),
      s("rect", { x, y: y(day.night + day.nap), width: w, height: Math.max(0, y(day.night) - y(day.night + day.nap)), class: "bar-nap" }),
      day.total ? s("text", { x: x + w / 2, y: y(day.total) - 3, "text-anchor": "middle", class: "bar-label" }, (day.total / 60).toFixed(1)) : null,
      s("text", { x: x + w / 2, y: height - 4, "text-anchor": "middle", class: "bar-label" }, day.date.slice(8, 10)),
    );
  });
  return s(
    "svg",
    { viewBox: `0 0 ${width} ${height}`, class: "sleep-chart", role: "img" },
    s("rect", { x: left, y: y(info.total_max_hours * 60), width: width - left * 2, height: y(info.total_min_hours * 60) - y(info.total_max_hours * 60), class: "bar-range" }),
    ...bars,
  );
}

/**
 * The sleep card: state with the start/stop button, the forecast of the next sleep, the guideline of the age and the
 * statistics of the last days. `onToggle` starts or ends the sleep. The compact variant leaves out the guideline and
 * the statistics.
 */
export function sleepCard({ person, now = new Date(), t, language, onToggle, compact = false, showToggle = true }) {
  const sleep = person.diary?.sleep;
  if (!sleep) return null;
  const today = toLocalIso(now).slice(0, 10);
  const minutesSince = (iso) => Math.max(0, Math.round((now - new Date(iso)) / 60000));
  const info = sleep.guideline;
  const sleeping = sleep.state === "sleeping";
  const children = compact && !showToggle ? [] : [h("h3", {}, t("sleepTitle"))];

  let status;
  if (sleep.state === "unknown") status = t("sleepUnknown");
  else status = t(sleeping ? "sleepIsSleeping" : "sleepIsAwake", { time: inSentence(whenText(sleep.since, today, t, language)), duration: formatMinutes(minutesSince(sleep.since)) });
  // Without its own button the state is shown by the timers next to it, so it is left out here.
  if (showToggle || sleep.state === "unknown") {
    children.push(
      h(
        "div",
        { class: "sleep-top" },
        h("div", { class: `sleep-status ${sleeping ? "asleep" : ""}` }, status),
        showToggle ? h("button", { type: "button", class: "quick sleep-toggle", onClick: onToggle }, `${EVENT_ICONS.sleep} ${t(sleeping ? "sleepStopNow" : "sleepStartNow")}`) : null,
      ),
    );
  }

  const next = sleep.next;
  if (next) {
    children.push(
      h(
        "div",
        { class: `sleep-next ${next.overdue ? "overdue" : ""}` },
        h("div", { class: "label" }, `${t("sleepNext")} · ${t(`sleepNextType_${next.type}`)}`),
        h("div", { class: "number" }, t("sleepNextAround", { time: next.time.slice(0, 10) === today ? clock(next.time) : inSentence(whenText(next.time, today, t, language)) })),
        h("div", { class: "sub" }, t("sleepNextRange", { from: clock(next.earliest), to: clock(next.latest) })),
        next.overdue ? h("div", { class: "hint warn" }, t("sleepOverdue")) : null,
        h("div", { class: "hint" }, next.basis === "blend" ? t("sleepBasis_blend", { count: sleep.wake_window.samples, name: person.name }) : t("sleepBasis_guideline")),
      ),
    );
  }
  if (sleeping && sleep.expected_wake) {
    children.push(h("div", { class: "hint" }, t("sleepExpectedWake", { duration: formatMinutes(sleep.nap_minutes), time: clock(sleep.expected_wake) })));
  }

  if (compact) return h("div", { class: "sleep-card compact" }, ...children);

  const range = (low, high) => (low === high ? String(low) : `${low}–${high}`);
  const wake = sleep.wake_window;
  const facts = [
    t("sleepGuideline", { min: info.wake_min, max: info.wake_max, naps: range(info.naps_min, info.naps_max), hours: range(info.total_min_hours, info.total_max_hours) }),
    wake.own_median !== null ? t("sleepWakeWindow", { used: wake.used, own: wake.own_median }) : t("sleepWakeWindowNoOwn", { used: wake.used }),
    t("sleepBedtime", { time: sleep.bedtime }),
    t("sleepNapsToday", { count: sleep.naps_today }),
  ];
  children.push(h("div", { class: "sleep-facts" }, ...facts.map((text) => h("div", { class: "hint" }, text))));

  const stats = sleep.stats;
  if (stats.days.some((day) => day.total)) {
    children.push(
      h("h3", { style: "margin-top:16px" }, t("sleepStats")),
      sleepChart(stats, info, t),
      h("div", { class: "legend" }, h("span", { class: "key night" }), t("colNight"), h("span", { class: "key nap" }), t("colNaps"), h("span", { class: "key range" }), `${range(info.total_min_hours, info.total_max_hours)} h`),
    );
    if (stats.average) {
      const average = stats.average;
      children.push(
        h("div", { class: "hint" }, t("sleepAverage", { days: average.days, total: formatMinutes(average.total), night: formatMinutes(average.night), nap: formatMinutes(average.nap), naps: formatNumber(average.naps, language, 1) })),
        h("div", { class: `hint ${stats.status === "within" ? "" : "warn"}` }, t(`sleepAssess_${stats.status}`, { hours: range(info.total_min_hours, info.total_max_hours) })),
      );
    }
  }
  children.push(h("p", { class: "hint" }, t("sleepDisclaimer")));
  return h("div", { class: "panel-card sleep-card" }, ...children);
}

/** Today's totals as tiles, with the time of the last feeding and the last diaper change. */
export function diaryToday({ person, today, t, language }) {
  const diary = person.diary;
  const sum = diary?.today || { feedings: 0, milk_ml: 0, wet_diapers: 0, stools: 0, sleep_minutes: 0 };
  const tile = (label, value) => h("div", { class: "value-card" }, h("div", { class: "label" }, label), h("div", { class: "number" }, value));
  const last = (label, iso) => h("div", { class: "hint" }, `${label}: ${iso ? whenText(iso, today, t, language) : t("diaryNever")}`);
  return h(
    "div",
    {},
    h(
      "div",
      { class: "values" },
      tile(t("sumFeedings"), String(sum.feedings)),
      tile(t("sumMilk"), `${formatNumber(sum.milk_ml, language, 0)} ml`),
      tile(t("sumWet"), String(sum.wet_diapers)),
      tile(t("sumStools"), String(sum.stools)),
      tile(t("sumSleep"), formatMinutes(sum.sleep_minutes)),
      sum.pumped_ml ? tile(t("sumPumped"), `${formatNumber(sum.pumped_ml, language, 0)} ml`) : null,
    ),
    last(t("diaryLastFeeding"), diary?.last_feeding),
    diary?.last_side ? h("div", { class: "hint" }, `${t("diaryLastSide")}: ${t(`side_${diary.last_side}`)}`) : null,
    last(t("diaryLastDiaper"), diary?.last_diaper),
  );
}

/** Table of the totals of the last days (days without any entry are left out). */
export function diaryDays({ person, t, language }) {
  const days = (person.diary?.days || []).filter((day) => day.feedings || day.wet_diapers || day.stools || day.sleep_minutes);
  if (!days.length) return null;
  return h(
    "table",
    { class: "entries" },
    h(
      "thead",
      {},
      h("tr", {}, ...["colDay", "sumFeedings", "sumMilk", "sumWet", "sumStools", "sumSleep"].map((key) => h("th", {}, t(key)))),
    ),
    h(
      "tbody",
      {},
      ...days.map((day) =>
        h(
          "tr",
          {},
          h("td", {}, formatDate(day.date, language)),
          h("td", {}, String(day.feedings)),
          h("td", {}, day.milk_ml ? `${formatNumber(day.milk_ml, language, 0)} ml` : "–"),
          h("td", {}, String(day.wet_diapers)),
          h("td", {}, String(day.stools)),
          h("td", {}, day.sleep_minutes ? formatMinutes(day.sleep_minutes) : "–"),
        ),
      ),
    ),
  );
}

/** The entries grouped by day with edit and delete buttons. */
export function diaryEntries({ events, t, language, onEdit, onDelete }) {
  if (!events.length) return h("div", { class: "empty" }, t("diaryEmpty"));
  return h(
    "div",
    { class: "diary-days" },
    ...groupByDay(events).map(({ day, events: items }) =>
      h(
        "div",
        { class: "diary-day" },
        h("h4", {}, formatDate(day, language)),
        ...items.map((event) =>
          h(
            "div",
            { class: `diary-event type-${event.type}` },
            h("span", { class: "diary-icon", title: t(`diaryType_${event.type}`) }, EVENT_ICONS[event.type]),
            h("span", { class: "diary-time" }, timeOf(event.time)),
            h("span", { class: "diary-text" }, h("b", {}, t(`diaryType_${event.type}`)), ` ${describeEvent(event, t, language)}`),
            onEdit || onDelete
              ? h(
                  "span",
                  { class: "row-actions" },
                  onEdit ? h("button", { class: "icon", title: t("edit"), onClick: () => onEdit(event) }, "✎") : null,
                  onDelete ? h("button", { class: "icon danger", title: t("delete"), onClick: () => onDelete(event) }, "✕") : null,
                )
              : null,
          ),
        ),
      ),
    ),
  );
}

/**
 * Opens the dialog for one diary entry in `host`; a new entry can switch its type, an existing one keeps it.
 * `onSave(event, { saveMedicine })` receives the validated raw entry. `context` holds { last, prefill, medicines, status }:
 * the newest entry per type, an explicit template, the medicine cabinet and the medication status of the person.
 */
export function openEventDialog({ host, person, event, type, t, language, onSave, context = {} }) {
  const error = h("div", { class: "error" });
  const fields = h("div");
  let current = type;
  let form;
  const build = () => {
    form = eventForm({ type: current, event: event && event.type === current ? event : null, t, language, context });
    fields.replaceChildren(form.node);
  };
  build();
  const typeSelect = h(
    "select",
    { disabled: !!event },
    ...EVENT_TYPES.map((value) => h("option", { value, selected: value === current }, `${EVENT_ICONS[value]} ${t(`diaryType_${value}`)}`)),
  );
  typeSelect.addEventListener("change", () => {
    current = typeSelect.value;
    build();
  });
  const dialog = h("dialog", {});
  const root = h(
    "form",
    { method: "dialog" },
    h("header", {}, `${event ? t("editEvent") : t("newEvent")} – ${person.name}`),
    h("div", { class: "body" }, typeSelect, fields, error),
    h(
      "footer",
      {},
      h("button", { type: "button", class: "secondary", onClick: () => dialog.close() }, t("cancel")),
      h("button", { type: "submit", class: "primary" }, t("save")),
    ),
  );
  root.addEventListener("submit", (submitted) => {
    submitted.preventDefault();
    const result = form.read();
    if (result.error) {
      error.textContent = t(result.error);
      return;
    }
    onSave(result.event, { saveMedicine: result.saveMedicine });
    dialog.close();
  });
  dialog.append(root);
  dialog.addEventListener("close", () => dialog.remove());
  host.replaceChildren(dialog);
  dialog.showModal();
}

/** One button per entry type that opens the entry dialog. */
export function quickButtons({ t, onAdd }) {
  return h(
    "div",
    { class: "quick-row" },
    ...EVENT_TYPES.map((type) => h("button", { type: "button", class: "quick", onClick: () => onAdd(type) }, `${EVENT_ICONS[type]} ${t(`diaryType_${type}`)}`)),
  );
}

// Entry types whose new entries start with the values of the last entry ("like last time").
const PREFILL_TYPES = ["feeding", "pumping", "activity", "bilirubin", "symptom"];

/** An entry without its identity and time, usable as a template. */
function stripEvent(event) {
  const { id: _id, time: _time, note: _note, end: _end, ...rest } = event;
  return rest;
}

/** The template for a new entry from the last one of its type; breastfeeding switches to the other breast. */
export function templateFrom(type, last) {
  if (!last || !PREFILL_TYPES.includes(type)) return null;
  const template = stripEvent(last);
  if (type === "bilirubin") return { unit: template.unit };
  if (type === "feeding" && template.kind === "breast" && (template.side === "left" || template.side === "right")) {
    template.side = template.side === "left" ? "right" : "left";
  }
  return template;
}

/** The newest entry of every type, from entries in any order. */
export function lastByType(events) {
  const result = {};
  for (const event of events || []) if (!result[event.type] || event.time > result[event.type].time) result[event.type] = event;
  return result;
}

const select = (options, value) =>
  h("select", {}, ...options.map(([optionValue, text]) => h("option", { value: optionValue, selected: optionValue === value }, text)));

/**
 * The form fields of an entry. Returns { node, read }: `read()` gives { event } with the raw entry or { error } with
 * the key of a message when a required field is missing.
 */
export function eventForm({ type, event, t, language, context = {} }) {
  const field = (label, control, extra) => h("label", { class: "field" }, label, control, extra || null);
  const time = h("input", { type: "datetime-local", value: event?.time || toLocalIso(), required: true });
  const note = h("input", { type: "text", value: event?.note || "", maxLength: 200 });
  const nodes = [field(t("eventTime"), time)];
  let collect = () => ({});
  // A new entry starts from an explicit template (for example "give again") or from the last entry of its type.
  const last = context.last?.[type];
  const prefill = event ? null : context.prefill?.type === type ? stripEvent(context.prefill) : templateFrom(type, last);
  const src = event || prefill;
  if (prefill && !context.prefill && last) {
    const otherSide = type === "feeding" && prefill.side && prefill.side !== last.side;
    nodes.push(h("p", { class: "hint wide" }, t(otherSide ? "prefilledOtherSide" : "prefilledFromLast", { time: `${formatDate(last.time.slice(0, 10), language)} ${timeOf(last.time)}` })));
  }

  if (type === "feeding") {
    const kind = select(FEEDING_KINDS.map((k) => [k, t(`feedKind_${k}`)]), src?.kind || "bottle");
    const amount = h("input", { type: "text", inputMode: "decimal", value: src?.amount_ml ?? "", maxLength: 5 });
    const duration = h("input", { type: "text", inputMode: "decimal", value: src?.duration_min ?? "", maxLength: 5 });
    const side = select([["", t("sideNone")], ...SIDES.map((v) => [v, t(`side_${v}`)])], src?.side || "");
    const sideField = field(t("feedSide"), side);
    const sync = () => {
      sideField.style.display = kind.value === "breast" ? "" : "none";
    };
    kind.addEventListener("change", sync);
    sync();
    const food = h("input", { type: "text", value: src?.food || "", maxLength: 40 });
    const reaction = select([["", t("reactionNone")], ...REACTIONS.map((r) => [r, t(`reaction_${r}`)])], src?.reaction || "");
    const foodFields = [field(t("food"), food, h("span", { class: "hint" }, t("foodHint"))), field(t("reaction"), reaction)];
    const syncSolid = () => {
      for (const node of foodFields) node.style.display = kind.value === "solid" ? "" : "none";
    };
    kind.addEventListener("change", syncSolid);
    syncSolid();
    nodes.push(field(t("feedKind"), kind), sideField, field(t("feedAmount"), amount), field(t("feedDuration"), duration), ...foodFields);
    collect = () => ({
      kind: kind.value,
      side: kind.value === "breast" ? side.value : "",
      amount_ml: amount.value.trim(),
      duration_min: duration.value.trim(),
      ...(kind.value === "solid" ? { food: food.value.trim(), reaction: reaction.value } : {}),
      // A running timer keeps running when other fields are edited.
      ...(event?.running ? { running: true } : {}),
    });
  } else if (type === "pumping") {
    const side = select([["", t("sideNone")], ...SIDES.map((v) => [v, t(`side_${v}`)])], src?.side || "");
    const amount = h("input", { type: "text", inputMode: "decimal", value: src?.amount_ml ?? "", maxLength: 5 });
    const duration = h("input", { type: "text", inputMode: "decimal", value: src?.duration_min ?? "", maxLength: 5 });
    nodes.push(field(t("feedSide"), side), field(t("feedAmount"), amount), field(t("feedDuration"), duration));
    collect = () => ({ side: side.value, amount_ml: amount.value.trim(), duration_min: duration.value.trim(), ...(event?.running ? { running: true } : {}) });
  } else if (type === "symptom") {
    const kind = select(SYMPTOM_KINDS.map((k) => [k, t(`symptom_${k}`)]), src?.kind || "cold");
    const severity = select([["", t("severityNone")], ...SEVERITIES.map((k) => [k, t(`severity_${k}`)])], src?.severity || "");
    const label = h("input", { type: "text", value: src?.label || "", maxLength: 40 });
    nodes.push(field(t("symptomKind"), kind), field(t("severity"), severity), h("div", { class: "wide" }, field(t("symptomText"), label)));
    collect = () => ({ kind: kind.value, severity: severity.value, label: label.value.trim() });
  } else if (type === "doctor") {
    const kind = select(DOCTOR_KINDS.map((k) => [k, t(`doctor_${k}`)]), src?.kind || "checkup");
    const label = h("input", { type: "text", value: src?.label || "", maxLength: 40 });
    nodes.push(field(t("doctorKind"), kind), field(t("doctorWho"), label), h("p", { class: "hint wide" }, t("doctorHint")));
    collect = () => ({ kind: kind.value, label: label.value.trim() });
  } else if (type === "tooth") {
    const taken = new Set(Object.keys(context.teeth || {}).map(Number));
    if (event) taken.delete(event.tooth);
    let chosen = src?.tooth || null;
    const chart = h("div", { class: "wide" });
    const draw = () =>
      chart.replaceChildren(
        teethChart({
          teeth: context.teeth || {},
          selected: chosen,
          t,
          onPick: (tooth) => {
            if (taken.has(tooth)) return;
            chosen = tooth;
            draw();
          },
        }),
        h("p", { class: "hint" }, chosen ? `${t(`toothName_${chosen % 10}`)} ${t(`toothJaw_${Math.floor(chosen / 10)}`)}` : t("toothPick")),
      );
    draw();
    nodes[0] = field(t("toothDate"), time);
    nodes.push(chart);
    collect = () => ({ tooth: chosen });
  } else if (type === "medication") {
    const medicines = context.medicines || [];
    // A template without a link to the cabinet still finds its medicine by name.
    const byName = medicines.find((m) => src?.label && m.name.toLowerCase() === src.label.toLowerCase());
    const known = src?.medicine_id && medicines.some((m) => m.id === src.medicine_id) ? src.medicine_id : byName?.id || "";
    const cabinet = select([["", t("medFromCabinetNone")], ...medicines.map((m) => [m.id, [m.name, m.dose].filter(Boolean).join(" · ")])], known);
    const kind = select(MEDICATION_KINDS.map((k) => [k, t(`medKind_${k}`)]), src?.kind || "medicine");
    const label = h("input", { type: "text", value: src?.label || "", maxLength: 40 });
    const dose = h("input", { type: "text", value: src?.dose || "", maxLength: 40 });
    const interval = h("input", { type: "text", inputMode: "decimal", value: src?.interval_h ?? "", maxLength: 5 });
    const perDay = h("input", { type: "text", inputMode: "numeric", value: src?.max_per_day ?? "", maxLength: 2 });
    const save = h("input", { type: "checkbox" });
    const saveRow = h("label", { class: "check wide" }, save, t("medSaveToCabinet"));
    const warning = h("p", { class: "hint warn wide" });
    const sync = () => {
      saveRow.style.display = !event && !cabinet.value && label.value.trim() ? "" : "none";
      const item = event ? null : (context.status || []).find((s) => s.label.toLowerCase() === label.value.trim().toLowerCase());
      if (item?.limit_reached) warning.textContent = t("doseLimitReached", { count: item.count_24h, time: `${formatDate(item.next_allowed.slice(0, 10), language)} ${timeOf(item.next_allowed)}` });
      else if (item && !item.allowed_now) warning.textContent = t("doseTooEarly", { last: timeOf(item.last), time: timeOf(item.next_allowed) });
      else warning.textContent = "";
    };
    cabinet.addEventListener("change", () => {
      const medicine = medicines.find((m) => m.id === cabinet.value);
      if (medicine) {
        kind.value = medicine.kind;
        label.value = medicine.name;
        dose.value = medicine.dose || "";
        interval.value = medicine.interval_h ?? "";
        perDay.value = medicine.max_per_day ?? "";
        save.checked = false;
      }
      sync();
    });
    label.addEventListener("input", sync);
    sync();
    nodes.push(
      medicines.length ? h("div", { class: "wide" }, field(t("medFromCabinet"), cabinet)) : null,
      field(t("medKind"), kind),
      field(t("medName"), label, h("span", { class: "hint" }, t("medNameHint"))),
      field(t("medDose"), dose),
      field(t("medInterval"), interval),
      field(t("medPerDay"), perDay),
      h("p", { class: "hint wide" }, t("medRulesHint")),
      warning,
      saveRow,
    );
    collect = () => ({
      kind: kind.value,
      label: label.value.trim(),
      dose: dose.value.trim(),
      interval_h: interval.value.trim().replace(",", "."),
      max_per_day: perDay.value.trim(),
      ...(cabinet.value ? { medicine_id: cabinet.value } : {}),
      _saveMedicine: save.checked && saveRow.style.display !== "none",
    });
  } else if (type === "activity") {
    const kind = select(ACTIVITY_KINDS.map((k) => [k, t(`activityKind_${k}`)]), src?.kind || "walk");
    const duration = h("input", { type: "text", inputMode: "decimal", value: src?.duration_min ?? "", maxLength: 5 });
    nodes.push(field(t("activityKind"), kind), field(t("feedDuration"), duration));
    collect = () => ({ kind: kind.value, duration_min: duration.value.trim() });
  } else if (type === "diaper") {
    const urine = h("input", { type: "checkbox", checked: src ? !!src.urine : true });
    const stool = h("input", { type: "checkbox", checked: !!src?.stool });
    const color = select([["", t("stoolColorNone")], ...STOOL_COLORS.map((c) => [c, t(`stoolColor_${c}`)])], src?.stool_color || "");
    const warning = h("span", { class: "hint warn" });
    const sync = () => {
      color.disabled = !stool.checked;
      warning.textContent = stool.checked && ["pale", "black", "red"].includes(color.value) ? t("stoolColorWarning") : "";
    };
    stool.addEventListener("change", sync);
    color.addEventListener("change", sync);
    sync();
    nodes.push(
      h("div", { class: "wide checks" }, h("label", { class: "check" }, urine, t("diaperUrine")), h("label", { class: "check" }, stool, t("diaperStool"))),
      h("div", { class: "wide" }, field(t("stoolColor"), color, warning)),
    );
    collect = () => ({ urine: urine.checked, stool: stool.checked, stool_color: stool.checked ? color.value : "" });
  } else if (type === "sleep") {
    const end = h("input", { type: "datetime-local", value: src?.end || "" });
    nodes[0] = field(t("sleepStart"), time);
    nodes.push(field(t("sleepEnd"), end));
    collect = () => ({ end: end.value });
  } else if (type === "bilirubin") {
    const value = h("input", { type: "text", inputMode: "decimal", value: src?.value ?? "", maxLength: 6 });
    const unit = select(BILIRUBIN_UNITS.map((u) => [u, t(`bilirubinUnit_${u}`)]), src?.unit || (language.startsWith("en") ? "mgdl" : "umol"));
    nodes.push(field(t("bilirubinValue"), value), field(t("bilirubinUnit"), unit), h("p", { class: "hint" }, t("bilirubinNote")));
    collect = () => ({ value: parseNumberInput(value.value.trim()), unit: unit.value });
  } else {
    const label = h("input", { type: "text", value: src?.label || "", maxLength: 40 });
    nodes.push(field(t("otherLabel"), label, h("span", { class: "hint" }, t("otherLabelHint"))));
    collect = () => ({ label: label.value.trim() });
  }
  nodes.push(field(t("note"), note));

  return {
    node: h("div", { class: "form-grid" }, ...nodes),
    read() {
      if (!time.value) return { error: "eventNeedsValue" };
      const extra = collect();
      if (type === "bilirubin" && extra.value === null) return { error: "eventNeedsValue" };
      if ((type === "other" || type === "medication") && !extra.label) return { error: "eventNeedsValue" };
      if (type === "tooth" && !extra.tooth) return { error: "toothPick" };
      const { _saveMedicine: saveMedicine = false, ...fields } = extra;
      return { event: { ...(event ? { id: event.id } : {}), type, time: time.value, note: note.value.trim(), ...fields }, saveMedicine };
    },
  };
}

export { EVENT_TYPES };

/**
 * Medicines of the last 24 hours with the time of the next allowed dose according to the rules the user entered.
 * `onGive(template)` opens the dialog for another dose, `onCabinet()` the medicine cabinet.
 */
export function medicationCard({ person, now = new Date(), t, language, onGive, onCabinet }) {
  const status = person.diary?.medication || [];
  const today = toLocalIso(now).slice(0, 10);
  const minutesUntil = (iso) => Math.round((new Date(iso) - now) / 60000);
  const rows = status.map((item) => {
    let badge;
    let zone;
    if (item.limit_reached && !item.allowed_now) {
      badge = t("doseLimitBadge", { time: inSentence(whenText(item.next_allowed, today, t, language)) });
      zone = "outside";
    } else if (!item.allowed_now) {
      badge = t("doseFrom", { time: timeOf(item.next_allowed), duration: formatMinutes(minutesUntil(item.next_allowed)) });
      zone = "edge";
    } else {
      badge = item.next_allowed ? t("doseAllowedNow") : t("doseNoRule");
      zone = item.next_allowed ? "normal" : "plain";
    }
    const name = [item.label, item.dose].filter(Boolean).join(" ");
    return h(
      "div",
      { class: "med-row" },
      h("span", { class: "diary-icon" }, EVENT_ICONS.medication),
      h(
        "span",
        { class: "diary-text" },
        h("b", {}, name),
        h("div", { class: "hint" }, t("doseSummary", { last: inSentence(whenText(item.last, today, t, language)), count: item.count_24h })),
      ),
      h("span", { class: `badge ${zone}` }, badge),
      onGive
        ? h(
            "button",
            {
              type: "button",
              class: "secondary small",
              onClick: () => onGive({ type: "medication", kind: item.kind, label: item.label, dose: item.dose, interval_h: item.interval_h, max_per_day: item.max_per_day }),
            },
            `+ ${t("doseGive")}`,
          )
        : null,
    );
  });
  return h(
    "div",
    { class: "panel-card meds" },
    h(
      "div",
      { class: "toolbar" },
      h("h3", { class: "grow" }, t("medsTitle")),
      onCabinet ? h("button", { type: "button", class: "secondary small", onClick: onCabinet }, `🗄️ ${t("cabinetTitle")}`) : null,
      onGive ? h("button", { type: "button", class: "secondary small", onClick: () => onGive(null) }, `+ ${t("diaryType_medication")}`) : null,
    ),
    rows.length ? h("div", {}, ...rows) : h("p", { class: "hint" }, t("medsNone")),
    h("p", { class: "hint" }, t("medRulesHint")),
  );
}

/**
 * The medicine cabinet: the family's medicines with usual dose and dosing rules, to pick them with one tap.
 * `onSave(raw)` adds or changes one, `onDelete(medicine)` removes one.
 */
export function openCabinetDialog({ host, medicines, t, onSave, onDelete }) {
  const dialog = h("dialog", {});
  const error = h("div", { class: "error" });
  const name = h("input", { type: "text", maxLength: 40 });
  const kind = select(MEDICATION_KINDS.map((k) => [k, t(`medKind_${k}`)]), "medicine");
  const dose = h("input", { type: "text", maxLength: 40 });
  const interval = h("input", { type: "text", inputMode: "decimal", maxLength: 5 });
  const perDay = h("input", { type: "text", inputMode: "numeric", maxLength: 2 });
  let editing = null;
  const saveButton = h("button", { type: "submit", class: "primary" }, t("cabinetAdd"));
  const fill = (medicine) => {
    editing = medicine;
    name.value = medicine?.name || "";
    kind.value = medicine?.kind || "medicine";
    dose.value = medicine?.dose || "";
    interval.value = medicine?.interval_h ?? "";
    perDay.value = medicine?.max_per_day ?? "";
    saveButton.textContent = medicine ? t("save") : t("cabinetAdd");
    name.focus();
  };
  const list = h(
    "div",
    { class: "cabinet-list" },
    ...(medicines.length
      ? medicines.map((medicine) =>
          h(
            "div",
            { class: "med-row" },
            h("span", { class: "diary-icon" }, EVENT_ICONS.medication),
            h(
              "span",
              { class: "diary-text" },
              h("b", {}, medicine.name),
              h(
                "div",
                { class: "hint" },
                [
                  t(`medKind_${medicine.kind}`),
                  medicine.dose,
                  medicine.interval_h ? t("cabinetInterval", { hours: medicine.interval_h }) : null,
                  medicine.max_per_day ? t("cabinetPerDay", { count: medicine.max_per_day }) : null,
                ]
                  .filter(Boolean)
                  .join(" · "),
              ),
            ),
            h(
              "span",
              { class: "row-actions" },
              h("button", { type: "button", class: "icon", title: t("edit"), onClick: () => fill(medicine) }, "✎"),
              h("button", { type: "button", class: "icon danger", title: t("delete"), onClick: () => onDelete(medicine) }, "✕"),
            ),
          ),
        )
      : [h("p", { class: "hint" }, t("cabinetEmpty"))]),
  );
  const field = (label, control) => h("label", { class: "field" }, label, control);
  const form = h(
    "form",
    { method: "dialog" },
    h("header", {}, t("cabinetTitle")),
    h(
      "div",
      { class: "body" },
      h("p", { class: "hint" }, t("cabinetHint")),
      list,
      h(
        "fieldset",
        {},
        h("legend", {}, t("cabinetNew")),
        h(
          "div",
          { class: "form-grid" },
          field(t("medName"), name),
          field(t("medKind"), kind),
          field(t("medDose"), dose),
          field(t("medInterval"), interval),
          field(t("medPerDay"), perDay),
        ),
        h("p", { class: "hint" }, t("medRulesHint")),
      ),
      error,
    ),
    h("footer", {}, h("button", { type: "button", class: "secondary", onClick: () => dialog.close() }, t("close")), saveButton),
  );
  form.addEventListener("submit", (submitted) => {
    submitted.preventDefault();
    if (!name.value.trim()) {
      error.textContent = t("eventNeedsValue");
      return;
    }
    onSave({
      ...(editing ? { id: editing.id } : {}),
      name: name.value.trim(),
      kind: kind.value,
      dose: dose.value.trim(),
      interval_h: interval.value.trim().replace(",", "."),
      max_per_day: perDay.value.trim(),
    });
    dialog.close();
  });
  dialog.append(form);
  dialog.addEventListener("close", () => dialog.remove());
  host.replaceChildren(dialog);
  dialog.showModal();
}

/** Elapsed time since a local "YYYY-MM-DDTHH:MM" as "1:05:09" or "12:34". */
export function elapsedText(fromIso, now = new Date()) {
  const seconds = Math.max(0, Math.floor((now - new Date(fromIso)) / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = String(seconds % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}

/** Updates every running clock (`.elapsed[data-since]`) below `root`; called once per second. */
export function tickElapsed(root, now = new Date()) {
  for (const node of root.querySelectorAll(".elapsed[data-since]")) node.textContent = elapsedText(node.dataset.since, now);
}

/** The running sleep and breastfeeding of the entries, or null. */
export function runningTimers(events) {
  const newest = (list) => list.reduce((a, b) => (!a || b.time > a.time ? b : a), null);
  return {
    sleep: newest((events || []).filter((e) => e.type === "sleep" && !e.end)),
    feeding: newest((events || []).filter((e) => e.type === "feeding" && e.running)),
  };
}

/**
 * Start and stop buttons for sleep and breastfeeding with a running clock. `onSleep()` starts or ends the sleep,
 * `onFeedStart(side)` and `onFeedStop()` the breastfeeding.
 */
export function timersCard({ person, events, now = new Date(), t, language, onSleep, onFeedStart, onFeedStop }) {
  const today = toLocalIso(now).slice(0, 10);
  const running = runningTimers(events);
  const lastSleep = (events || []).filter((e) => e.type === "sleep" && e.end).reduce((a, b) => (!a || b.end > a.end ? b : a), null);
  const clock = (iso) => h("div", { class: "elapsed", "data-since": iso }, elapsedText(iso, now));

  const sleep = running.sleep
    ? [
        h("div", { class: "timer-state on" }, t("timerSleeping", { time: inSentence(whenText(running.sleep.time, today, t, language)) })),
        clock(running.sleep.time),
        h("button", { type: "button", class: "timer-button stop", onClick: onSleep }, `☀️ ${t("timerSleepStop")}`),
      ]
    : [
        h("div", { class: "timer-state" }, lastSleep ? t("timerAwake", { time: inSentence(whenText(lastSleep.end, today, t, language)) }) : t("timerNoSleep")),
        lastSleep ? clock(lastSleep.end) : h("div", { class: "elapsed none" }, "–"),
        h("button", { type: "button", class: "timer-button", onClick: onSleep }, `😴 ${t("timerSleepStart")}`),
      ];

  const suggested = person.diary?.suggested_side || "left";
  const lastSide = (events || []).filter((e) => e.type === "feeding" && (e.side === "left" || e.side === "right")).reduce((a, b) => (!a || b.time > a.time ? b : a), null);
  const feeding = running.feeding
    ? [
        h("div", { class: "timer-state on" }, t("timerFeeding", { side: running.feeding.side ? t(`side_${running.feeding.side}`).toLowerCase() : "", time: timeOf(running.feeding.time) })),
        clock(running.feeding.time),
        h("button", { type: "button", class: "timer-button stop", onClick: onFeedStop }, `⏹ ${t("timerFeedStop")}`),
      ]
    : [
        h("div", { class: "timer-state" }, lastSide ? t("timerFeedLast", { side: t(`side_${lastSide.side}`).toLowerCase(), time: inSentence(whenText(lastSide.time, today, t, language)) }) : t("timerFeedNone")),
        h("div", { class: "hint" }, t("timerFeedSuggest", { side: t(`side_${suggested}`) })),
        h(
          "div",
          { class: "timer-sides" },
          ...["left", "right"].map((side) =>
            h("button", { type: "button", class: `timer-button${side === suggested ? " suggested" : " plain"}`, onClick: () => onFeedStart(side) }, `🤱 ${t(`side_${side}`)}`),
          ),
        ),
      ];

  return h(
    "div",
    { class: "timers" },
    h("div", { class: `timer${running.sleep ? " running" : ""}` }, h("div", { class: "timer-title" }, `${EVENT_ICONS.sleep} ${t("timerSleep")}`), ...sleep),
    h("div", { class: `timer${running.feeding ? " running" : ""}` }, h("div", { class: "timer-title" }, `🤱 ${t("timerFeedingTitle")}`), ...feeding),
  );
}

const TOOTH_ORDER_UPPER = [55, 54, 53, 52, 51, 61, 62, 63, 64, 65];
const TOOTH_ORDER_LOWER = [85, 84, 83, 82, 81, 71, 72, 73, 74, 75];

/**
 * Milk teeth as two arches (upper and lower jaw, seen from the front): erupted teeth are filled and carry their date.
 * `onPick(tooth)` makes the teeth clickable.
 */
export function teethChart({ teeth, selected = null, t, language = "de", onPick = null }) {
  const width = 300;
  const height = 250;
  const cx = width / 2;
  // Seen from above: the front teeth of the upper jaw at the top, those of the lower jaw at the bottom.
  const arch = (order, upper) =>
    order.map((tooth, index) => {
      const angle = Math.PI * (0.06 + (0.88 * index) / (order.length - 1));
      const x = cx - Math.cos(angle) * 110;
      const y = upper ? 112 - Math.sin(angle) * 82 : 138 + Math.sin(angle) * 82;
      const size = [0, 15, 15, 17, 21, 24][tooth % 10];
      const date = teeth[String(tooth)];
      const cls = `tooth${date ? " erupted" : ""}${tooth === selected ? " selected" : ""}${onPick ? " pick" : ""}`;
      const title = `${t(`toothName_${tooth % 10}`)} ${t(`toothJaw_${Math.floor(tooth / 10)}`)}${date ? ` · ${formatDate(date, language)}` : ""}`;
      return s(
        "g",
        { class: cls, ...(onPick ? { onClick: () => onPick(tooth) } : {}) },
        s("title", {}, title),
        s("rect", { x: x - size / 2, y: y - size / 2, width: size, height: size, rx: size / 2.6 }),
      );
    });
  return s(
    "svg",
    { viewBox: `0 0 ${width} ${height}`, class: "teeth-chart", role: "img", "aria-label": t("teethTitle") },
    s("text", { x: cx, y: 70, "text-anchor": "middle", class: "jaw-label" }, t("toothUpper")),
    s("text", { x: cx, y: 188, "text-anchor": "middle", class: "jaw-label" }, t("toothLower")),
    ...arch(TOOTH_ORDER_UPPER, true),
    ...arch(TOOTH_ORDER_LOWER, false),
  );
}
