/* Measuring dialog shared by the panel and the dashboard card: choose the category and what is measured, then only
   those fields are shown, with date, time and the measuring help. */

// Sibling modules are loaded with the same version query as this one so that a new release never mixes cached old files.
const query = new URL(import.meta.url).search;

const { h } = await import(`./dom.js${query}`);
const {
  ITEM_BY_KEY, METRICS, METRIC_BY_KEY, NUMERIC_METRICS, TEMPERATURE_SITES, formatValue, itemIcon, itemOfMetric, measureGroupsFor,
  measureItemsFor, nowClock, parseNumberInput, todayIso,
} = await import(`./model.js${query}`);
const { helpPanel } = await import(`./help.js${query}`);
const { itemName } = await import(`./history.js${query}`);

/** Measuring site of a temperature, preselected with the site of the last measurement. */
export function siteSelect(person, current, t) {
  const last = person.latest?.temperature;
  const selected = current ?? (last?.site_given ? last.site : "");
  return h(
    "select",
    {},
    ...[["", t("tempSiteNone")], ...TEMPERATURE_SITES.map((site) => [site, t(`tempSite_${site}`)])].map(([value, text]) =>
      h("option", { value, selected: value === selected }, text),
    ),
  );
}

/** Shows `form` as a modal dialog in `host`; `onSave()` returns true when the dialog may close. */
export function modal(host, form, t, onSave, saveLabel) {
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
  host.replaceChildren(dialog);
  return dialog;
}

/**
 * The measuring dialog. `entry` edits an existing measurement, `item` or `metric` preselects what is measured, `group`
 * a category. A new measurement at the date and time of an existing one (in `entries`) is added to it. `onSave(entry)`
 * receives the entry to store.
 */
