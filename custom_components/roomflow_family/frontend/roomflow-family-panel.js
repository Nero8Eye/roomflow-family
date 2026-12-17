/* RoomFlow Family panel: entry module that loads the helper modules and defines the element. */

const query = new URL(import.meta.url).search;
let loaded;
try {
  loaded = await Promise.all(
    ["dom.js", "model.js", "i18n.js", "styles.js", "body.js", "sections.js", "help.js", "diary.js", "history.js", "measure.js"].map((name) => import(`./${name}${query}`)),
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
  const tag = "roomflow-family-panel";
  if (!customElements.get(tag)) customElements.define(tag, LoadError);
  throw err;
}
const [dom, model, i18n, styles, body, sections, help, diary, history, measure] = loaded;
const { openMeasureDialog, siteSelect } = measure;

const { h } = dom;
const {
  METRICS, METRIC_BY_KEY, METRIC_GROUPS, NUMERIC_METRICS, PERCENTILE_METRICS, SIZE_GROUPS, fruitEmoji, formatDate, formatValue,
  EVENT_TYPES, inDiary, initialPerson, initials, isRelevant, isUnborn, metricsOfGroups, metricsWithData, parseNumberInput, percentileLabel,
  percentileZone, temperatureZone, toLocalIso, todayIso, ITEM_BY_KEY, itemIcon, itemOfMetric, measureGroupsFor,
  measureItemsFor, nowClock, suggestedItems,
} = model;
const { downloadFile, historyCard, historyReport, itemName } = history;
const { translator } = i18n;
const { bodyDetail, familyLineup } = body;
const { growthChart, growthReview, metricTabs, personSummary, pregnancyView, curveKey } = sections;
const { helpPanel } = help;
const {
  diaryDays, diaryEntries, diaryToday, lastByType, medicationCard, openCabinetDialog, openEventDialog, quickButtons, runningTimers,
  sleepCard, tickElapsed, timersCard,
} = diary;

const TABS = ["overview", "growth", "entries", "sizes", "diary", "pregnancy", "people"];
const TAB_KEYS = {
  overview: "tabOverview", growth: "tabGrowth", entries: "tabEntries", sizes: "tabSizes", diary: "tabDiary", pregnancy: "tabPregnancy", people: "tabPeople",
};
const STORAGE_KEY = "roomflow_family.selected";
const RELOAD_DELAY_MS = 250;

function readStored() {
  try {
    return localStorage.getItem(STORAGE_KEY) || "";
  } catch (_err) {
    return "";
  }
}

function store(value) {
  try {
    localStorage.setItem(STORAGE_KEY, value);
  } catch (_err) {
    // Storage may be unavailable (private mode); the selection is then simply not remembered.
  }
}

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

class RoomFlowFamilyPanel extends HTMLElement {
  constructor() {
    super();
    this._root = this.attachShadow({ mode: "open" });
    this._hass = null;
    this._narrow = false;
    this._data = null;
    this._tab = "overview";
    this._selected = null;
    this._metric = null;
    this._curves = {};
    this._loading = false;
    this._failed = "";
    this._unsubscribe = null;
    this._reloadTimer = null;
    this._toastTimer = null;
    this._history = { items: new Set(), types: new Set(), days: 30 };
    this._historyPerson = null;
    this._olderEvents = {};
    adoptEarlyProperties(this, ["hass", "narrow", "panel", "route"]);
  }

  // ----- Home Assistant element interface -----

  set hass(value) {
    const first = !this._hass;
    this._hass = value;
    this._t = translator(value.language);
    if (this._menu) this._menu.hass = value;
    if (first && this.isConnected) this._start();
  }

  get hass() {
    return this._hass;
  }

  set narrow(value) {
    this._narrow = !!value;
    if (this._menu) this._menu.narrow = this._narrow;
  }

  set panel(_value) {}

  set route(_value) {}

  connectedCallback() {
    if (this._hass) this._start();
    // Running clocks of the timers count every second without redrawing the panel.
    this._ticker ??= setInterval(() => tickElapsed(this._root), 1000);
  }

  disconnectedCallback() {
    clearInterval(this._ticker);
    this._ticker = null;
    clearTimeout(this._reloadTimer);
    clearTimeout(this._toastTimer);
    if (this._unsubscribe) {
      this._unsubscribe();
      this._unsubscribe = null;
    }
    this._started = false;
    this._addObserver?.disconnect();
    this._root.replaceChildren();
  }

  // ----- data -----

  async _start() {
    if (this._started) return;
    this._started = true;
    this._buildShell();
    await this._load();
    try {
      this._unsubscribe = await this._hass.connection.subscribeMessage(() => this._scheduleReload(), {
        type: "roomflow_family/subscribe",
      });
    } catch (_err) {
      // Without the subscription the panel only misses live updates from other devices.
    }
  }

  _scheduleReload() {
    clearTimeout(this._reloadTimer);
    this._reloadTimer = setTimeout(() => this._load(), RELOAD_DELAY_MS);
  }

  async _load() {
    this._loading = true;
    try {
      const data = await this._hass.callWS({ type: "roomflow_family/get_state", language: this._hass.language });
      this._data = data;
      this._olderEvents = {};
      this._failed = "";
      const people = data.people;
      if (!this._selected || !people.some((p) => p.id === this._selected)) {
        this._selected = initialPerson(people, data.current_user_id, readStored());
      }
    } catch (err) {
      this._failed = err?.message || String(err);
    }
    this._loading = false;
    this._render();
  }

  async _call(message, okText) {
    try {
      const result = await this._hass.callWS(message);
      if (okText) this._toast(okText);
      await this._load();
      return result;
    } catch (err) {
      this._toast(`${this._t("saveFailed")}: ${err?.message || err}`, true);
      return null;
    }
  }

  _requestCurves(metric, sex) {
    const key = curveKey(metric, sex);
    if (this._curves[key] || this._pendingCurves?.has(key)) return;
    this._pendingCurves = this._pendingCurves || new Set();
    this._pendingCurves.add(key);
    this._hass
      .callWS({ type: "roomflow_family/get_curves", metric, sex })
      .then((curves) => {
        this._curves[key] = curves;
      })
      .catch(() => {
        this._curves[key] = { months: [0, 24], series: { p3: [0, 0], p15: [0, 0], p50: [0, 0], p85: [0, 0], p97: [0, 0] }, max_month: 24 };
      })
      .finally(() => {
        this._pendingCurves.delete(key);
        this._render();
      });
  }

  // ----- helpers -----

  get _person() {
    return this._data?.people.find((p) => p.id === this._selected) || null;
  }

  _entriesOf(person) {
    return this._data?.entries[person.id] || [];
  }

  _select(id) {
    this._selected = id;
    store(id);
    this._metric = null;
    this._render();
  }

  _toast(text, isError = false) {
    clearTimeout(this._toastTimer);
    this._toastHost.replaceChildren(h("div", { class: `toast${isError ? " error" : ""}`, role: "status" }, text));
    this._toastTimer = setTimeout(() => this._toastHost.replaceChildren(), 4000);
  }

  // ----- shell -----

  _buildShell() {
    const t = this._t;
    this._menu = h("ha-menu-button");
    this._menu.hass = this._hass;
    this._menu.narrow = this._narrow;
    this._bar = h("div", { class: "bar" }, this._menu, h("h1", {}, t("title")));
    this._tabsHost = h("div", { class: "tabs", role: "tablist" });
    this._peopleHost = h("div", { class: "people-bar" });
    this._content = h("div", { class: "content" }, h("div", { class: "empty" }, t("loading")));
    this._dialogHost = h("div");
    this._toastHost = h("div");
    const app = h("div", { class: "rf app" }, this._bar, this._tabsHost, this._peopleHost, this._content, this._dialogHost, this._toastHost);
    this._root.replaceChildren(h("style", {}, styles.SHARED_STYLES + styles.PANEL_STYLES), app);
  }

  _render() {
    if (!this._started) return;
    const t = this._t;
    this._tabsHost.replaceChildren(
      ...TABS.map((tab) =>
        h("button", { role: "tab", class: this._tab === tab ? "on" : "", onClick: () => this._setTab(tab) }, t(TAB_KEYS[tab])),
      ),
    );
    if (!this._data) {
      this._peopleHost.replaceChildren();
      this._content.replaceChildren(h("div", { class: "empty" }, this._failed ? `${t("loadFailed")}: ${this._failed}` : t("loading")));
      return;
    }
    const people = this._data.people;
    if (this._tab === "pregnancy") {
      const unborn = people.filter(isUnborn);
      if (unborn.length && !unborn.some((p) => p.id === this._selected)) this._selected = unborn[0].id;
    }
    if (this._tab === "diary") {
      const kids = people.filter(inDiary);
      if (kids.length && !kids.some((p) => p.id === this._selected)) this._selected = kids[0].id;
    }
    this._renderPeopleBar();
    const person = this._person;
    let view;
    if (this._tab === "people") view = this._peopleView();
    else if (!people.length) view = this._emptyView();
    else if (this._tab === "overview") view = this._overviewView(person);
    else if (this._tab === "growth") view = this._growthView(person);
    else if (this._tab === "entries") view = this._entriesView(person);
    else if (this._tab === "sizes") view = this._sizesView();
    else if (this._tab === "diary") view = this._diaryView(person);
    else view = this._pregnancyTab(person);
    this._content.replaceChildren(view);
    this._watchAddButton();
  }

  /** The floating add button appears only while the add button at the top of the measurements is scrolled away. */
  _watchAddButton() {
    this._addObserver?.disconnect();
    const button = this._content.querySelector(".add-measure");
    const fab = this._content.querySelector(".fab-host");
    if (!button || !fab || typeof IntersectionObserver === "undefined") {
      fab?.classList.remove("hidden");
      return;
    }
    this._addObserver = new IntersectionObserver(([entry]) => fab.classList.toggle("hidden", entry.isIntersecting));
    this._addObserver.observe(button);
  }

  _setTab(tab) {
    this._tab = tab;
    this._render();
  }

  _renderPeopleBar() {
    const onPregnancy = this._tab === "pregnancy";
    const onDiary = this._tab === "diary";
    const people = this._data.people.filter((p) => (!onPregnancy || isUnborn(p)) && (!onDiary || inDiary(p)));
    if (this._tab === "people" || this._tab === "overview" || this._tab === "sizes" || people.length < 2) {
      this._peopleHost.replaceChildren();
      return;
    }
    this._peopleHost.replaceChildren(
      ...people.map((p) =>
        h(
          "button",
          { class: `person-chip${p.id === this._selected ? " on" : ""}`, style: `--person-color:${p.color}`, onClick: () => this._select(p.id) },
          p.photo
            ? h("img", { class: "avatar photo", src: p.photo, alt: "", style: `--person-color:${p.color}` })
            : h("span", { class: "avatar", style: `--person-color:${p.color}` }, initials(p.name)),
          p.name,
        ),
      ),
    );
  }

  _emptyView() {
    const t = this._t;
    return h(
      "div",
      { class: "panel-card" },
      h("div", { class: "empty" }, t("noPeople")),
      h("p", { class: "hint" }, t("firstPersonHint")),
      this._data.is_admin
        ? h("div", { class: "row-actions" }, h("button", { class: "primary", onClick: () => this._openPersonDialog(null) }, t("addPerson")))
        : h("p", { class: "hint" }, t("adminOnly")),
    );
  }

  // ----- overview -----

  _overviewView(person) {
    const t = this._t;
    const language = this._hass.language;
    const lineup = familyLineup({
      people: this._data.people,
      selectedId: this._selected,
      onSelect: (id) => this._select(id),
      language,
      t,
    });
    const children = [
      h("div", { class: "panel-card" }, h("h2", {}, t("lineupTitle")), h("p", { class: "hint" }, t("lineupHint")), lineup),
    ];
    if (person && !isUnborn(person)) {
      children.push(this._detailCard(person));
    } else if (person) {
      children.push(pregnancyView({ baby: person, t, language, emoji: fruitEmoji, onAddFetal: () => this._openMeasureDialog(person, { group: "fetal" }) }));
    }
    return h("div", {}, ...children);
  }

  /** The large figure with labelled measurement lines, the missing values as buttons and the latest values. */
  _detailCard(person) {
    const t = this._t;
    const language = this._hass.language;
    const open = (key) => this._openMeasureDialog(person, { metric: key });
    const missing = metricsOfGroups("body", "limbs").filter((m) => person.latest?.[m.key] === undefined && isRelevant(person, m.key));
    return h(
      "div",
      { class: "panel-card", style: `--person-color:${person.color}` },
      h("h2", {}, `${t("detailTitle")} – ${person.name}`),
      bodyDetail({ person, language, t, onMetric: open }),
      missing.length
        ? h(
            "div",
            { class: "missing" },
            h("div", { class: "hint" }, t("missingValues")),
            h("div", { class: "metric-tabs" }, ...missing.map((m) => h("button", { type: "button", onClick: () => open(m.key) }, `+ ${t(`metric_${m.key}`)}`))),
          )
        : null,
      h("h3", { style: "margin-top:16px" }, t("valuesTitle")),
      personSummary({ person, t, language }),
      growthReview({ person, t, language }),
    );
  }

  // ----- growth -----

  _growthView(person) {
    const t = this._t;
    const language = this._hass.language;
    if (!person) return h("div", { class: "empty" }, t("noPeople"));
    if (isUnborn(person)) return h("div", { class: "panel-card" }, h("div", { class: "empty" }, t("growthOfUnborn")));
    const entries = this._entriesOf(person);
    const withData = metricsWithData(entries).filter((key) => METRIC_BY_KEY[key].group !== "fetal");
    const metrics = person.has_percentiles
      ? [...PERCENTILE_METRICS.filter((m) => withData.includes(m)), ...withData.filter((m) => !PERCENTILE_METRICS.includes(m))]
      : withData;
    if (!metrics.length) return h("div", { class: "panel-card" }, h("div", { class: "empty" }, t("noChartData")));
    if (!this._metric || !metrics.includes(this._metric)) this._metric = metrics[0];
    const chart = growthChart({
      person,
      entries,
      metric: this._metric,
      curvesCache: this._curves,
      requestCurves: (metric, sex) => this._requestCurves(metric, sex),
      t,
      language,
      onPoint: (point) => {
        const entry = entries.find((e) => e.id === point.id);
        if (entry) this._openMeasureDialog(person, { entry });
      },
    });
    const showsBands = person.has_percentiles && person.percentile_metrics?.includes(this._metric);
    return h(
      "div",
      {},
      h(
        "div",
        { class: "panel-card" },
        h("h2", {}, `${t("growthTitle")} – ${person.name}`),
        metricTabs({ metrics, selected: this._metric, onSelect: (m) => { this._metric = m; this._render(); }, t }),
        chart,
        showsBands ? h("p", { class: "hint" }, t("whoNote")) : null,
        !person.has_percentiles && person.age && person.age.total_days < 365.25 * 2 ? h("p", { class: "hint" }, t("noPercentiles")) : null,
      ),
      h("div", { class: "panel-card" }, personSummary({ person, t, language }), growthReview({ person, t, language })),
    );
  }

  // ----- entries -----

  /** Select for the place where a temperature was measured; `current` is the stored site or "" when none was stated. */
  /** The metrics that are recorded for a person: ultrasound estimates before the birth, body values after it. */
  _metricsFor(person) {
    return METRICS.filter((m) => isRelevant(person, m.key));
  }

  _entriesView(person) {
    const t = this._t;
    const language = this._hass.language;
    if (!person) return h("div", { class: "empty" }, t("noPeople"));
    const entries = this._entriesOf(person);
    if (this._historyPerson !== person.id) {
      this._historyPerson = person.id;
      this._history = { items: new Set(), types: new Set(), days: 30 };
    }
    const events = this._historyEvents(person);
    const shortcuts = suggestedItems(person, entries).map((key) =>
      h("button", { type: "button", class: "quick", onClick: () => this._openMeasureDialog(person, { item: key }) }, `${itemIcon(key)} ${itemName(key, t)}`),
    );
    if (!isUnborn(person)) {
      shortcuts.push(
        h("button", { type: "button", class: "quick", onClick: () => this._openEventDialog(person, null, "medication") }, `💊 ${t("diaryType_medication")}`),
        h("button", { type: "button", class: "quick", onClick: () => this._openCabinet() }, `🗄️ ${t("cabinetTitle")}`),
      );
    }
    const older = this._olderEvents[person.id];
    const tiles = this._metricsFor(person).map((metric) => {
      const info = person.latest?.[metric.key];
      return h(
        "button",
        { type: "button", class: "tile", title: t("updateValueTitle", { name: t(`metric_${metric.key}`) }), onClick: () => this._openMeasureDialog(person, { metric: metric.key }) },
        h("span", { class: "label" }, t(`metric_${metric.key}`)),
        h("span", { class: info ? "number" : "number none" }, info ? formatValue(metric.key, info.value, language) : t("neverRecorded")),
        h(
          "span",
          { class: "sub" },
          info ? `${formatDate(info.date, language)}${info.time ? ` ${info.time}` : ""}` : "+",
          info?.status ? ` · ${t(`tempStatus_${info.status}`)} (${t(`tempSite_${info.site}`)})` : "",
        ),
      );
    });
    return h(
      "div",
      {},
      h(
        "div",
        { class: "panel-card" },
        h(
          "div",
          { class: "toolbar" },
          h("h2", { class: "grow" }, `${t("tabEntries")} – ${person.name}`),
          h("button", { class: "primary add-measure", onClick: () => this._openMeasureDialog(person, {}) }, `+ ${t("addMeasurement")}`),
        ),
        h("p", { class: "hint" }, t("quickMeasureHint")),
        h("div", { class: "quick-row" }, ...shortcuts),
      ),
      person.diary?.medication?.length ? this._medicationCard(person) : null,
      historyCard({
        person,
        entries,
        events,
        state: this._history,
        t,
        language,
        onChange: () => this._render(),
        onEditEntry: (entry) => this._openMeasureDialog(person, { entry }),
        onDeleteEntry: (entry) => this._deleteEntry(person, entry),
        onEditEvent: (event) => this._openEventDialog(person, event, event.type),
        onDeleteEvent: (event) => this._deleteEvent(person, event),
        onCopy: (text) => this._copy(text),
        onPrint: (rows) => this._printReport(person, rows),
        onExport: (csv) => downloadFile(`${person.name}-${toLocalIso().slice(0, 10)}.csv`, csv),
        search: true,
        note: older === "loading" ? t("historyLoadingOlder") : !older && events.length && (!this._history.days || this._history.days > 60) ? t("historyRecentOnly") : null,
      }),
      h(
        "details",
        { class: "panel-card" },
        h("summary", {}, h("h2", { style: "display:inline" }, t("allValues"))),
        h("p", { class: "hint" }, isUnborn(person) ? t("unbornEntriesHint") : t("allValuesHint")),
        h("div", { class: "tiles" }, ...tiles),
      ),
      h(
        "div",
        { class: "fab-host hidden" },
        h("button", { type: "button", class: "fab", title: t("addMeasurement"), onClick: () => this._openMeasureDialog(person, {}) }, `+ ${t("addMeasurement")}`),
      ),
    );
  }

  /**
   * Diary entries for the history of a born person. The snapshot holds the last 60 days; for a longer period all entries
   * are loaded once and kept until the next reload of the data.
   */
  _historyEvents(person) {
    if (isUnborn(person)) return [];
    const recent = this._data.diary?.[person.id] || [];
    const older = this._olderEvents[person.id];
    if (Array.isArray(older)) return older;
    const long = !this._history.days || this._history.days > 60;
    if (long && !older && recent.length) {
      this._olderEvents[person.id] = "loading";
      this._hass
        .callWS({ type: "roomflow_family/get_events", person_id: person.id })
        .then((result) => {
          this._olderEvents[person.id] = result.events;
        })
        .catch(() => {
          delete this._olderEvents[person.id];
        })
        .finally(() => this._render());
    }
    return recent;
  }

  _medicationCard(person) {
    return medicationCard({
      person,
      t: this._t,
      language: this._hass.language,
      onGive: (template) => this._openEventDialog(person, null, "medication", template),
      onCabinet: () => this._openCabinet(),
    });
  }

  _openCabinet() {
    const t = this._t;
    openCabinetDialog({
      host: this._dialogHost,
      medicines: this._data.medicines || [],
      t,
      onSave: (medicine) => this._call({ type: "roomflow_family/save_medicine", medicine }, t("saved")),
      onDelete: (medicine) => {
        if (!confirm(t("cabinetConfirmDelete", { name: medicine.name }))) return;
        this._call({ type: "roomflow_family/delete_medicine", medicine_id: medicine.id }, t("deleted")).then(() => this._openCabinet());
      },
    });
  }

  /** Prints the visible history as a report for the doctor (or saves it as PDF through the print dialog). */
  _printReport(person, rows) {
    const t = this._t;
    const language = this._hass.language;
    const facts = [];
    if (person.birth_date) facts.push(`${t("reportBorn", { date: formatDate(person.birth_date, language) })}${person.age_text ? ` (${person.age_text})` : ""}`);
    for (const key of ["weight", "height"]) {
      const info = person.latest?.[key];
      if (info) facts.push(`${t(`metric_${key}`)}: ${formatValue(key, info.value, language)} (${formatDate(info.date, language)})`);
    }
    const filters = [...this._history.items].map((key) => itemName(key, t)).concat([...this._history.types].map((type) => t(`diaryType_${type}`)));
    const period = `${t("filterPeriod")}: ${t(`period_${this._history.days}`)}${filters.length ? ` · ${t("reportFilter")}: ${filters.join(", ")}` : ""}`;
    const html = historyReport({ person, rows, facts, period, t, language });
    const frame = h("iframe", { class: "print-frame", title: t("printReport") });
    this._root.append(frame);
    frame.addEventListener("load", () => {
      try {
        frame.contentWindow.focus();
        frame.contentWindow.print();
      } catch (_err) {
        // Printing from a frame is blocked in some apps; the report then opens in a new window.
        const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
        window.open(url, "_blank");
      }
      setTimeout(() => frame.remove(), 60000);
    });
    frame.srcdoc = html;
  }

  async _copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      this._toast(this._t("copied"));
    } catch (_err) {
      // The clipboard is unavailable without a secure context; the text is then offered for manual copying.
      window.prompt(this._t("copyManually"), text);
    }
  }

  /** Who wears which size: one row per size, one column per person; a cell opens the single-value dialog. */
  _sizesView() {
    const t = this._t;
    const language = this._hass.language;
    const people = this._data.people.filter((p) => !isUnborn(p));
    if (!people.length) return h("div", { class: "panel-card" }, h("div", { class: "empty" }, t("sizesEmpty")));
    const sections = SIZE_GROUPS.map((group) => {
      const metrics = metricsOfGroups(group).filter((m) => people.some((p) => isRelevant(p, m.key)));
      if (!metrics.length) return null;
      const rows = metrics.map((metric) =>
        h(
          "tr",
          {},
          h("th", { scope: "row" }, t(`metric_${metric.key}`)),
          ...people.map((person) => {
            if (!isRelevant(person, metric.key)) return h("td", { class: "na" }, "");
            const info = person.latest?.[metric.key];
            return h(
              "td",
              {},
              h(
                "button",
                {
                  type: "button",
                  class: `size-cell${info ? "" : " none"}`,
                  title: t("updateValueTitle", { name: t(`metric_${metric.key}`) }),
                  onClick: () => this._openMeasureDialog(person, { metric: metric.key }),
                },
                info ? formatValue(metric.key, info.value, language) : "+",
              ),
            );
          }),
        ),
      );
      return h("tbody", {}, h("tr", { class: "section" }, h("th", { colspan: people.length + 1 }, t(group === "shoes" ? "sizesSectionShoes" : "sizesSectionClothes"))), ...rows);
    }).filter(Boolean);
    return h(
      "div",
      { class: "panel-card" },
      h("h2", {}, t("sizesTitle")),
      h("p", { class: "hint" }, t("sizesHint")),
      h(
        "div",
        { class: "table-scroll" },
        h(
          "table",
          { class: "sizes" },
          h(
            "thead",
            {},
            h(
              "tr",
              {},
              h("th", {}),
              ...people.map((person) =>
                h("th", { style: `--person-color:${person.color}` }, h("span", { class: "avatar" }, initials(person.name)), h("div", { class: "size-name" }, person.name)),
              ),
            ),
          ),
          ...sections,
        ),
      ),
    );
  }

  // ----- diary -----

  _diaryView(person) {
    const t = this._t;
    const language = this._hass.language;
    if (!person || !inDiary(person)) return h("div", { class: "panel-card" }, h("div", { class: "empty" }, t("diaryNoPerson")));
    const events = this._data.diary?.[person.id] || [];
    const days = diaryDays({ person, t, language });
    return h(
      "div",
      {},
      h(
        "div",
        { class: "panel-card" },
        timersCard({
          person,
          events,
          t,
          language,
          onSleep: () => this._toggleSleep(person, events),
          onFeedStart: (side) => this._feeding(person, events, side),
          onFeedStop: () => this._feeding(person, events, null),
        }),
        h("p", { class: "hint" }, t("timerNotifyHint")),
      ),
      sleepCard({ person, t, language, showToggle: false, onToggle: () => this._toggleSleep(person, events) }),
      person.diary?.medication?.length ? this._medicationCard(person) : null,
      h(
        "div",
        { class: "panel-card" },
        h("h2", {}, `${t("diaryTitle")} – ${person.name}`),
        h("p", { class: "hint" }, t("diaryHint")),
        quickButtons({ t, onAdd: (type) => this._openEventDialog(person, null, type) }),
        h("h3", { style: "margin-top:16px" }, t("diaryToday")),
        diaryToday({ person, today: this._data.today, t, language }),
      ),
      days ? h("div", { class: "panel-card" }, h("h3", {}, t("diaryDays")), days) : null,
      h(
        "div",
        { class: "panel-card" },
        h("h3", {}, t("diaryEvents")),
        diaryEntries({
          events,
          t,
          language,
          onEdit: (event) => this._openEventDialog(person, event, event.type),
          onDelete: (event) => this._deleteEvent(person, event),
        }),
      ),
    );
  }

  /** Starts a sleep now, or ends the running one. */
  _toggleSleep(person, events) {
    const running = events.find((event) => event.type === "sleep" && !event.end);
    const moment = toLocalIso();
    const event = running ? { ...running, end: moment } : { type: "sleep", time: moment };
    this._call({ type: "roomflow_family/save_event", person_id: person.id, event }, this._t("saved"));
  }

  /** Starts breastfeeding on `side`, or ends the running one when `side` is null. */
  _feeding(person, events, side) {
    const running = runningTimers(events).feeding;
    const moment = toLocalIso();
    if (side === null && !running) return;
    const event = running ? { ...running, running: false, end: moment } : { type: "feeding", kind: "breast", side, time: moment, running: true };
    this._call({ type: "roomflow_family/save_event", person_id: person.id, event }, this._t("saved"));
  }

  _deleteEvent(person, event) {
    if (!confirm(this._t("confirmDeleteEvent"))) return;
    this._call({ type: "roomflow_family/delete_event", person_id: person.id, event_id: event.id }, this._t("deleted"));
  }

  /**
   * Dialog for one diary entry; a new entry can switch its type, an existing one keeps it. New entries start with the
   * values of the last entry of their type, or with `prefill` (for example another dose of the same medicine).
   */
  _openEventDialog(person, event, type, prefill = null) {
    const t = this._t;
    const events = this._data.diary?.[person.id] || [];
    openEventDialog({
      host: this._dialogHost,
      person,
      event,
      type,
      t,
      language: this._hass.language,
      context: {
        last: lastByType(events),
        prefill,
        medicines: this._data.medicines || [],
        status: person.diary?.medication || [],
        teeth: person.diary?.teeth || {},
      },
      onSave: async (raw, { saveMedicine }) => {
        if (saveMedicine) {
          const result = await this._call({
            type: "roomflow_family/save_medicine",
            medicine: { name: raw.label, kind: raw.kind, dose: raw.dose, interval_h: raw.interval_h, max_per_day: raw.max_per_day },
          });
          if (result?.medicine) raw.medicine_id = result.medicine.id;
        }
        this._call({ type: "roomflow_family/save_event", person_id: person.id, event: raw }, t("saved"));
      },
    });
  }

  _deleteEntry(person, entry) {
    if (!confirm(this._t("confirmDeleteEntry"))) return;
    this._call({ type: "roomflow_family/delete_entry", person_id: person.id, entry_id: entry.id }, this._t("deleted"));
  }

  /** The measuring dialog (shared with the dashboard card). */
  _openMeasureDialog(person, options = {}) {
    openMeasureDialog({
      host: this._dialogHost,
      person,
      entries: this._entriesOf(person),
      ...options,
      t: this._t,
      language: this._hass.language,
      onSave: (entry) => this._call({ type: "roomflow_family/save_entry", person_id: person.id, entry }, this._t("saved")),
    });
  }

  /** Wrap a form in a modal dialog with Cancel/Save buttons; `onSave` returns true to close. */
  _dialog(form, onSave, saveLabel) {
    const t = this._t;
    const dialog = h("dialog", {});
    const cancel = h("button", { type: "button", class: "secondary", onClick: () => dialog.close() }, t("cancel"));
    const save = h("button", { type: "submit", class: "primary" }, saveLabel || t("save"));
    form.append(h("footer", {}, cancel, save));
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (onSave()) dialog.close();
    });
    dialog.append(form);
    dialog.addEventListener("close", () => dialog.remove());
    this._dialogHost.replaceChildren(dialog);
    return dialog;
  }

  // ----- pregnancy -----

  _pregnancyTab(person) {
    const t = this._t;
    const language = this._hass.language;
    if (!person || !isUnborn(person)) return h("div", { class: "panel-card" }, h("div", { class: "empty" }, t("noPregnancy")));
    const view = pregnancyView({ baby: person, t, language, emoji: fruitEmoji, onAddFetal: () => this._openMeasureDialog(person, { group: "fetal" }) });
    if (!this._data.is_admin) return view;
    return h(
      "div",
      {},
      view,
      h(
        "div",
        { class: "panel-card" },
        h("p", { class: "hint" }, t("bornHint")),
        h("div", { class: "row-actions" }, h("button", { class: "primary", onClick: () => this._openPersonDialog(person, true) }, t("bornButton"))),
      ),
    );
  }

  // ----- people -----

  _peopleView() {
    const t = this._t;
    const language = this._hass.language;
    const admin = this._data.is_admin;
    const rows = this._data.people.map((person) =>
      h(
        "div",
        { class: "person-row", style: `--person-color:${person.color}` },
        h("span", { class: "avatar" }, initials(person.name)),
        h(
          "div",
          { class: "info" },
          h("div", { class: "name" }, person.name),
          h(
            "div",
            { class: "hint" },
            isUnborn(person)
              ? t("unbornInfo", { date: formatDate(person.due_date, language) })
              : `${person.age_text || ""}${person.birth_date ? ` · ${formatDate(person.birth_date, language)}` : ""}`,
          ),
        ),
        admin
          ? h(
              "div",
              { class: "row-actions" },
              h("button", { class: "icon", title: t("edit"), onClick: () => this._openPersonDialog(person) }, "✎"),
              h("button", { class: "icon danger", title: t("delete"), onClick: () => this._deletePerson(person) }, "✕"),
            )
          : null,
      ),
    );
    return h(
      "div",
      { class: "panel-card" },
      h(
        "div",
        { class: "toolbar" },
        h("h2", { class: "grow" }, t("tabPeople")),
        admin ? h("button", { class: "primary", onClick: () => this._openPersonDialog(null) }, `+ ${t("addPerson")}`) : null,
      ),
      admin ? null : h("p", { class: "hint" }, t("adminOnly")),
      rows.length ? h("div", { class: "people-list" }, ...rows) : h("div", { class: "empty" }, t("noPeople")),
    );
  }

  _deletePerson(person) {
    if (!confirm(this._t("confirmDeletePerson", { name: person.name }))) return;
    this._call({ type: "roomflow_family/delete_person", person_id: person.id }, this._t("deleted"));
  }

  /** `born`: the form opens to turn an unborn baby into a born one (birth date today, due date cleared). */
  _openPersonDialog(person, born = false) {
    const t = this._t;
    const others = this._data.people.filter((p) => !person || p.id !== person.id);
    const error = h("div", { class: "error" });
    const name = h("input", { type: "text", value: person?.name || "", maxLength: 40, required: true });
    const sex = h(
      "select",
      {},
      ...[["unknown", "sexUnknown"], ["female", "sexFemale"], ["male", "sexMale"]].map(([value, key]) =>
        h("option", { value, selected: (person?.sex || "unknown") === value }, t(key)),
      ),
    );
    const birth = h("input", { type: "date", value: born ? todayIso() : person?.birth_date || "" });
    const due = h("input", { type: "date", value: born ? "" : person?.due_date || "" });
    const mother = h(
      "select",
      {},
      h("option", { value: "" }, t("none")),
      ...others.map((p) => h("option", { value: p.id, selected: person?.mother_id === p.id }, p.name)),
    );
    const user = h(
      "select",
      {},
      h("option", { value: "" }, t("none")),
      ...(this._data.users || []).map((u) => h("option", { value: u.id, selected: person?.user_id === u.id }, u.name || u.id)),
    );
    const color = h("input", { type: "color", value: person?.color || "#4caf50" });
    const sensors = h("input", { type: "checkbox", checked: person ? person.sensors !== false : true });

    const form = h(
      "form",
      { method: "dialog" },
      h("header", {}, person ? t("editPerson") : t("addPerson")),
      h(
        "div",
        { class: "body" },
        born ? h("p", { class: "hint" }, t("bornHint")) : null,
        h("label", { class: "field" }, t("name"), name),
        h("div", { class: "form-grid" },
          h("label", { class: "field" }, t("sex"), sex, h("span", { class: "hint" }, t("sexHint"))),
          h("label", { class: "field" }, t("birthDate"), birth),
          h("label", { class: "field" }, t("dueDate"), due, h("span", { class: "hint" }, t("dueDateHint"))),
          h("label", { class: "field" }, t("mother"), mother),
          h("label", { class: "field" }, t("haUser"), user),
          h("label", { class: "field" }, t("color"), color),
        ),
        h("label", { class: "check" }, sensors, t("sensors")),
        h("p", { class: "hint" }, t("sensorsHint")),
        error,
      ),
    );
    const dialog = this._dialog(form, () => {
      if (!name.value.trim()) {
        error.textContent = t("nameRequired");
        return false;
      }
      this._call(
        {
          type: "roomflow_family/save_person",
          person: {
            ...(person ? { id: person.id } : {}),
            name: name.value.trim(),
            sex: sex.value,
            birth_date: birth.value || null,
            due_date: due.value || null,
            mother_id: mother.value || null,
            user_id: user.value || null,
            color: color.value,
            sensors: sensors.checked,
          },
        },
        t("saved"),
      ).then((result) => {
        if (result?.person && !person) this._select(result.person.id);
      });
      return true;
    });
    dialog.showModal();
  }
}

if (!customElements.get("roomflow-family-panel")) customElements.define("roomflow-family-panel", RoomFlowFamilyPanel);
