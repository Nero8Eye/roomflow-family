/* RoomFlow Family dashboard card: family lineup, one person or the pregnancy, read from the integration. */

const query = new URL(import.meta.url).search;
let loaded;
try {
  loaded = await Promise.all(
    ["dom.js", "model.js", "i18n.js", "styles.js", "body.js", "sections.js", "diary.js", "history.js", "app.js"].map((name) => import(`./${name}${query}`)),
  );
} catch (err) {
  // Show the reason instead of an empty page when a file cannot be loaded (for example a stale browser cache).
  console.error("RoomFlow Family: loading the frontend failed", err);
  class LoadError extends HTMLElement {
    set hass(_value) {
      this.textContent = `RoomFlow Family: ${err?.message || err}. Reload the page without cache (Ctrl+F5).`;
      this.style.cssText = "display:block;padding:16px;font-family:sans-serif";
    }
    setConfig(_config) {}
  }
  const tag = "roomflow-family-card";
  if (!customElements.get(tag)) customElements.define(tag, LoadError);
  throw err;
}
const [dom, model, i18n, styles, body, sections, diary, history, app] = loaded;
const { appState, appView } = app;

const { h } = dom;
const { fruitEmoji, inDiary, isUnborn, metricsWithData, PERCENTILE_METRICS, toLocalIso } = model;
const { translator } = i18n;
const { familyLineup } = body;
const { curveKey, growthChart, growthReview, personSummary, pregnancyView } = sections;
const {
  diaryEntries, diaryToday, lastByType, medicationCard, openEventDialog, quickButtons, runningTimers, sleepCard, tickElapsed, timersCard,
} = diary;
const { historyCard } = history;

const VIEWS = ["app", "lineup", "person", "pregnancy", "diary", "sleep", "history", "timers"];
// Filters a history card can start with.
const HISTORY_PRESETS = { all: [[], []], fever: [["temperature"], ["medication"]] };

/**
 * Properties set on the element before its class was defined (Home Assistant may create the element while the module is
 * still loading) shadow the setters of the class. They are removed and assigned again so that the setters run.
 */
function adoptEarlyProperties(element, names) {
  for (const name of names) {
    if (Object.prototype.hasOwnProperty.call(element, name)) {
      const value = element[name];
      delete element[name];
      element[name] = value;
    }
  }
}

class RoomFlowFamilyCard extends HTMLElement {
  constructor() {
    super();
    this._root = this.attachShadow({ mode: "open" });
    this._config = null;
    this._hass = null;
    this._data = null;
    this._curves = {};
    this._loading = false;
    this._unsubscribe = null;
    this._selected = null;
    // The dialog host lives next to the card so that a redraw of the card never closes an open dialog.
    this._cardHost = h("div");
    this._dialogHost = h("div", { class: "rf" });
    this._root.replaceChildren(h("style", {}, styles.SHARED_STYLES + styles.CARD_STYLES), this._cardHost, this._dialogHost);
    adoptEarlyProperties(this, ["hass"]);
  }

  static getStubConfig() {
    return { view: "lineup" };
  }

  static getConfigForm() {
    return {
      schema: [
        {
          name: "view",
          selector: { select: { mode: "dropdown", options: VIEWS.map((value) => ({ value, label: value })) } },
        },
        { name: "person", selector: { text: {} } },
        { name: "title", selector: { text: {} } },
        { name: "days", selector: { select: { mode: "dropdown", options: ["1", "7", "30", "365", "0"].map((value) => ({ value, label: value === "0" ? "all" : `${value} d` })) } } },
        { name: "filter", selector: { select: { mode: "dropdown", options: Object.keys(HISTORY_PRESETS).map((value) => ({ value, label: value })) } } },
        { name: "rows", selector: { number: { min: 3, max: 50, mode: "box" } } },
      ],
      computeLabel: (schema, _localize) =>
        ({ view: "View", person: "Person (name)", title: "Title", days: "History: period", filter: "History: filter", rows: "History: rows" })[schema.name] || schema.name,
    };
  }

