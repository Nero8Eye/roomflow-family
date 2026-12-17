/*
 * App view of the dashboard card for one child, built like a baby diary app on the phone: start screen with one-tap
 * buttons and running timers, entries with search and export, statistics, a 24-hour overview per day and the profile
 * with photo, teeth and reminders. The card supplies the data and the actions that talk to Home Assistant.
 */

// Sibling modules are loaded with the same version query as this one so that a new release never mixes cached old files.
const query = new URL(import.meta.url).search;

const { h } = await import(`./dom.js${query}`);
const {
  EVENT_TYPES, MILK_TEETH, formatMinutes, formatNumber, formatValue, inDiary, initials, timeOf, toLocalIso,
} = await import(`./model.js${query}`);
const {
  EVENT_ICONS, elapsedText, lastByType, openEventDialog, runningTimers, sleepCard, teethChart,
} = await import(`./diary.js${query}`);
const { downloadFile, historyCard } = await import(`./history.js${query}`);
const { categoryChips, dayGrid, statsView, STAT_TABS } = await import(`./insights.js${query}`);
const { modal, openMeasureDialog } = await import(`./measure.js${query}`);
const { growthReview, personSummary } = await import(`./sections.js${query}`);

export const APP_TABS = [
  ["home", "🏠"],
  ["entries", "☰"],
  ["stats", "📈"],
  ["overview", "🕒"],
  ["profile", "👤"],
];

/** Fresh view state of the app for one card. */
export function appState() {
  return {
    tab: "home",
    personId: null,
    history: { items: new Set(), types: new Set(), days: 30, query: "" },
    stats: { tab: "feeding", days: 7, table: false, bundle: false },
    overview: { days: 14, filter: new Set() },
  };
}

/** Round avatar with the photo of the person, or the initials in the colour of the person. */
export function avatar(person, size = 48) {
  const style = `--person-color:${person.color};width:${size}px;height:${size}px;font-size:${Math.round(size / 2.6)}px`;
  return person.photo
    ? h("img", { class: "app-avatar", src: person.photo, alt: person.name, style })
    : h("span", { class: "app-avatar initials", style }, initials(person.name));
}

/** "5 min", "3 h" or "4 d" since a local time, for the one-tap buttons. */
export function sinceText(iso, now, t) {
  if (!iso) return t("never");
  const minutes = Math.max(0, Math.round((now - new Date(iso)) / 60000));
  if (minutes < 60) return t("agoMinutes", { n: minutes });
  if (minutes < 48 * 60) return t("agoHours", { n: Math.floor(minutes / 60) });
  return t("agoDays", { n: Math.floor(minutes / 1440) });
}