export function openMeasureDialog({ host, person, entries = [], entry = null, item = null, metric = null, group = null, t, language, onSave }) {
  const ENTRY = "__entry";
  const ALL = "__all";
  const error = h("div", { class: "error" });
  const dateInput = h("input", { type: "date", value: entry?.date || todayIso(), required: true });
  const timeInput = h("input", { type: "time", value: entry ? entry.time || "" : nowClock() });
  const noteInput = h("input", { type: "text", value: entry?.note || "", maxLength: 200 });
  const siteInput = siteSelect(person, entry ? entry.temperature_site || "" : undefined, t);
  const siteField = h("label", { class: "field" }, t("tempSite"), siteInput);
  const inputs = {};
  const helpHost = h("div");
  let helpKey = null;
  const toggleHelp = (key) => {
    helpKey = helpKey === key ? null : key;
    helpHost.replaceChildren(...(helpKey ? [helpPanel({ person, key: helpKey, t })] : []));
  };

  // Categories: those of the person plus any category in which the edited entry has values.
  const entryKeys = Object.keys(entry?.values || {});
  const groups = measureGroupsFor(person);
  for (const key of entryKeys) {
    const own = METRIC_BY_KEY[key]?.group;
    if (own && !groups.includes(own)) groups.push(own);
  }
  const itemsOf = (g) => {
    const items = measureItemsFor(person, g);
    for (const key of entryKeys) {
      const own = itemOfMetric(key);
      if (own && own.group === g && !items.includes(own)) items.push(own);
    }
    return items;
  };
  const entryItems = [...new Set(entryKeys.map((key) => itemOfMetric(key)?.key).filter(Boolean))];
  const entryGroups = [...new Set(entryItems.map((key) => ITEM_BY_KEY[key].group))];

  let groupValue;
  let itemValue;
  const chosen = item || (metric ? itemOfMetric(metric)?.key : null);
  if (chosen && ITEM_BY_KEY[chosen]) {
    groupValue = ITEM_BY_KEY[chosen].group;
    itemValue = chosen;
  } else if (entry && entryGroups.length === 1) {
    groupValue = entryGroups[0];
    itemValue = entryItems.length === 1 ? entryItems[0] : ALL;
  } else if (entry) {
    groupValue = ENTRY;
    itemValue = ALL;
  } else {
    groupValue = group && groups.includes(group) ? group : groups[0];
    itemValue = ALL;
  }

  const groupSelect = h(
    "select",
    { "aria-label": t("measureCategory") },
    ...(entry && entryGroups.length > 1 ? [h("option", { value: ENTRY, selected: groupValue === ENTRY }, t("measureThisEntry"))] : []),
    ...groups.map((g) => h("option", { value: g, selected: g === groupValue }, t(`measureGroup_${g}`))),
  );
  const itemSelect = h("select", { "aria-label": t("measureWhat") });
  const itemField = h("label", { class: "field" }, t("measureWhat"), itemSelect);
  const fields = h("div", { class: "form-grid" });

  const field = (key) => {
    const info = METRIC_BY_KEY[key];
    const numeric = info.kind === "number";
    if (!inputs[key]) {
      const current = entry?.values?.[key];
      const last = person.latest?.[key];
      inputs[key] = h("input", {
        type: "text",
        inputMode: numeric ? "decimal" : "text",
        value: current === undefined ? "" : String(current).replace(".", language === "de" ? "," : "."),
        placeholder: last ? t("lastValue", { value: formatValue(key, last.value, language) }) : "",
        maxLength: numeric ? 8 : info.maxLength,
      });
    }
    const helpButton = h(
      "button",
      { type: "button", class: "info", title: t("helpOpenTitle", { name: t(`metric_${key}`) }), "aria-label": t("helpOpenTitle", { name: t(`metric_${key}`) }), onClick: () => toggleHelp(key) },
      "i",
    );
    return h("label", { class: "field" }, h("span", { class: "field-label" }, `${t(`metric_${key}`)}${info.unit ? ` (${info.unit})` : ""}`, helpButton), inputs[key]);
  };

  const visibleMetrics = () => {
    if (groupValue === ENTRY) return entryKeys.filter((key) => METRIC_BY_KEY[key]).sort((a, b) => METRICS.indexOf(METRIC_BY_KEY[a]) - METRICS.indexOf(METRIC_BY_KEY[b]));
    if (itemValue !== ALL && ITEM_BY_KEY[itemValue]) return ITEM_BY_KEY[itemValue].metrics;
    return itemsOf(groupValue).flatMap((i) => i.metrics);
  };

  const rebuild = () => {
    if (groupValue === ENTRY) {
      itemField.style.display = "none";
    } else {
      itemField.style.display = "";
      const items = itemsOf(groupValue);
      if (itemValue !== ALL && !items.some((i) => i.key === itemValue)) itemValue = items.length === 1 ? items[0].key : ALL;
      itemSelect.replaceChildren(
        ...(items.length > 1 ? [h("option", { value: ALL, selected: itemValue === ALL }, t("measureAllOfGroup"))] : []),
        ...items.map((i) => h("option", { value: i.key, selected: i.key === itemValue }, `${itemIcon(i.key)} ${itemName(i.key, t)}`)),
      );
      itemSelect.value = items.length === 1 ? items[0].key : itemValue;
      itemValue = itemSelect.value;
    }
    const keys = visibleMetrics();
    fields.replaceChildren(...keys.map(field), ...(keys.includes("temperature") ? [siteField, h("p", { class: "hint wide" }, t("tempNote"))] : []));
    // The help of a single value is shown right away; it explains how and where to measure.
    const single = keys.length === 1 || itemValue === "blood_pressure" ? keys[0] : null;
    helpKey = null;
    helpHost.replaceChildren();
    if (single && !entry) toggleHelp(single);
    error.textContent = "";
  };
  groupSelect.addEventListener("change", () => {
    groupValue = groupSelect.value;
    itemValue = ALL;
    rebuild();
  });
  itemSelect.addEventListener("change", () => {
    itemValue = itemSelect.value;
    rebuild();
  });
  rebuild();

  const title = groupValue !== ENTRY && itemValue !== ALL ? t("valueDialogTitle", { name: itemName(itemValue, t), person: person.name }) : `${entry ? t("editEntry") : t("newEntry")} – ${person.name}`;
  const form = h(
    "form",
    { method: "dialog" },
    h("header", {}, title),
    h(
      "div",
      { class: "body" },
      h("div", { class: "form-grid" }, h("label", { class: "field" }, t("measureCategory"), groupSelect), itemField),
      fields,
      helpHost,
      h("div", { class: "form-grid" }, h("label", { class: "field" }, t("date"), dateInput), h("label", { class: "field" }, t("time"), timeInput)),
      h("label", { class: "field" }, t("note"), noteInput),
      error,
    ),
  );
  const dialog = modal(host, form, t, () => {
    // Values of the edited entry that are not shown stay as they are; a shown field that is emptied removes its value.
    const values = { ...(entry?.values || {}) };
    const keys = visibleMetrics();
    let typed = 0;
    for (const key of keys) {
      const raw = inputs[key]?.value.trim() ?? "";
      if (!raw) {
        delete values[key];
        continue;
      }
      typed += 1;
      if (METRIC_BY_KEY[key].kind === "number") {
        const number = parseNumberInput(raw);
        if (number === null || !NUMERIC_METRICS.includes(key)) {
          error.textContent = `${t(`metric_${key}`)}: ?`;
          return false;
        }
        values[key] = number;
      } else {
        values[key] = raw;
      }
    }
    if (!Object.keys(values).length || (!entry && !typed)) {
      error.textContent = t("entryNeedsValue");
      return false;
    }
    const time = timeInput.value || "";
    // A new measurement at the same date and time as an existing one is added to it (for example weight and height).
    const same = entry ? null : entries.find((e) => e.date === dateInput.value && (e.time || "") === time);
    const target = entry || same;
    const merged = same ? { ...same.values, ...values } : values;
    const site = keys.includes("temperature") && merged.temperature !== undefined ? siteInput.value || target?.temperature_site || "" : target?.temperature_site || "";
    onSave({
          ...(target ? { id: target.id } : {}),
          date: dateInput.value,
          ...(time ? { time } : {}),
          values: merged,
          note: noteInput.value.trim() || (same?.note ?? ""),
          ...(site && merged.temperature !== undefined ? { temperature_site: site } : {}),
    });
    return true;
  });
  dialog.showModal();
  const first = fields.querySelector("input");
  if (first && !entry) first.focus();
}