  setConfig(config) {
    const view = config?.view || "lineup";
    if (!VIEWS.includes(view)) throw new Error(`Unknown view: ${view}`);
    this._config = { ...config, view };
    this._render();
  }

  getCardSize() {
    return this._config?.view === "lineup" ? 8 : 6;
  }

  set hass(value) {
    const first = !this._hass;
    this._hass = value;
    this._t = translator(value.language);
    if (first) this._start();
  }

  connectedCallback() {
    if (this._hass && !this._unsubscribe && !this._loading) this._start();
    // Running clocks of the timers count every second without redrawing the card.
    this._ticker ??= setInterval(() => tickElapsed(this._root), 1000);
  }

  disconnectedCallback() {
    clearInterval(this._ticker);
    this._ticker = null;
    if (this._unsubscribe) {
      this._unsubscribe();
      this._unsubscribe = null;
    }
    this._started = false;
  }

  async _start() {
    if (this._started) return;
    this._started = true;
    await this._load();
    try {
      this._unsubscribe = await this._hass.connection.subscribeMessage(() => this._load(), { type: "roomflow_family/subscribe" });
    } catch (_err) {
      // Without the subscription the card refreshes when the page is reloaded.
    }
  }

  async _load() {
    this._loading = true;
    try {
      this._data = await this._hass.callWS({ type: "roomflow_family/get_state", language: this._hass.language });
      this._error = "";
    } catch (err) {
      this._error = err?.message || String(err);
    }
    this._loading = false;
    this._render();
  }

  _requestCurves(metric, sex) {
    const key = curveKey(metric, sex);
    if (this._curves[key]) return;
    this._curves[key] = null;
    this._hass
      .callWS({ type: "roomflow_family/get_curves", metric, sex })
      .then((curves) => {
        this._curves[key] = curves;
        this._render();
      })
      .catch(() => {
        delete this._curves[key];
      });
  }

  _findPerson() {
    const people = this._data.people;
    const wanted = (this._config.person || "").trim().toLowerCase();
    if (wanted) return people.find((p) => p.name.toLowerCase() === wanted) || null;
    if (this._config.view === "pregnancy") return people.find(isUnborn) || null;
    if (this._config.view === "app") return people.find((p) => p.id === this._app?.personId) || people.find(inDiary) || null;
    if (["diary", "sleep", "timers"].includes(this._config.view)) return people.find(inDiary) || null;
    if (this._config.view === "history") return people.find(inDiary) || people.find((p) => !isUnborn(p)) || null;
    return people.find((p) => !isUnborn(p)) || people[0] || null;
  }

  _render() {
    if (!this._config) return;
    const t = this._t || translator("en");
    const language = this._hass?.language || "en";
    // The app shows the child in its own header, so it has no card title unless one is configured.
    const title = this._config.title ?? (this._config.view === "app" ? "" : t("cardTitleDefault"));
    let content;
    if (!this._data) {
      content = h("div", { class: "empty" }, this._error ? `${t("loadFailed")}: ${this._error}` : t("loading"));
    } else if (!this._data.people.length) {
      content = h("div", { class: "empty" }, t("cardNoData"));
    } else if (this._config.view === "lineup") {
      content = familyLineup({
        people: this._data.people,
        selectedId: this._selected,
        onSelect: (id) => {
          this._selected = id;
          this._render();
        },
        language,
        t,
      });
    } else {
      const person = this._findPerson();
      content = person ? this._personContent(person, t, language) : h("div", { class: "empty" }, t("cardNoPerson", { name: this._config.person || "" }));
    }
    this._cardHost.replaceChildren(
      h("ha-card", {}, h("div", { class: "rf" }, title ? h("div", { class: "card-title" }, title) : null, content)),
    );
  }

  /** The full sleep card with its start/stop button. */
  _sleepContent(person, t, language) {
    if (!inDiary(person)) return h("div", { class: "empty" }, t("diaryNoPerson"));
    const events = this._data.diary?.[person.id] || [];
    return sleepCard({ person, t, language, onToggle: () => this._toggleSleep(person, events) });
  }

