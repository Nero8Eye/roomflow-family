"""Validation and editing of the stored family data (free of Home Assistant imports).

The stored data looks like this:

    {
        "people": [{"id", "name", "sex", "birth_date", "due_date", "mother_id", "user_id", "color", "sensors"}],
        "entries": {"<person id>": [{"id", "date", "time" (optional HH:MM), "values": {"<metric>": number or text}, "note"}]},
        "diary": {"<person id>": [event of the baby diary, see diary.py]},
    }

All edit functions return a new, validated data dict and leave their input untouched.
"""

from __future__ import annotations

import copy
import re
import uuid
from datetime import date
from typing import Any

from .const import (
    DEFAULT_COLORS,
    MAX_ENTRIES_PER_PERSON,
    MAX_NAME_LENGTH,
    MAX_NOTE_LENGTH,
    MAX_PEOPLE,
    NUMERIC_METRICS,
    SEX_UNKNOWN,
    SEXES,
    TEMPERATURE_SITES,
    TEXT_METRICS,
)
from .reminders import INTERVAL_HOURS as REMINDER_HOURS, MODES as REMINDER_MODES
from .diary import (
    EVENT_TYPES,
    INTERVAL_HOURS,
    MAX_EVENTS_PER_PERSON,
    MAX_PER_DAY,
    MEDICATION_KINDS,
    DiaryError,
    normalize_event,
    sort_events,
)

_ID_PATTERN = re.compile(r"^[a-z0-9_-]{1,32}$")
_TIME_PATTERN = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
_COLOR_PATTERN = re.compile(r"^#[0-9a-fA-F]{6}$")


class ConfigError(ValueError):
    """Raised when submitted data is invalid."""


def _diary_event(raw: Any) -> dict[str, Any]:
    try:
        return normalize_event(raw)
    except DiaryError as err:
        raise ConfigError(str(err)) from err


def new_id() -> str:
    return uuid.uuid4().hex[:8]


MAX_MEDICINES = 100
MAX_REMINDERS = 50
# A person photo is a small JPEG or PNG data URL, scaled down in the browser before it is saved.
MAX_PHOTO_LENGTH = 150_000


def empty_data() -> dict[str, Any]:
    return {"people": [], "entries": {}, "diary": {}, "medicines": [], "reminders": []}


def _optional_number(value: Any, field: str, low: float, high: float) -> float | None:
    if value in (None, ""):
        return None
    try:
        number = float(str(value).replace(",", "."))
    except ValueError as err:
        raise ConfigError(f"{field} must be a number") from err
    if not low <= number <= high:
        raise ConfigError(f"{field} must be between {low:g} and {high:g}")
    return number


def normalize_medicine(raw: Any) -> dict[str, Any]:
    """Validate one medicine of the family's medicine cabinet: name, kind, usual dose and the dosing rules the user enters."""
    if not isinstance(raw, dict):
        raise ConfigError("medicine must be an object")
    medicine_id = raw.get("id")
    if not isinstance(medicine_id, str) or not _ID_PATTERN.match(medicine_id):
        medicine_id = new_id()
    kind = raw.get("kind") or "medicine"
    if kind not in MEDICATION_KINDS:
        raise ConfigError("unknown kind of medicine")
    medicine: dict[str, Any] = {
        "id": medicine_id,
        "name": _text(raw.get("name"), "name", 40, required=True),
        "kind": kind,
        "dose": _text(raw.get("dose"), "dose", 40),
    }
    interval = _optional_number(raw.get("interval_h"), "interval_h", *INTERVAL_HOURS)
    if interval is not None:
        medicine["interval_h"] = round(interval, 2)
    limit = _optional_number(raw.get("max_per_day"), "max_per_day", *MAX_PER_DAY)
    if limit is not None:
        medicine["max_per_day"] = int(limit)
    return medicine


