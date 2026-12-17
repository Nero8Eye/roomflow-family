/* Pure helpers of the panel and the card: metric definitions, formatting, chart scales and body geometry (no DOM). */

export const PERCENTILE_METRICS = ["weight", "height", "head"];

export const METRIC_GROUPS = ["body", "limbs", "vitals", "shoes", "clothes", "fetal"];

const num = (key, group, unit, min, max, step) => ({ key, group, kind: "number", unit, min, max, step });
const text = (key) => ({ key, group: "clothes", kind: "text", unit: "", maxLength: 12 });

// The order matches the backend (METRIC_ORDER in const.py); groups are contiguous.
export const METRICS = [
  num("height", "body", "cm", 20, 260, 0.1),
  num("weight", "body", "kg", 0.3, 400, 0.01),
  num("head", "body", "cm", 20, 80, 0.1),
  num("neck", "body", "cm", 15, 70, 0.1),
  num("shoulder", "body", "cm", 10, 80, 0.1),
  num("chest", "body", "cm", 20, 200, 0.1),
  num("underbust", "body", "cm", 20, 200, 0.1),
  num("waist", "body", "cm", 20, 250, 0.1),
  num("belly", "body", "cm", 20, 250, 0.1),
  num("hip", "body", "cm", 20, 250, 0.1),
  num("upper_arm", "limbs", "cm", 8, 80, 0.1),
  num("wrist", "limbs", "cm", 5, 40, 0.1),
  num("arm_length", "limbs", "cm", 10, 100, 0.1),
  num("thigh", "limbs", "cm", 15, 120, 0.1),
  num("knee", "limbs", "cm", 10, 80, 0.1),
  num("calf", "limbs", "cm", 10, 80, 0.1),
  num("ankle", "limbs", "cm", 8, 50, 0.1),
  num("inseam", "limbs", "cm", 10, 110, 0.1),
  num("temperature", "vitals", "°C", 30, 45, 0.1),
  num("bp_systolic", "vitals", "mmHg", 40, 260, 1),
  num("bp_diastolic", "vitals", "mmHg", 20, 160, 1),
  num("heart_rate", "vitals", "bpm", 20, 260, 1),
  num("resting_pulse", "vitals", "bpm", 20, 220, 1),
  num("shoe", "shoes", "", 15, 60, 0.5),
  num("shoe_heels", "shoes", "", 15, 60, 0.5),
  num("ring_left", "shoes", "", 30, 80, 0.5),
  num("ring_right", "shoes", "", 30, 80, 0.5),
  text("bra"),
  text("top"),
  text("jacket"),
  text("dress"),
  text("pants"),
  num("pants_length", "clothes", "", 10, 130, 1),
  text("underwear"),
  text("socks"),
  text("gloves"),
  text("hat"),
  text("diaper_size"),
  num("fetal_weight", "fetal", "g", 1, 6000, 1),
  num("fetal_length", "fetal", "cm", 1, 65, 0.1),
  num("fetal_head", "fetal", "cm", 3, 40, 0.1),
  num("fetal_belly", "fetal", "cm", 3, 45, 0.1),
  num("fetal_bpd", "fetal", "mm", 5, 110, 0.1),
  num("fetal_femur", "fetal", "mm", 3, 90, 0.1),
  num("fetal_heartrate", "fetal", "bpm", 60, 220, 1),
  num("fetal_fluid", "fetal", "cm", 0.5, 40, 0.1),
];

/** Metrics of a group (or several) in display order. */
export const metricsOfGroups = (...groups) => METRICS.filter((m) => groups.includes(m.group));

export const METRIC_BY_KEY = Object.fromEntries(METRICS.map((m) => [m.key, m]));
/** Measuring sites of the body temperature, in the order of the backend. */
export const TEMPERATURE_SITES = ["rectal", "ear", "mouth", "forehead", "armpit"];

export const NUMERIC_METRICS = METRICS.filter((m) => m.kind === "number").map((m) => m.key);

const DAY_MS = 86400000;

// ----- numbers and dates -----

export const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

export function formatNumber(value, language = "en", maxDigits = 2) {
  if (value === null || value === undefined || Number.isNaN(value)) return "–";
  return new Intl.NumberFormat(language, { maximumFractionDigits: maxDigits }).format(value);
}

