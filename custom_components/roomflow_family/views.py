"""Derived data for the sensors and the panel: ages, percentiles, latest values, pregnancy (no HA imports)."""

from __future__ import annotations

from datetime import date, datetime
from typing import Any

from .const import METRIC_ORDER, NUMERIC_METRICS, PERCENTILE_METRICS
from .assessment import temperature_status
from .growth import age_in_months, age_parts, assess, supports_percentiles
from .diary import diary_view, snapshot_events
from .model import entries_of, events_of, person_status
from .pregnancy import compute_pregnancy, fetal_series, mother_series
from .reminders import reminder_status
from .texts import age_text, fruit_name
from .who_data import MAX_MONTH


def enrich_entries(person: dict[str, Any], entries: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Entries with the age at measurement and WHO percentiles where a reference exists."""
    birth = date.fromisoformat(person["birth_date"]) if person["birth_date"] else None
    enriched: list[dict[str, Any]] = []
    for entry in entries:
        item = dict(entry)
        age_days: int | None = None
        if birth is not None:
            months = age_in_months(birth, date.fromisoformat(entry["date"]))
            item["age_months"] = round(months, 3)
            age_days = (date.fromisoformat(entry["date"]) - birth).days
            if supports_percentiles(person["sex"]):
                percentiles = {}
                for metric, value in entry["values"].items():
                    result = assess(metric, person["sex"], months, value) if metric in NUMERIC_METRICS else None
                    if result is not None:
                        percentiles[metric] = result
                if percentiles:
                    item["percentiles"] = percentiles
        if "temperature" in entry["values"]:
            item["temperature_status"] = temperature_status(entry["values"]["temperature"], age_days, entry.get("temperature_site"))
        enriched.append(item)
    return enriched


def latest_values(entries: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """Latest value per metric with its date, the value before it, the change and the percentile."""
    latest: dict[str, dict[str, Any]] = {}
    for entry in entries:  # sorted by date and time, so later entries overwrite earlier ones
        for metric, value in entry["values"].items():
            previous = latest.get(metric)
            info: dict[str, Any] = {
                "value": value,
                "date": entry["date"],
                "time": entry.get("time"),
                "entry_id": entry["id"],
                "previous": previous["value"] if previous else None,
                "previous_date": previous["date"] if previous else None,
                "previous_percentile": previous.get("percentile") if previous else None,
                "change": None,
            }
            if previous and metric in NUMERIC_METRICS:
                info["change"] = round(value - previous["value"], 2)
            percentile = entry.get("percentiles", {}).get(metric)
            if percentile:
                info["percentile"] = percentile["percentile"]
                info["z"] = percentile["z"]
            if metric == "temperature" and "temperature_status" in entry:
                info.update(entry["temperature_status"])
            latest[metric] = info
    return dict(sorted(latest.items(), key=lambda item: METRIC_ORDER.index(item[0])))


def build_person_view(
    data: dict[str, Any], person: dict[str, Any], today: date, language: str, now: datetime | None = None
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """Everything derived for one person on `today`, together with the person's enriched entries."""
    status = person_status(person, today)
    entries = enrich_entries(person, entries_of(data, person["id"]))
    view: dict[str, Any] = {
        **person,
        "status": status,
        "age": None,
        "age_text": None,
        "latest": latest_values(entries),
        "pregnancy": None,
        "diary": None,
        "has_percentiles": False,
        "percentile_metrics": [
            metric
            for metric in PERCENTILE_METRICS
            if any(metric in entry.get("percentiles", {}) for entry in entries)
        ],
    }
    if status == "born":
        age_days = (today - date.fromisoformat(person["birth_date"])).days if person["birth_date"] else None
        view["diary"] = diary_view(events_of(data, person["id"]), today, now, age_days)
    if status == "born" and person["birth_date"]:
        birth = date.fromisoformat(person["birth_date"])
        # The growth chart is offered while the child is within the WHO tables or has percentiles from earlier entries.
        view["has_percentiles"] = supports_percentiles(person["sex"]) and (
            age_in_months(birth, today) <= MAX_MONTH or any("percentiles" in entry for entry in entries)
        )
        years, months, days = age_parts(birth, today)
        view["age"] = {
            "years": years,
            "months": months,
            "days": days,
            "total_days": (today - birth).days,
            "months_float": round(age_in_months(birth, today), 3),
        }
        view["age_text"] = age_text(years, months, days, language)
    if status == "unborn" and person["due_date"]:
        due = date.fromisoformat(person["due_date"])
        pregnancy = compute_pregnancy(due, today)
        pregnancy["fruit_name"] = fruit_name(pregnancy["fruit"], language)
        mother = next((p for p in data["people"] if p["id"] == person["mother_id"]), None)
        pregnancy["mother_id"] = mother["id"] if mother else None
        pregnancy["mother"] = mother_series(entries_of(data, mother["id"]), due) if mother else None
        pregnancy["fetal"] = fetal_series(entries, due)
        view["pregnancy"] = pregnancy
    return view, entries


def build_snapshot(data: dict[str, Any], today: date, language: str, now: datetime | None = None) -> dict[str, Any]:
    """The complete state shown in the panel and the dashboard card."""
    people = []
    entries: dict[str, list[dict[str, Any]]] = {}
    diary: dict[str, list[dict[str, Any]]] = {}
    for person in data["people"]:
        view, person_entries = build_person_view(data, person, today, language, now)
        entries[person["id"]] = person_entries
        diary[person["id"]] = snapshot_events(events_of(data, person["id"]), today)
        people.append(view)
    return {
        "today": today.isoformat(),
        "language": language,
        "people": people,
        "entries": entries,
        "diary": diary,
        "medicines": data.get("medicines", []),
        "reminders": [
            {**reminder, "status": reminder_status(reminder, data["diary"].get(reminder["person_id"], []), now or datetime.combine(today, datetime.min.time()))}
            for reminder in data.get("reminders", [])
        ],
    }