def parse_date(value: Any, field: str, required: bool = False) -> date | None:
    """Parse an ISO date (YYYY-MM-DD); None for an empty optional value."""
    if value is None or value == "":
        if required:
            raise ConfigError(f"{field} is required")
        return None
    if isinstance(value, date):
        return value
    try:
        return date.fromisoformat(str(value))
    except ValueError as err:
        raise ConfigError(f"{field} is not a valid date") from err


def _text(value: Any, field: str, max_length: int, required: bool = False) -> str:
    text = "" if value is None else str(value).strip()
    if required and not text:
        raise ConfigError(f"{field} is required")
    if len(text) > max_length:
        raise ConfigError(f"{field} is longer than {max_length} characters")
    return text


def normalize_person(raw: Any, index: int = 0) -> dict[str, Any]:
    """Validate one person; `index` selects the default colour."""
    if not isinstance(raw, dict):
        raise ConfigError("person must be an object")
    person_id = raw.get("id")
    if not isinstance(person_id, str) or not _ID_PATTERN.match(person_id):
        person_id = new_id()
    sex = raw.get("sex", SEX_UNKNOWN)
    if sex not in SEXES:
        raise ConfigError("sex must be female, male or unknown")
    birth = parse_date(raw.get("birth_date"), "birth_date")
    due = parse_date(raw.get("due_date"), "due_date")
    color = raw.get("color")
    if not isinstance(color, str) or not _COLOR_PATTERN.match(color):
        color = DEFAULT_COLORS[index % len(DEFAULT_COLORS)]
    mother_id = raw.get("mother_id") or None
    user_id = raw.get("user_id") or None
    return {
        "id": person_id,
        "name": _text(raw.get("name"), "name", MAX_NAME_LENGTH, required=True),
        "sex": sex,
        "birth_date": birth.isoformat() if birth else None,
        "due_date": due.isoformat() if due else None,
        "mother_id": str(mother_id) if mother_id else None,
        "user_id": _text(user_id, "user_id", 64) or None,
        "color": color.lower(),
        "sensors": bool(raw.get("sensors", True)),
        "photo": _photo(raw.get("photo")),
    }


def _photo(value: Any) -> str | None:
    if not value:
        return None
    if not isinstance(value, str) or not value.startswith(("data:image/jpeg;base64,", "data:image/png;base64,", "data:image/webp;base64,")):
        raise ConfigError("photo must be a JPEG, PNG or WebP data URL")
    if len(value) > MAX_PHOTO_LENGTH:
        raise ConfigError("photo is too large")
    return value


def normalize_reminder(raw: Any, person_ids: set[str] | None = None) -> dict[str, Any]:
    """Validate one reminder: a diary type, interval in hours after its last entry or a daily time."""
    if not isinstance(raw, dict):
        raise ConfigError("reminder must be an object")
    reminder_id = raw.get("id")
    if not isinstance(reminder_id, str) or not _ID_PATTERN.match(reminder_id):
        reminder_id = new_id()
    person_id = raw.get("person_id")
    if not isinstance(person_id, str) or (person_ids is not None and person_id not in person_ids):
        raise ConfigError("unknown person")
    kind = raw.get("type")
    if kind not in EVENT_TYPES:
        raise ConfigError("unknown diary type")
    mode = raw.get("mode")
    if mode not in REMINDER_MODES:
        raise ConfigError("mode must be interval or daily")
    reminder: dict[str, Any] = {
        "id": reminder_id,
        "person_id": person_id,
        "type": kind,
        "title": _text(raw.get("title"), "title", 40, required=True),
        "mode": mode,
        "enabled": bool(raw.get("enabled", True)),
    }
    if mode == "interval":
        hours = _optional_number(raw.get("hours"), "hours", *REMINDER_HOURS)
        if hours is None:
            raise ConfigError("hours are required")
        reminder["hours"] = round(hours, 2)
    else:
        clock = raw.get("time")
        if not isinstance(clock, str) or not _TIME_PATTERN.match(clock[:5]):
            raise ConfigError("time must be HH:MM")
        reminder["time"] = clock[:5]
    return reminder