export function formatValue(metricKey, value, language = "en") {
  const metric = METRIC_BY_KEY[metricKey];
  if (!metric || value === null || value === undefined) return "–";
  if (metric.kind === "text") return String(value);
  const digits = metricKey === "weight" ? 2 : ["fetal_weight", "bp_systolic", "bp_diastolic", "heart_rate", "resting_pulse", "fetal_heartrate"].includes(metricKey) ? 0 : 1;
  const text = formatNumber(value, language, digits);
  return metric.unit ? `${text} ${metric.unit}` : text;
}

/** Parse "YYYY-MM-DD" into a local date at noon (immune to daylight saving shifts). */
export function parseIso(iso) {
  const [year, month, day] = String(iso).split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

export function toIso(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export const todayIso = (now = new Date()) => toIso(now);

export function formatDate(iso, language = "en") {
  if (!iso) return "–";
  return parseIso(iso).toLocaleDateString(language, { day: "2-digit", month: "2-digit", year: "numeric" });
}

/** Days since 1970-01-01 for an ISO date; used as x value of time charts. */
export function dayNumber(iso) {
  const [year, month, day] = String(iso).split("-").map(Number);
  return Math.round(Date.UTC(year, month - 1, day) / DAY_MS);
}

export function formatDay(day, language = "en", options = { month: "short", year: "2-digit" }) {
  return new Date(day * DAY_MS).toLocaleDateString(language, { ...options, timeZone: "UTC" });
}

/** Parse the text of a number input (comma or dot); null when empty or invalid. */
export function parseNumberInput(text) {
  const cleaned = String(text ?? "").trim().replace(",", ".");
  if (cleaned === "") return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

// ----- percentiles -----

export function percentileLabel(percentile) {
  if (percentile === null || percentile === undefined) return "";
  if (percentile < 1) return "<1";
  if (percentile > 99) return ">99";
  return String(Math.round(percentile));
}

/** "normal" within P15..P85, "edge" up to P3/P97, "outside" beyond (only a hint, not a diagnosis). */
export function percentileZone(percentile) {
  if (percentile === null || percentile === undefined) return "none";
  if (percentile < 3 || percentile > 97) return "outside";
  if (percentile < 15 || percentile > 85) return "edge";
  return "normal";
}

export const bmi = (weightKg, heightCm) => (weightKg && heightCm ? weightKg / (heightCm / 100) ** 2 : null);

// ----- people -----

export function initials(name) {
  const parts = String(name || "?").trim().split(/\s+/).filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : parts[0].slice(0, 2)).toUpperCase();
}

export const isUnborn = (person) => person.status === "unborn";

export function ageYears(person) {
  return person.age ? person.age.total_days / 365.25 : 30;
}

/** "unborn", "baby" (under two years), "child" (under 18) or "adult". */
export function personKind(person) {
  if (isUnborn(person)) return "unborn";
  const years = ageYears(person);
  if (years < 2) return "baby";
  return years < 18 ? "child" : "adult";
}

/** Sizes shown in the sizes table: shoes, rings and clothing. */
export const SIZE_GROUPS = ["shoes", "clothes"];

/** Whether a metric applies to a person: ultrasound values only for the unborn, everything else for all born people. */
export function isRelevant(person, key) {
  const metric = METRIC_BY_KEY[key];
  if (!metric) return false;
  return isUnborn(person) ? metric.group === "fetal" : metric.group !== "fetal";
}

/** The person a user most likely wants to see first: their own profile, else the first born person. */
export function initialPerson(people, userId, stored) {
  if (stored && people.some((p) => p.id === stored)) return stored;
  const own = people.find((p) => p.user_id && p.user_id === userId);
  if (own) return own.id;
  return (people.find((p) => !isUnborn(p)) || people[0])?.id || null;
}

export function latestOf(entries, metricKey) {
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    if (entries[i].values[metricKey] !== undefined) return { ...entries[i], value: entries[i].values[metricKey] };
  }
  return null;
}

export function metricsWithData(entries, kinds = ["number"]) {
  return METRICS.filter((m) => kinds.includes(m.kind) && entries.some((e) => e.values[m.key] !== undefined)).map((m) => m.key);
}

const FRUIT_EMOJI = {
  blueberry: "🫐", cherry: "🍒", strawberry: "🍓", lime: "🍏", lemon: "🍋", peach: "🍑", apple: "🍎", avocado: "🥑",
  pear: "🍐", bell_pepper: "🫑", mango: "🥭", banana: "🍌", carrot: "🥕", grapefruit: "🍊", corn: "🌽", cauliflower: "🥦",
  eggplant: "🍆", butternut_squash: "🎃", cabbage: "🥬", coconut: "🥥", pineapple: "🍍", cantaloupe: "🍈", honeydew: "🍈",
  romaine: "🥬", chard: "🥬", leek: "🌱", mini_watermelon: "🍉", pumpkin: "🎃", watermelon: "🍉", raspberry: "🍓",
  fig: "🍈", papaya: "🥭", turnip: "🥔", scallion: "🌱", squash: "🎃", lentil: "🌱", poppy_seed: "·", sesame_seed: "·",
};

export const fruitEmoji = (key) => FRUIT_EMOJI[key] || "🌱";

// ----- chart scales -----

/** Round tick values covering [min, max]. */
export function niceTicks(min, max, target = 5) {
  if (!(max > min)) {
    const pad = Math.abs(min) * 0.05 || 1;
    min -= pad;
    max += pad;
  }
  const rawStep = (max - min) / Math.max(1, target);
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const residual = rawStep / magnitude;
  const factor = residual <= 1 ? 1 : residual <= 2 ? 2 : residual <= 5 ? 5 : 10;
  // Rounding to the decimals of the step removes floating point noise such as 0.6000000000000001.
  const decimals = Math.min(10, Math.max(0, 1 - Math.floor(Math.log10(factor * magnitude))));
  const fix = (value) => Number(value.toFixed(decimals));
  const step = fix(factor * magnitude);
  const start = fix(Math.floor(min / step) * step);
  const end = fix(Math.ceil(max / step) * step);
  const ticks = [];
  for (let index = 0; start + index * step <= end + step / 2; index += 1) ticks.push(fix(start + index * step));
  return { min: start, max: end, step, ticks };
}

export function linearScale(d0, d1, r0, r1) {
  const span = d1 - d0 || 1;
  return (value) => r0 + ((value - d0) / span) * (r1 - r0);
}

/** Month starts as ticks of a day-number axis; the interval grows with the length of the axis. */
export function monthTicks(firstDay, lastDay, maxTicks = 6) {
  const first = new Date(firstDay * DAY_MS);
  const months = Math.max(1, (lastDay - firstDay) / 30.4375);
  const interval = [1, 2, 3, 6, 12, 24, 60].find((n) => months / n <= maxTicks) || 60;
  let year = first.getUTCFullYear();
  let month = first.getUTCMonth();
  month = Math.floor(month / interval) * interval;
  const ticks = [];
  for (let guard = 0; guard < 200; guard += 1) {
    const day = Math.round(Date.UTC(year, month, 1) / DAY_MS);
    if (day > lastDay) break;
    if (day >= firstDay) ticks.push(day);
    month += interval;
    year += Math.floor(month / 12);
    month %= 12;
  }
  return ticks;
}

// ----- chart data -----

/** Points of the growth chart: age in months on x, the measured value on y. */
export function growthPoints(entries, metricKey) {
  return entries
    .filter((e) => e.values[metricKey] !== undefined && e.age_months !== undefined)
    .map((e) => ({
      x: e.age_months,
      y: e.values[metricKey],
      percentile: e.percentiles?.[metricKey]?.percentile ?? null,
      date: e.date,
      id: e.id,
    }));
}

export function datePoints(entries, metricKey) {
  return entries
    .filter((e) => e.values[metricKey] !== undefined)
    .map((e) => ({ x: dayNumber(e.date), y: e.values[metricKey], date: e.date, id: e.id }));
}

// ----- body proportions -----

/** Share (0..1) of the way from a newborn's to an adult's proportions; children change fastest early on. */
export function growthShare(years) {
  return 1 - (1 - clamp(years / 18, 0, 1)) ** 3.5;
}

export const blend = (a, b, share) => a + (b - a) * share;

/** Move label positions apart so that neighbours keep `gap` pixels, staying inside [top, bottom]. */
export function spreadLabels(positions, gap, top, bottom) {
  const order = positions.map((y, index) => ({ y, index })).sort((a, b) => a.y - b.y);
  for (let i = 0; i < order.length; i += 1) {
    order[i].y = Math.max(order[i].y, i === 0 ? top : order[i - 1].y + gap);
  }
  for (let i = order.length - 1; i >= 0; i -= 1) {
    const limit = i === order.length - 1 ? bottom : order[i + 1].y - gap;
    order[i].y = Math.min(order[i].y, limit);
  }
  const result = new Array(positions.length);
  for (const item of order) result[item.index] = item.y;
  return result;
}

// ----- diary -----

export const EVENT_TYPES = [
  "feeding", "diaper", "sleep", "bilirubin", "medication", "activity", "pumping", "symptom", "doctor", "tooth", "other",
];
export const FEEDING_KINDS = ["breast", "bottle", "solid"];
export const SIDES = ["left", "right", "both"];
export const MEDICATION_KINDS = ["medicine", "vitamin", "vaccination"];
export const ACTIVITY_KINDS = ["bath", "walk", "tummy", "play", "massage"];
export const SYMPTOM_KINDS = ["cough", "cold", "vomiting", "diarrhea", "rash", "teething", "pain", "other"];
export const SEVERITIES = ["mild", "moderate", "severe"];
export const DOCTOR_KINDS = ["checkup", "illness", "vaccination", "emergency", "other"];
export const REACTIONS = ["none", "rash", "vomiting", "diarrhea", "other"];
/** Milk teeth in FDI numbering, by quadrant: upper right, upper left, lower left, lower right. */
export const MILK_TEETH = [5, 6, 7, 8].flatMap((quadrant) => [1, 2, 3, 4, 5].map((n) => quadrant * 10 + n));
export const STOOL_COLORS = ["yellow", "green", "brown", "black", "red", "pale"];
export const BILIRUBIN_UNITS = ["umol", "mgdl"];
/** The diary is offered for children younger than this many years. */
export const DIARY_MAX_YEARS = 4;

/** Whether a person is shown in the diary: born and still a baby or toddler. */
export const inDiary = (person) => !isUnborn(person) && ageYears(person) < DIARY_MAX_YEARS;

/** "YYYY-MM-DDTHH:MM" of a date in local time (the value of a datetime-local input). */
export function toLocalIso(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${toIso(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Length of a finished sleep in minutes (0 while it has no end). */
export function sleepMinutes(event) {
  if (event.type !== "sleep" || !event.end) return 0;
  return Math.round((new Date(event.end) - new Date(event.time)) / 60000);
}

/** "1 h 30 min" style length. */
export function formatMinutes(minutes) {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

/** Events (any order) grouped by day, newest day first and newest event first within a day. */
export function groupByDay(events) {
  const days = new Map();
  for (const event of [...events].sort((a, b) => (a.time < b.time ? 1 : a.time > b.time ? -1 : 0))) {
    const day = event.time.slice(0, 10);
    if (!days.has(day)) days.set(day, []);
    days.get(day).push(event);
  }
  return [...days.entries()].map(([day, items]) => ({ day, events: items }));
}

export const timeOf = (iso) => String(iso).slice(11, 16);

/** CSS zone of a temperature class for the badges. */
export const temperatureZone = (status) => ({ low: "edge", normal: "normal", elevated: "edge", fever: "outside", high_fever: "outside" })[status] || "none";

// ----- measuring: what is measured, suggestions and the history -----

/** Order of the categories in the measuring dialog: health first, ultrasound only for the unborn. */
export const MEASURE_GROUP_ORDER = ["vitals", "body", "limbs", "shoes", "clothes", "fetal"];

/** Measuring items: one per metric, except that systolic and diastolic blood pressure are measured together. */
export const MEASURE_ITEMS = (() => {
  const items = [];
  for (const metric of METRICS) {
    if (metric.key === "bp_diastolic") continue;
    if (metric.key === "bp_systolic") items.push({ key: "blood_pressure", group: "vitals", metrics: ["bp_systolic", "bp_diastolic"] });
    else items.push({ key: metric.key, group: metric.group, metrics: [metric.key] });
  }
  return items;
})();

export const ITEM_BY_KEY = Object.fromEntries(MEASURE_ITEMS.map((item) => [item.key, item]));

/** The measuring item a metric belongs to. */
export const itemOfMetric = (metricKey) => MEASURE_ITEMS.find((item) => item.metrics.includes(metricKey)) || null;

const GROUP_ICONS = { vitals: "🩺", body: "⚖️", limbs: "📏", shoes: "👟", clothes: "👕", fetal: "👶" };
const ITEM_ICONS = { temperature: "🌡️", blood_pressure: "🩺", heart_rate: "❤️", resting_pulse: "💓", weight: "⚖️", height: "📏", head: "📐", diaper_size: "🧷" };

/** Icon of a measuring item, falling back to the icon of its category. */
export const itemIcon = (itemKey) => ITEM_ICONS[itemKey] || GROUP_ICONS[ITEM_BY_KEY[itemKey]?.group] || "📏";

/** Categories offered for a person in display order (only those with at least one relevant metric). */
export function measureGroupsFor(person) {
  return MEASURE_GROUP_ORDER.filter((group) => METRICS.some((m) => m.group === group && isRelevant(person, m.key)));
}

/** Measuring items of a category that apply to a person. */
export function measureItemsFor(person, group) {
  return MEASURE_ITEMS.filter((item) => item.group === group && item.metrics.some((key) => isRelevant(person, key)));
}

const DEFAULT_SUGGESTIONS = {
  unborn: ["fetal_weight", "fetal_length", "fetal_heartrate", "fetal_head"],
  young: ["weight", "height", "temperature", "head"],
  other: ["weight", "temperature", "blood_pressure", "resting_pulse"],
};
const SUGGESTION_DAYS = 90;

/**
 * Up to `count` measuring items to offer as shortcuts: what the person measured most often in the last 90 days (recent
 * measurements count more), filled up with typical items for the person's age.
 */
export function suggestedItems(person, entries, count = 4, now = new Date()) {
  const scores = new Map();
  const today = dayNumber(toIso(now));
  for (const entry of entries || []) {
    const age = today - dayNumber(entry.date);
    if (age < 0 || age > SUGGESTION_DAYS) continue;
    const weight = 1 + (SUGGESTION_DAYS - age) / SUGGESTION_DAYS;
    for (const key of Object.keys(entry.values)) {
      const item = itemOfMetric(key);
      if (item && isRelevant(person, key)) scores.set(item.key, (scores.get(item.key) || 0) + weight);
    }
  }
  const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1]).map(([key]) => key);
  const kind = isUnborn(person) ? "unborn" : ageYears(person) < 2 ? "young" : "other";
  for (const key of DEFAULT_SUGGESTIONS[kind]) if (!ranked.includes(key)) ranked.push(key);
  return ranked.slice(0, count);
}

/** Current local time as HH:MM. */
export const nowClock = (now = new Date()) => `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

export const HISTORY_PERIODS = [1, 7, 30, 365, 0];

/**
 * The history of a person: measurements and diary entries, newest first, as rows
 * { kind: "entry" | "event", date, time, item, metrics?, entry?, event? }.
 * `items` and `types` (sets) restrict the rows; when both are empty everything is shown. A measurement row lists only
 * the metrics that match the filter. `days` (0 = all) limits the period counted back from `now`.
 */
export function buildHistory({ entries = [], events = [], items = new Set(), types = new Set(), days = 0, now = new Date() }) {
  const filtered = items.size > 0 || types.size > 0;
  // The last 24 hours count to the minute, longer periods by whole days.
  const start = days ? toLocalIso(new Date(now.getTime() - days * 86400000)) : "";
  const since = days === 1 ? start : start.slice(0, 10);
  const rows = [];
  for (const entry of entries) {
    const stamp = `${entry.date}T${entry.time || "00:00"}`;
    if (since && stamp < since) continue;
    const metrics = Object.keys(entry.values)
      .filter((key) => !filtered || items.has(itemOfMetric(key)?.key))
      .sort((a, b) => METRICS.findIndex((m) => m.key === a) - METRICS.findIndex((m) => m.key === b));
    if (!metrics.length) continue;
    rows.push({ kind: "entry", date: entry.date, time: entry.time || "", stamp, metrics, entry, item: itemOfMetric(metrics[0])?.key });
  }
  for (const event of events) {
    if (since && event.time < since) continue;
    if (filtered && !types.has(event.type)) continue;
    rows.push({ kind: "event", date: event.time.slice(0, 10), time: timeOf(event.time), stamp: event.time, event });
  }
  // Newest first; a measurement without a time comes after the timed rows of its day.
  const key = (row) => `${row.date}T${row.time || "00:00"}${row.time ? "1" : "0"}`;
  return rows.sort((a, b) => (key(a) < key(b) ? 1 : key(a) > key(b) ? -1 : 0));
}

/** Measuring items and diary types that occur in the data, to offer them as filters. */
export function historyFilters(entries = [], events = []) {
  const items = new Set();
  for (const entry of entries) for (const key of Object.keys(entry.values)) {
    const item = itemOfMetric(key);
    if (item) items.add(item.key);
  }
  const types = new Set(events.map((event) => event.type));
  return {
    items: MEASURE_ITEMS.map((item) => item.key).filter((key) => items.has(key)),
    types: EVENT_TYPES.filter((type) => types.has(type)),
  };
}