/** Scales a picked image down to at most `max` pixels and returns it as a JPEG data URL. */
export async function readPhoto(file, max = 320) {
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
    const scale = Math.min(1, max / Math.max(image.width, image.height));
    // Square crop from the centre, as the avatar is round.
    const side = Math.min(image.width, image.height);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = Math.round(side * scale);
    canvas.getContext("2d").drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * The one-tap actions of the start screen in their order: { key, icon, cls, label, timer?, last(events) }.
 * Timers start and stop with one tap; the other actions open the matching dialog.
 */
export function startActions(t) {
  const last = (predicate) => (events) => events.filter(predicate).reduce((a, b) => (!a || b.time > a ? b.time : a), null);
  const lastEntry = (metric) => (_events, entries) =>
    (entries || []).filter((e) => e.values[metric] !== undefined).reduce((a, b) => {
      const stamp = `${b.date}T${b.time || "12:00"}`;
      return !a || stamp > a ? stamp : a;
    }, null);
  const activity = (kind, icon) => ({
    key: `activity_${kind}`, icon, cls: "cat-activity", label: t(`activityKind_${kind}`),
    event: { type: "activity", kind }, last: last((e) => e.type === "activity" && e.kind === kind),
  });
  return [
    { key: "left", icon: "🤱", cls: "cat-left", label: t("side_left"), timer: "feeding", side: "left", last: last((e) => e.type === "feeding" && e.side === "left") },
    { key: "right", icon: "🤱", cls: "cat-right", label: t("side_right"), timer: "feeding", side: "right", last: last((e) => e.type === "feeding" && e.side === "right") },
    { key: "bottle", icon: "🍼", cls: "cat-bottle", label: t("feedKind_bottle"), event: { type: "feeding", kind: "bottle" }, last: last((e) => e.type === "feeding" && e.kind === "bottle") },
    { key: "sleep", icon: "😴", cls: "cat-sleep", label: t("timerSleep"), timer: "sleep", last: last((e) => e.type === "sleep") },
    { key: "urine", icon: "💧", cls: "cat-urine", label: t("diaperUrine"), event: { type: "diaper", urine: true, stool: false }, last: last((e) => e.type === "diaper" && e.urine) },
    { key: "stool", icon: "💩", cls: "cat-stool", label: t("diaperStool"), event: { type: "diaper", urine: false, stool: true }, last: last((e) => e.type === "diaper" && e.stool) },
    { key: "diaper", icon: "🧷", cls: "cat-diaper", label: t("diaryType_diaper"), event: { type: "diaper", urine: false, stool: false }, last: last((e) => e.type === "diaper") },
    { key: "pumping", icon: "🥛", cls: "cat-pumping", label: t("diaryType_pumping"), timer: "pumping", last: last((e) => e.type === "pumping") },
    { key: "solid", icon: "🥣", cls: "cat-solid", label: t("feedKind_solid"), event: { type: "feeding", kind: "solid" }, last: last((e) => e.type === "feeding" && e.kind === "solid") },
    { key: "reminders", icon: "⏰", cls: "cat-other", label: t("remindersTitle"), reminders: true, last: () => null },
    { key: "weight", icon: "⚖️", cls: "cat-measure", label: t("metric_weight"), measure: "weight", last: lastEntry("weight") },
    { key: "height", icon: "📏", cls: "cat-measure", label: t("metric_height"), measure: "height", last: lastEntry("height") },
    { key: "head", icon: "📐", cls: "cat-measure", label: t("metric_head"), measure: "head", last: lastEntry("head") },
    activity("walk", "🚶"),
    activity("bath", "🛁"),
    activity("massage", "💆"),
    activity("tummy", "🐢"),
    activity("play", "🧸"),
    { key: "temperature", icon: "🌡️", cls: "cat-health", label: t("metric_temperature"), measure: "temperature", last: lastEntry("temperature") },
    { key: "medicine", icon: "💊", cls: "cat-health", label: t("medKind_medicine"), event: { type: "medication", kind: "medicine" }, last: last((e) => e.type === "medication" && e.kind !== "vaccination") },
    { key: "vaccination", icon: "💉", cls: "cat-health", label: t("medKind_vaccination"), event: { type: "medication", kind: "vaccination" }, last: last((e) => e.type === "medication" && e.kind === "vaccination") },
    { key: "symptom", icon: "🤧", cls: "cat-health", label: t("diaryType_symptom"), event: { type: "symptom" }, last: last((e) => e.type === "symptom") },
    { key: "doctor", icon: "🩺", cls: "cat-health", label: t("diaryType_doctor"), event: { type: "doctor" }, last: last((e) => e.type === "doctor") },
    { key: "tooth", icon: "🦷", cls: "cat-other", label: t("teethTitle"), event: { type: "tooth" }, last: last((e) => e.type === "tooth") },
  ];
}

/**
 * The app. `ctx` holds { data, person, people, state, t, language, host (dialog host), now, actions } where actions are
 * { render, selectPerson, saveEvent, deleteEvent, saveEntry, deleteEntry, saveReminder, deleteReminder, savePhoto,
 * loadAllEvents }.
 */
export function appView(ctx) {
  const { person, state, t } = ctx;
  if (!person) return h("div", { class: "empty" }, t("diaryNoPerson"));
  const views = { home: homeTab, entries: entriesTab, stats: statsTab, overview: overviewTab, profile: profileTab };
  return h(
    "div",
    { class: "app" },
    appHeader(ctx),
    h("div", { class: "app-body" }, views[state.tab](ctx)),
    state.tab === "home" || state.tab === "entries"
      ? h("button", { type: "button", class: "app-fab", onClick: () => openActionPicker(ctx) }, `+ ${t("appEntry")}`)
      : null,
    h(
      "nav",
      { class: "app-nav" },
      ...APP_TABS.map(([tab, icon]) =>
        h(
          "button",
          {
            type: "button",
            class: tab === state.tab ? "on" : "",
            onClick: () => {
              state.tab = tab;
              ctx.actions.render();
            },
          },
          h("span", { class: "nav-icon" }, icon),
          h("span", { class: "nav-label" }, t(`appTab_${tab}`)),
        ),
      ),
    ),
  );
}

function eventsOf(ctx) {
  return ctx.data.diary?.[ctx.person.id] || [];
}

function entriesOf(ctx) {
  return ctx.data.entries?.[ctx.person.id] || [];
}

function remindersOf(ctx) {
  return (ctx.data.reminders || []).filter((reminder) => reminder.person_id === ctx.person.id);
}

function appHeader(ctx) {
  const { person, people, t, actions } = ctx;
  const due = remindersOf(ctx).filter((reminder) => reminder.status?.overdue).length;
  const children = people.filter(inDiary);
  return h(
    "div",
    { class: "app-header" },
    avatar(person, 52),
    h(
      "div",
      { class: "app-title" },
      children.length > 1
        ? (() => {
            const pick = h(
              "select",
              { class: "app-person", "aria-label": t("appPerson") },
              ...children.map((child) => h("option", { value: child.id, selected: child.id === person.id }, child.name)),
            );
            pick.addEventListener("change", () => actions.selectPerson(pick.value));
            return pick;
          })()
        : h("div", { class: "app-name" }, person.name),
      h("div", { class: "app-age" }, person.age_text || ""),
    ),
    h(
      "button",
      { type: "button", class: "app-bell", title: t("remindersTitle"), onClick: () => openReminders(ctx) },
      "🔔",
      due ? h("span", { class: "app-badge" }, String(due)) : null,
    ),
  );
}

// ----- actions -----

/** Runs one start action: a timer starts or stops, everything else opens its dialog. */
function runAction(ctx, action) {
  const { person, t, language, host, actions } = ctx;
  const events = eventsOf(ctx);
  const running = runningTimers(events);
  const moment = toLocalIso();
  if (action.timer === "sleep") {
    actions.saveEvent(person, running.sleep ? { ...running.sleep, end: moment } : { type: "sleep", time: moment });
  } else if (action.timer === "feeding") {
    const current = running.feeding;
    if (current) actions.saveEvent(person, { ...current, running: false, end: moment });
    // Tapping the other breast while feeding switches sides: the running feeding ends and the other one starts.
    if (!current || current.side !== action.side) {
      actions.saveEvent(person, { type: "feeding", kind: "breast", side: action.side, time: moment, running: true });
    }
  } else if (action.timer === "pumping") {
    actions.saveEvent(person, running.pumping ? { ...running.pumping, running: false, end: moment } : { type: "pumping", side: "both", time: moment, running: true });
  } else if (action.measure) {
    openMeasureDialog({ host, person, entries: entriesOf(ctx), item: action.measure, t, language, onSave: (entry) => actions.saveEntry(person, entry) });
  } else if (action.reminders) {
    openReminders(ctx);
  } else {
    openEvent(ctx, null, action.event.type, action.event);
  }
}

function openEvent(ctx, event, type, prefill = null) {
  const { person, t, language, host, actions, data } = ctx;
  const events = eventsOf(ctx);
  openEventDialog({
    host,
    person,
    event,
    type,
    t,
    language,
    context: {
      last: lastByType(events),
      prefill: prefill ? { ...prefill, type } : null,
      medicines: data.medicines || [],
      status: person.diary?.medication || [],
      teeth: person.diary?.teeth || {},
    },
    onSave: (raw) => actions.saveEvent(person, raw),
  });
}

/** Dialog with all one-tap actions, behind the "+ Entry" button. */
function openActionPicker(ctx) {
  const { t, host } = ctx;
  const dialog = h("dialog", { class: "picker" });
  const grid = h(
    "div",
    { class: "picker-grid" },
    ...startActions(t).map((action) =>
      h(
        "button",
        {
          type: "button",
          class: "picker-item",
          onClick: () => {
            dialog.close();
            runAction(ctx, action);
          },
        },
        h("span", { class: `round ${action.cls}` }, action.icon),
        h("span", {}, action.label),
      ),
    ),
  );
  dialog.append(
    h(
      "form",
      { method: "dialog" },
      h("header", {}, t("appEntry")),
      h("div", { class: "body" }, grid),
      h("footer", {}, h("button", { type: "submit", class: "secondary" }, t("close"))),
    ),
  );
  dialog.addEventListener("close", () => dialog.remove());
  host.replaceChildren(dialog);
  dialog.showModal();
}

// ----- start screen -----

function homeTab(ctx) {
  const { person, t, language, now } = ctx;
  const events = eventsOf(ctx);
  const entries = entriesOf(ctx);
  const running = runningTimers(events);
  const actionsList = startActions(t);

  const runningRows = [
    running.feeding ? { action: actionsList.find((a) => a.key === running.feeding.side) || actionsList[0], event: running.feeding, label: `${t("timerFeedingTitle")} ${running.feeding.side ? t(`side_${running.feeding.side}`).toLowerCase() : ""}` } : null,
    running.sleep ? { action: actionsList.find((a) => a.key === "sleep"), event: running.sleep, label: t("timerSleep") } : null,
    running.pumping ? { action: actionsList.find((a) => a.key === "pumping"), event: running.pumping, label: t("diaryType_pumping") } : null,
  ].filter(Boolean);

  const round = (action) => {
    const active =
      (action.timer === "feeding" && running.feeding?.side === action.side ? running.feeding : null) ||
      (action.timer === "sleep" ? running.sleep : null) ||
      (action.timer === "pumping" ? running.pumping : null);
    const suggested = action.timer === "feeding" && !running.feeding && person.diary?.suggested_side === action.side;
    return h(
      "button",
      { type: "button", class: `start-item${active ? " running" : ""}${suggested ? " suggested" : ""}`, onClick: () => runAction(ctx, action) },
      h("span", { class: `round ${action.cls}` }, active ? h("span", { class: "elapsed", "data-since": active.time }, elapsedText(active.time, now)) : action.icon),
      h("span", { class: "start-label" }, action.label),
      h("span", { class: "start-since" }, active ? t("appStop") : sinceText(action.last(events, entries), now, t)),
    );
  };

  return h(
    "div",
    {},
    runningRows.length
      ? h(
          "div",
          { class: "app-card running-card" },
          ...runningRows.map((row) =>
            h(
              "div",
              { class: "running-row" },
              h("span", { class: `round small ${row.action.cls}` }, row.action.icon),
              h("div", { class: "grow" }, h("div", { class: "running-label" }, row.label), h("div", { class: "hint" }, t("appSince", { time: timeOf(row.event.time) }))),
              h("span", { class: "elapsed big", "data-since": row.event.time }, elapsedText(row.event.time, now)),
              h("button", { type: "button", class: "timer-button stop small", onClick: () => runAction(ctx, row.action) }, `⏹ ${t("appStop")}`),
            ),
          ),
        )
      : null,
    h(
      "div",
      { class: "app-card" },
      h("h3", {}, t("appForecast")),
      sleepCard({ person, t, language, compact: true, showToggle: false }) || h("p", { class: "hint" }, t("sleepUnknown")),
      dayGrid({ events, days: 1, now, t, language, compact: true }),
    ),
    h("div", { class: "app-card" }, h("h3", {}, t("appStartArea")), h("div", { class: "start-row" }, ...actionsList.map(round))),
    todayCard(ctx),
    lastEventsCard(ctx, actionsList),
  );
}

function todayCard(ctx) {
  const { person, t, language, now } = ctx;
  const sum = person.diary?.today || {};
  const sleep = person.diary?.sleep;
  const awake = sleep?.state === "awake" && sleep.since ? formatMinutes(Math.max(0, Math.round((now - new Date(sleep.since)) / 60000))) : null;
  const item = (icon, label, value) => h("div", { class: "today-item" }, h("span", { class: "today-icon" }, icon), h("span", { class: "today-label" }, label), h("b", {}, value));
  return h(
    "div",
    { class: "app-card" },
    h("h3", {}, `📅 ${t("diaryToday")}`),
    h(
      "div",
      { class: "today-grid" },
      awake ? item("🙂", t("appAwake"), awake) : sleep?.state === "sleeping" ? item("😴", t("appAsleep"), formatMinutes(Math.round((now - new Date(sleep.since)) / 60000))) : null,
      item("😴", t("sumSleep"), formatMinutes(sum.sleep_minutes || 0)),
      item("🍼", t("sumFeedings"), String(sum.feedings || 0)),
      sum.milk_ml ? item("🥛", t("sumMilk"), `${formatNumber(sum.milk_ml, language, 0)} ml`) : null,
      item("💧", t("sumWet"), String(sum.wet_diapers || 0)),
      item("💩", t("sumStools"), String(sum.stools || 0)),
    ),
  );
}

/** Tiles with the latest entry per kind: "+" records a new one, the arrow opens the entries filtered by that kind. */
function lastEventsCard(ctx, actionsList) {
  const { t, language, now, state, actions } = ctx;
  const events = eventsOf(ctx);
  const entries = entriesOf(ctx);
  const newest = (predicate) => events.filter(predicate).reduce((a, b) => (!a || b.time > a.time ? b : a), null);
  const byKey = Object.fromEntries(actionsList.map((action) => [action.key, action]));
  const breast = newest((e) => e.type === "feeding" && e.kind === "breast");
  const sleep = newest((e) => e.type === "sleep" && e.end);
  const temperature = (entries || []).filter((e) => e.values.temperature !== undefined).at(-1);
  const tiles = [
    { action: breast?.side === "right" ? byKey.right : byKey.left, title: breast ? `${t("timerFeedingTitle")} ${breast.side ? t(`side_${breast.side}`).toLowerCase() : ""}` : t("timerFeedingTitle"), when: breast?.time, filter: ["feeding"] },
    { action: byKey.sleep, title: sleep ? formatMinutes(Math.round((new Date(sleep.end) - new Date(sleep.time)) / 60000)) : t("timerSleep"), when: sleep?.end, filter: ["sleep"] },
    { action: byKey.bottle, title: t("feedKind_bottle"), when: newest((e) => e.type === "feeding" && e.kind === "bottle")?.time, filter: ["feeding"] },
    { action: byKey.urine, title: t("diaperUrine"), when: newest((e) => e.type === "diaper" && e.urine)?.time, filter: ["diaper"] },
    { action: byKey.stool, title: t("diaperStool"), when: newest((e) => e.type === "diaper" && e.stool)?.time, filter: ["diaper"] },
    { action: byKey.pumping, title: t("diaryType_pumping"), when: newest((e) => e.type === "pumping")?.time, filter: ["pumping"] },
    {
      action: byKey.temperature,
      title: temperature ? formatValue("temperature", temperature.values.temperature, language) : t("metric_temperature"),
      when: temperature ? `${temperature.date}T${temperature.time || "12:00"}` : null,
      items: ["temperature"],
    },
    { action: byKey.medicine, title: t("diaryType_medication"), when: newest((e) => e.type === "medication")?.time, filter: ["medication"] },
  ];
  return h(
    "div",
    { class: "app-card" },
    h("h3", {}, t("appLastEvents")),
    h(
      "div",
      { class: "last-grid" },
      ...tiles.map((tile) =>
        h(
          "div",
          { class: "last-tile" },
          h(
            "button",
            {
              type: "button",
              class: "last-open",
              onClick: () => {
                state.history.types = new Set(tile.filter || []);
                state.history.items = new Set(tile.items || []);
                state.tab = "entries";
                actions.render();
              },
            },
            h("span", { class: "last-icon" }, tile.action.icon),
            h("b", {}, tile.title),
            h("span", { class: "chev" }, "›"),
          ),
          h(
            "div",
            { class: "last-foot" },
            h("span", {}, tile.when ? sinceText(tile.when, now, t) : t("appNone")),
            h("button", { type: "button", class: "last-add", title: tile.action.label, onClick: () => runAction(ctx, tile.action) }, "+"),
          ),
        ),
      ),
    ),
  );
}

// ----- entries, statistics, overview -----

function entriesTab(ctx) {
  const { person, state, t, language, actions } = ctx;
  const events = state.allEvents?.[person.id] || eventsOf(ctx);
  if (!state.allEvents?.[person.id]) actions.loadAllEvents(person);
  return historyCard({
    person,
    entries: entriesOf(ctx),
    events,
    state: state.history,
    t,
    language,
    compact: true,
    search: true,
    onChange: actions.render,
    onEditEntry: (entry) =>
      openMeasureDialog({ host: ctx.host, person, entries: entriesOf(ctx), entry, t, language, onSave: (raw) => actions.saveEntry(person, raw) }),
    onDeleteEntry: (entry) => actions.deleteEntry(person, entry),
    onEditEvent: (event) => openEvent(ctx, event, event.type),
    onDeleteEvent: (event) => actions.deleteEvent(person, event),
    onExport: (csv) => downloadFile(`${person.name}-${toLocalIso().slice(0, 10)}.csv`, csv),
  });
}

function segmented(options, current, onPick) {
  return h(
    "div",
    { class: "segmented" },
    ...options.map(([value, label]) => h("button", { type: "button", class: value === current ? "on" : "", onClick: () => onPick(value) }, label)),
  );
}

function statsTab(ctx) {
  const { state, t, language, now, actions } = ctx;
  const stats = state.stats;
  const set = (key) => (value) => {
    stats[key] = value;
    actions.render();
  };
  const bundle = h("input", { type: "checkbox", checked: stats.bundle });
  bundle.addEventListener("change", () => set("bundle")(bundle.checked));
  return h(
    "div",
    { class: "app-card" },
    segmented([[false, `📈 ${t("appCharts")}`], [true, `▦ ${t("appTable")}`]], stats.table, set("table")),
    segmented(STAT_TABS.map((tab) => [tab, t(`statTab_${tab}`)]), stats.tab, set("tab")),
    segmented([7, 14, 30].map((days) => [days, t("appDays", { n: days })]), stats.days, set("days")),
    stats.tab === "feeding" ? h("label", { class: "check" }, bundle, t("statBundle")) : null,
    statsView({ events: eventsOf(ctx), state: stats, t, language, now }),
  );
}

function overviewTab(ctx) {
  const { state, t, language, now, actions } = ctx;
  const events = eventsOf(ctx);
  const overview = state.overview;
  return h(
    "div",
    { class: "app-card" },
    segmented([7, 14, 30].map((days) => [days, t("appDays", { n: days })]), overview.days, (value) => {
      overview.days = value;
      actions.render();
    }),
    categoryChips({ events, filter: overview.filter, t, onChange: actions.render }),
    dayGrid({ events, days: overview.days, now, filter: overview.filter, t, language }),
  );
}

// ----- profile -----

function profileTab(ctx) {
  const { person, t, language, actions } = ctx;
  const teeth = person.diary?.teeth || {};
  const file = h("input", { type: "file", accept: "image/*", style: "display:none" });
  file.addEventListener("change", async () => {
    if (!file.files?.[0]) return;
    try {
      actions.savePhoto(person, await readPhoto(file.files[0]));
    } catch (_err) {
      actions.toast?.(t("photoFailed"));
    }
  });
  return h(
    "div",
    {},
    h(
      "div",
      { class: "app-card profile-head" },
      avatar(person, 96),
      h(
        "div",
        {},
        h("div", { class: "app-name" }, person.name),
        h("div", { class: "app-age" }, [person.age_text, person.birth_date ? new Date(`${person.birth_date}T12:00:00`).toLocaleDateString(language) : null].filter(Boolean).join(" · ")),
        h(
          "div",
          { class: "row-actions" },
          file,
          h("button", { type: "button", class: "secondary small", onClick: () => file.click() }, `📷 ${t(person.photo ? "photoChange" : "photoAdd")}`),
          person.photo ? h("button", { type: "button", class: "link", onClick: () => actions.savePhoto(person, null) }, t("photoRemove")) : null,
        ),
      ),
    ),
    h("div", { class: "app-card" }, h("h3", {}, t("valuesTitle")), personSummary({ person, t, language }), growthReview({ person, t, language })),
    h(
      "div",
      { class: "app-card" },
      h("div", { class: "toolbar" }, h("h3", { class: "grow" }, `🦷 ${t("teethTitle")}`), h("button", { type: "button", class: "secondary small", onClick: () => openEvent(ctx, null, "tooth") }, `+ ${t("toothAdd")}`)),
      h("p", { class: "hint" }, t("teethCount", { count: Object.keys(teeth).length, total: MILK_TEETH.length })),
      teethChart({ teeth, t, language }),
    ),
    h(
      "div",
      { class: "app-card" },
      h("div", { class: "toolbar" }, h("h3", { class: "grow" }, `⏰ ${t("remindersTitle")}`), h("button", { type: "button", class: "secondary small", onClick: () => openReminders(ctx) }, t("remindersManage"))),
      reminderList(ctx, false),
    ),
    h("p", { class: "hint" }, t("appPanelHint")),
  );
}

// ----- reminders -----

function reminderRule(reminder, t) {
  return reminder.mode === "interval" ? t("reminderEvery", { hours: reminder.hours }) : t("reminderDaily", { time: reminder.time });
}

function reminderList(ctx, editable, onEdit) {
  const { t, now, actions } = ctx;
  const items = remindersOf(ctx);
  if (!items.length) return h("p", { class: "hint" }, t("remindersEmpty"));
  return h(
    "div",
    { class: "cabinet-list" },
    ...items.map((reminder) => {
      const status = reminder.status || {};
      const dueText = !reminder.enabled
        ? t("reminderOff")
        : status.overdue
          ? t("reminderOverdue", { time: timeOf(status.due) })
          : t("reminderNext", { time: `${new Date(status.due).toDateString() === now.toDateString() ? "" : `${status.due.slice(8, 10)}.${status.due.slice(5, 7)}. `}${timeOf(status.due)}` });
      return h(
        "div",
        { class: "med-row" },
        h("span", { class: "diary-icon" }, EVENT_ICONS[reminder.type] || "⏰"),
        h("span", { class: "diary-text" }, h("b", {}, reminder.title), h("div", { class: "hint" }, `${reminderRule(reminder, t)} · ${t(`diaryType_${reminder.type}`)}`)),
        h("span", { class: `badge ${status.overdue && reminder.enabled ? "outside" : "plain"}` }, dueText),
        editable
          ? h(
              "span",
              { class: "row-actions" },
              h("button", { type: "button", class: "icon", title: t("edit"), onClick: () => onEdit(reminder) }, "✎"),
              h(
                "button",
                {
                  type: "button",
                  class: "icon danger",
                  title: t("delete"),
                  onClick: () => {
                    if (confirm(t("reminderConfirmDelete", { name: reminder.title }))) actions.deleteReminder(reminder.id).then(() => openReminders(ctx));
                  },
                },
                "✕",
              ),
            )
          : null,
      );
    }),
  );
}

/** Reminders of the child: list with the next due time, and a form to add or change one. */
function openReminders(ctx) {
  const { person, t, host, actions } = ctx;
  let editing = null;
  const title = h("input", { type: "text", maxLength: 40, required: true });
  const type = h("select", {}, ...EVENT_TYPES.map((value) => h("option", { value }, `${EVENT_ICONS[value]} ${t(`diaryType_${value}`)}`)));
  const mode = h("select", {}, h("option", { value: "interval" }, t("reminderModeInterval")), h("option", { value: "daily" }, t("reminderModeDaily")));
  const hours = h("input", { type: "text", inputMode: "decimal", value: "3", maxLength: 5 });
  const clock = h("input", { type: "time", value: "09:00" });
  const enabled = h("input", { type: "checkbox", checked: true });
  const hoursField = h("label", { class: "field" }, t("reminderHours"), hours);
  const clockField = h("label", { class: "field" }, t("reminderTime"), clock);
  const error = h("div", { class: "error" });
  const sync = () => {
    hoursField.style.display = mode.value === "interval" ? "" : "none";
    clockField.style.display = mode.value === "daily" ? "" : "none";
  };
  mode.addEventListener("change", sync);
  const fill = (reminder) => {
    editing = reminder;
    title.value = reminder?.title || "";
    type.value = reminder?.type || "feeding";
    mode.value = reminder?.mode || "interval";
    hours.value = reminder?.hours ?? "3";
    clock.value = reminder?.time || "09:00";
    enabled.checked = reminder ? reminder.enabled : true;
    sync();
    title.focus();
  };
  const form = h(
    "form",
    { method: "dialog" },
    h("header", {}, `${t("remindersTitle")} – ${person.name}`),
    h(
      "div",
      { class: "body" },
      h("p", { class: "hint" }, t("remindersHint")),
      reminderList(ctx, true, fill),
      h(
        "fieldset",
        {},
        h("legend", {}, t("reminderNew")),
        h(
          "div",
          { class: "form-grid" },
          h("label", { class: "field" }, t("reminderTitle"), title),
          h("label", { class: "field" }, t("reminderType"), type),
          h("label", { class: "field" }, t("reminderMode"), mode),
          hoursField,
          clockField,
          h("label", { class: "check" }, enabled, t("reminderEnabled")),
        ),
      ),
      error,
    ),
  );
  fill(null);
  modal(host, form, t, () => {
    if (!title.value.trim()) {
      error.textContent = t("eventNeedsValue");
      return false;
    }
    actions.saveReminder({
      ...(editing ? { id: editing.id } : {}),
      person_id: person.id,
      title: title.value.trim(),
      type: type.value,
      mode: mode.value,
      hours: hours.value.trim().replace(",", "."),
      time: clock.value,
      enabled: enabled.checked,
    });
    return true;
  }).showModal();
}