def normalize_values(raw: Any) -> dict[str, Any]:
    """Validate the measured values of an entry; empty values are dropped."""
    if not isinstance(raw, dict):
        raise ConfigError("values must be an object")
    values: dict[str, Any] = {}
    for key, value in raw.items():
        if value is None or value == "":
            continue
        if key in NUMERIC_METRICS:
            try:
                number = float(str(value).replace(",", "."))
            except ValueError as err:
                raise ConfigError(f"{key} must be a number") from err
            low, high = NUMERIC_METRICS[key]
            if not low <= number <= high:
                raise ConfigError(f"{key} must be between {low:g} and {high:g}")
            values[key] = round(number, 2)
        elif key in TEXT_METRICS:
            text = _text(value, key, TEXT_METRICS[key])
            if text:
                values[key] = text
        else:
            raise ConfigError(f"unknown measurement {key}")
    return values


def parse_time(value: Any) -> str | None:
    """Parse a clock time (HH:MM, seconds are dropped); None for an empty value."""
    if value in (None, ""):
        return None
    text = str(value)[:5]
    if not _TIME_PATTERN.match(text):
        raise ConfigError("time must be HH:MM")
    return text


def normalize_entry(raw: Any) -> dict[str, Any]:
    """Validate one entry (a measurement session at one time, or on one day when no time is known)."""
    if not isinstance(raw, dict):
        raise ConfigError("entry must be an object")
    entry_id = raw.get("id")
    if not isinstance(entry_id, str) or not _ID_PATTERN.match(entry_id):
        entry_id = new_id()
    moment = parse_date(raw.get("date"), "date", required=True)
    assert moment is not None
    values = normalize_values(raw.get("values", {}))
    if not values:
        raise ConfigError("an entry needs at least one value")
    entry = {
        "id": entry_id,
        "date": moment.isoformat(),
        "values": values,
        "note": _text(raw.get("note"), "note", MAX_NOTE_LENGTH),
    }
    clock = parse_time(raw.get("time"))
    if clock:
        entry["time"] = clock
    site = raw.get("temperature_site")
    if site not in (None, ""):
        if site not in TEMPERATURE_SITES:
            raise ConfigError("unknown measuring site for the temperature")
        if "temperature" in values:
            entry["temperature_site"] = site
    return entry