  _diaryContent(person, t, language) {
    if (!inDiary(person)) return h("div", { class: "empty" }, t("diaryNoPerson"));
    const events = this._data.diary?.[person.id] || [];
    return h(
      "div",
      {},
      h("h3", {}, `${t("diaryTitle")} – ${person.name}`),
      this._timers(person, events, t, language),
      sleepCard({ person, t, language, compact: true, showToggle: false, onToggle: () => this._toggleSleep(person, events) }),
      quickButtons({ t, onAdd: (type) => this._openEventDialog(person, type, t, language) }),
      h("h4", { style: "margin-top:16px" }, t("diaryToday")),
      diaryToday({ person, today: this._data.today, t, language }),
      h("h4", {}, t("diaryEvents")),
      diaryEntries({ events: events.slice(0, 8), t, language }),
    );
  }

  /** The app view; its state (tab, filters) lives on the card so that it survives updates of the data. */
  _appContent(person, t, language) {
    this._app ??= appState();
    this._app.personId = person.id;
    const call = (msg) =>
      this._hass.callWS(msg).catch((err) => {
        console.error("RoomFlow Family:", err);
        this._toast(err.message || String(err));
      });
    return appView({
      data: this._data,
      person,
      people: this._data.people,
      state: this._app,
      t,
      language,
      host: this._dialogHost,
      now: new Date(),
      actions: {
        render: () => this._render(),
        toast: (text) => this._toast(text),
        selectPerson: (id) => {
          this._app.personId = id;
          this._render();
        },
        saveEvent: (p, event) => call({ type: "roomflow_family/save_event", person_id: p.id, event }).then(() => this._dropAllEvents(p)),
        deleteEvent: (p, event) => {
          if (!confirm(t("confirmDeleteEvent"))) return;
          call({ type: "roomflow_family/delete_event", person_id: p.id, event_id: event.id }).then(() => this._dropAllEvents(p));
        },
        saveEntry: (p, entry) => call({ type: "roomflow_family/save_entry", person_id: p.id, entry }),
        deleteEntry: (p, entry) => {
          if (!confirm(t("confirmDeleteEntry"))) return;
          call({ type: "roomflow_family/delete_entry", person_id: p.id, entry_id: entry.id });
        },
        saveReminder: (reminder) => call({ type: "roomflow_family/save_reminder", reminder }),
        deleteReminder: (id) => call({ type: "roomflow_family/delete_reminder", reminder_id: id }),
        savePhoto: (p, photo) => call({ type: "roomflow_family/set_photo", person_id: p.id, photo }),
        loadAllEvents: (p) => {
          this._app.allEvents ??= {};
          if (this._app.allEvents[p.id] !== undefined) return;
          this._app.allEvents[p.id] = null;
          this._hass
            .callWS({ type: "roomflow_family/get_events", person_id: p.id })
            .then((result) => {
              this._app.allEvents[p.id] = result.events;
              this._render();
            })
            .catch(() => delete this._app.allEvents[p.id]);
        },
      },
    });
  }

  /** Older entries loaded for the entries list are dropped after a change, so that the list is loaded again. */
  _dropAllEvents(person) {
    if (this._app?.allEvents) delete this._app.allEvents[person.id];
  }

  /** A short message at the bottom of the card. */
  _toast(text) {
    const toast = h("div", { class: "toast" }, text);
    this._root.append(toast);
    setTimeout(() => toast.remove(), 3000);
  }

  _timers(person, events, t, language) {
    return timersCard({
      person,
      events,
      t,
      language,
      onSleep: () => this._toggleSleep(person, events),
      onFeedStart: (side) => this._feeding(person, events, side),
      onFeedStop: () => this._feeding(person, events, null),
    });
  }

  /** Big start and stop buttons for sleep and breastfeeding with running clocks, plus the sleep forecast. */
  _timersContent(person, t, language) {
    if (!inDiary(person)) return h("div", { class: "empty" }, t("diaryNoPerson"));
    const events = this._data.diary?.[person.id] || [];
    return h(
      "div",
      {},
      h("h3", {}, person.name),
      this._timers(person, events, t, language),
      sleepCard({ person, t, language, compact: true, showToggle: false, onToggle: () => this._toggleSleep(person, events) }),
    );
  }