def _sorted_entries(entries: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return sorted(entries, key=lambda e: (e["date"], e.get("time", ""), e["id"]))


def normalize_data(raw: Any, strict: bool = True) -> dict[str, Any]:
    """Validate the complete data; with strict=False invalid people and entries are skipped instead."""
    if raw is None:
        return empty_data()
    if not isinstance(raw, dict):
        raise ConfigError("data must be an object")

    people: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    seen_names: set[str] = set()
    for index, item in enumerate(raw.get("people") or []):
        try:
            person = normalize_person(item, index)
        except ConfigError:
            if strict:
                raise
            continue
        if person["id"] in seen_ids:
            person["id"] = new_id()
        if person["name"].casefold() in seen_names:
            if strict:
                raise ConfigError(f"the name {person['name']} is used twice")
            continue
        seen_ids.add(person["id"])
        seen_names.add(person["name"].casefold())
        people.append(person)
    if len(people) > MAX_PEOPLE:
        raise ConfigError(f"at most {MAX_PEOPLE} people are supported")
    for person in people:
        if person["mother_id"] not in seen_ids or person["mother_id"] == person["id"]:
            person["mother_id"] = None

    entries: dict[str, list[dict[str, Any]]] = {}
    raw_entries = raw.get("entries") or {}
    if not isinstance(raw_entries, dict):
        raise ConfigError("entries must be an object")
    for person_id, items in raw_entries.items():
        if person_id not in seen_ids:
            continue
        cleaned: list[dict[str, Any]] = []
        used: set[str] = set()
        for item in items or []:
            try:
                entry = normalize_entry(item)
            except ConfigError:
                if strict:
                    raise
                continue
            if entry["id"] in used:
                entry["id"] = new_id()
            used.add(entry["id"])
            cleaned.append(entry)
        if len(cleaned) > MAX_ENTRIES_PER_PERSON:
            raise ConfigError(f"at most {MAX_ENTRIES_PER_PERSON} entries per person are supported")
        entries[person_id] = _sorted_entries(cleaned)

    diary: dict[str, list[dict[str, Any]]] = {}
    raw_diary = raw.get("diary") or {}
    if not isinstance(raw_diary, dict):
        raise ConfigError("diary must be an object")
    for person_id, items in raw_diary.items():
        if person_id not in seen_ids:
            continue
        events: list[dict[str, Any]] = []
        used = set()
        for item in items or []:
            try:
                event = _diary_event(item)
            except ConfigError:
                if strict:
                    raise
                continue
            if event["id"] in used:
                event["id"] = new_id()
            used.add(event["id"])
            events.append(event)
        if len(events) > MAX_EVENTS_PER_PERSON:
            raise ConfigError(f"at most {MAX_EVENTS_PER_PERSON} diary events per person are supported")
        diary[person_id] = sort_events(events)

    medicines: list[dict[str, Any]] = []
    used = set()
    for item in raw.get("medicines") or []:
        try:
            medicine = normalize_medicine(item)
        except ConfigError:
            if strict:
                raise
            continue
        if medicine["id"] in used:
            medicine["id"] = new_id()
        used.add(medicine["id"])
        medicines.append(medicine)
    if len(medicines) > MAX_MEDICINES:
        raise ConfigError(f"at most {MAX_MEDICINES} medicines are supported")
    medicines.sort(key=lambda item: item["name"].casefold())
    ids = {person["id"] for person in people}
    reminders: list[dict[str, Any]] = []
    for item in raw.get("reminders") or []:
        # Reminders of a deleted person go with it.
        if isinstance(item, dict) and item.get("person_id") not in ids:
            continue
        try:
            reminders.append(normalize_reminder(item, ids))
        except ConfigError:
            if strict:
                raise
    if len(reminders) > MAX_REMINDERS:
        raise ConfigError(f"at most {MAX_REMINDERS} reminders are supported")
    return {"people": people, "entries": entries, "diary": diary, "medicines": medicines, "reminders": reminders}


def upsert_medicine(data: dict[str, Any], raw: Any) -> tuple[dict[str, Any], dict[str, Any]]:
    """Add a medicine to the medicine cabinet or replace the one with the same id."""
    result = copy.deepcopy(data)
    medicine = normalize_medicine(raw)
    items = result.setdefault("medicines", [])
    for index, existing in enumerate(items):
        if existing["id"] == medicine["id"]:
            items[index] = medicine
            break
    else:
        items.append(medicine)
    return normalize_data(result), medicine


def upsert_reminder(data: dict[str, Any], raw: Any) -> tuple[dict[str, Any], dict[str, Any]]:
    """Add a reminder or replace the one with the same id."""
    result = copy.deepcopy(data)
    reminder = normalize_reminder(raw, {person["id"] for person in result["people"]})
    items = result.setdefault("reminders", [])
    for index, existing in enumerate(items):
        if existing["id"] == reminder["id"]:
            items[index] = reminder
            break
    else:
        items.append(reminder)
    return normalize_data(result), reminder


def delete_reminder(data: dict[str, Any], reminder_id: str) -> dict[str, Any]:
    result = copy.deepcopy(data)
    result["reminders"] = [r for r in result.get("reminders", []) if r["id"] != reminder_id]
    return normalize_data(result)


def delete_medicine(data: dict[str, Any], medicine_id: str) -> dict[str, Any]:
    result = copy.deepcopy(data)
    result["medicines"] = [m for m in result.get("medicines", []) if m["id"] != medicine_id]
    return normalize_data(result)


def find_person(data: dict[str, Any], ref: str) -> dict[str, Any] | None:
    """Look a person up by id or, case-insensitively, by name."""
    wanted = str(ref).strip().casefold()
    for person in data["people"]:
        if person["id"].casefold() == wanted or person["name"].casefold() == wanted:
            return person
    return None


def upsert_person(data: dict[str, Any], raw: Any) -> tuple[dict[str, Any], dict[str, Any]]:
    """Add a person or replace the one with the same id."""
    result = copy.deepcopy(data)
    existing_ids = [p["id"] for p in result["people"]]
    raw_id = raw.get("id") if isinstance(raw, dict) else None
    index = existing_ids.index(raw_id) if raw_id in existing_ids else len(existing_ids)
    person = normalize_person(raw, index)
    for other in result["people"]:
        if other["id"] != person["id"] and other["name"].casefold() == person["name"].casefold():
            raise ConfigError(f"the name {person['name']} is already used")
    if person["id"] in existing_ids:
        result["people"][existing_ids.index(person["id"])] = person
    else:
        if len(result["people"]) >= MAX_PEOPLE:
            raise ConfigError(f"at most {MAX_PEOPLE} people are supported")
        result["people"].append(person)
        result["entries"].setdefault(person["id"], [])
    cleaned = normalize_data(result)
    return cleaned, next(p for p in cleaned["people"] if p["id"] == person["id"])


def delete_person(data: dict[str, Any], person_id: str) -> dict[str, Any]:
    """Remove a person with all their entries; links to them as mother are cleared."""
    result = copy.deepcopy(data)
    result["people"] = [p for p in result["people"] if p["id"] != person_id]
    result["entries"].pop(person_id, None)
    result.setdefault("diary", {}).pop(person_id, None)
    return normalize_data(result)


def upsert_entry(data: dict[str, Any], person_id: str, raw: Any) -> tuple[dict[str, Any], dict[str, Any]]:
    """Add an entry to a person or replace the one with the same id."""
    if not any(p["id"] == person_id for p in data["people"]):
        raise ConfigError("unknown person")
    result = copy.deepcopy(data)
    entry = normalize_entry(raw)
    entries = result["entries"].setdefault(person_id, [])
    for index, existing in enumerate(entries):
        if existing["id"] == entry["id"]:
            entries[index] = entry
            break
    else:
        entries.append(entry)
    return normalize_data(result), entry


def delete_entry(data: dict[str, Any], person_id: str, entry_id: str) -> dict[str, Any]:
    result = copy.deepcopy(data)
    entries = result["entries"].get(person_id, [])
    result["entries"][person_id] = [e for e in entries if e["id"] != entry_id]
    return normalize_data(result)


def upsert_event(data: dict[str, Any], person_id: str, raw: Any) -> tuple[dict[str, Any], dict[str, Any]]:
    """Add a diary event to a person or replace the one with the same id."""
    if not any(p["id"] == person_id for p in data["people"]):
        raise ConfigError("unknown person")
    result = copy.deepcopy(data)
    event = _diary_event(raw)
    events = result.setdefault("diary", {}).setdefault(person_id, [])
    for index, existing in enumerate(events):
        if existing["id"] == event["id"]:
            events[index] = event
            break
    else:
        events.append(event)
    return normalize_data(result), event


def delete_event(data: dict[str, Any], person_id: str, event_id: str) -> dict[str, Any]:
    result = copy.deepcopy(data)
    events = result.setdefault("diary", {}).get(person_id, [])
    result["diary"][person_id] = [e for e in events if e["id"] != event_id]
    return normalize_data(result)


def events_of(data: dict[str, Any], person_id: str) -> list[dict[str, Any]]:
    return data.get("diary", {}).get(person_id, [])


def entries_of(data: dict[str, Any], person_id: str) -> list[dict[str, Any]]:
    return data["entries"].get(person_id, [])


def person_status(person: dict[str, Any], today: date) -> str:
    """'unborn' while only a due date (or a birth date in the future) is known, otherwise 'born'."""
    birth = person["birth_date"]
    if birth is None:
        return "unborn" if person["due_date"] else "born"
    return "unborn" if date.fromisoformat(birth) > today else "born"