  /** Starts breastfeeding on `side`, or ends the running one when `side` is null. */
  _feeding(person, events, side) {
    const running = runningTimers(events).feeding;
    if (side === null && !running) return;
    const moment = toLocalIso();
    this._saveEvent(person, running ? { ...running, running: false, end: moment } : { type: "feeding", kind: "breast", side, time: moment, running: true });
  }

  _openEventDialog(person, type, t, language, prefill = null) {
    const events = this._data.diary?.[person.id] || [];
    openEventDialog({
      host: this._dialogHost,
      person,
      event: null,
      type,
      t,
      language,
      context: { last: lastByType(events), prefill, medicines: this._data.medicines || [], status: person.diary?.medication || [] },
      onSave: (raw) => this._saveEvent(person, raw),
    });
  }

  /** History of one person with the temperature chart; filters can be changed on the card, editing is in the panel. */
  _historyContent(person, t, language) {
    if (!this._historyState || this._historyState.person !== person.id) {
      const [items, types] = HISTORY_PRESETS[this._config.filter] || HISTORY_PRESETS.all;
      const days = this._config.days === undefined ? 7 : Number(this._config.days);
      this._historyState = { person: person.id, items: new Set(items), types: new Set(types), days: Number.isFinite(days) ? days : 7 };
    }
    return h(
      "div",
      {},
      h("h3", {}, `${t("historyTitle")} – ${person.name}`),
      person.diary?.medication?.length
        ? medicationCard({ person, t, language, onGive: (template) => this._openEventDialog(person, "medication", t, language, template) })
        : null,
      historyCard({
        person,
        entries: this._data.entries[person.id] || [],
        events: isUnborn(person) ? [] : this._data.diary?.[person.id] || [],
        state: this._historyState,
        t,
        language,
        compact: true,
        maxRows: Number(this._config.rows) || 12,
        onChange: () => this._render(),
      }),
    );
  }

  _saveEvent(person, event) {
    this._hass.callWS({ type: "roomflow_family/save_event", person_id: person.id, event }).catch((err) => {
      console.error("RoomFlow Family: saving the entry failed", err);
    });
  }

  /** Starts a sleep now, or ends the running one; the new state arrives through the subscription. */
  _toggleSleep(person, events) {
    const running = events.find((event) => event.type === "sleep" && !event.end);
    const moment = toLocalIso();
    this._saveEvent(person, running ? { ...running, end: moment } : { type: "sleep", time: moment });
  }

  _personContent(person, t, language) {
    if (this._config.view === "diary") return this._diaryContent(person, t, language);
    if (this._config.view === "sleep") return this._sleepContent(person, t, language);
    if (this._config.view === "history") return this._historyContent(person, t, language);
    if (this._config.view === "timers") return this._timersContent(person, t, language);
    if (this._config.view === "app") return this._appContent(person, t, language);
    if (isUnborn(person)) return pregnancyView({ baby: person, t, language, emoji: fruitEmoji });
    if (this._config.view === "pregnancy") return h("div", { class: "empty" }, t("noPregnancy"));
    const entries = this._data.entries[person.id] || [];
    const withData = metricsWithData(entries);
    const metric = person.has_percentiles
      ? PERCENTILE_METRICS.find((m) => withData.includes(m)) || withData[0]
      : withData.includes("weight")
        ? "weight"
        : withData[0];
    return h(
      "div",
      {},
      h("h3", {}, person.name),
      personSummary({ person, t, language }),
      growthReview({ person, t, language }),
      metric
        ? growthChart({
            person,
            entries,
            metric,
            curvesCache: this._curves,
            requestCurves: (m, sex) => this._requestCurves(m, sex),
            t,
            language,
          })
        : null,
    );
  }
}

if (!customElements.get("roomflow-family-card")) customElements.define("roomflow-family-card", RoomFlowFamilyCard);

window.customCards = window.customCards || [];
if (!window.customCards.some((card) => card.type === "roomflow-family-card")) {
  window.customCards.push({
    type: "roomflow-family-card",
    name: "RoomFlow Family",
    description: "Family lineup, growth with WHO percentiles and pregnancy progress.",
  });
}
