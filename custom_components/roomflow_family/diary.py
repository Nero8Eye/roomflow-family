"""Baby diary: feedings, diapers, sleep, bilirubin and other events (free of Home Assistant imports).

An event looks like {"id", "type", "time": "YYYY-MM-DDTHH:MM" (local time), "note", ...fields of its type}.
"""

from __future__ import annotations

import re
import uuid
from datetime import date, datetime, time, timedelta
from typing import Any

from .sleep import sleep_view

EVENT_TYPES = (
    "feeding", "diaper", "sleep", "bilirubin", "medication", "activity", "pumping", "symptom", "doctor", "tooth", "other",
)
FEEDING_KINDS = ("breast", "bottle", "solid")
SIDES = ("left", "right", "both")
MEDICATION_KINDS = ("medicine", "vitamin", "vaccination")
ACTIVITY_KINDS = ("bath", "walk", "tummy", "play", "massage")
SYMPTOM_KINDS = ("cough", "cold", "vomiting", "diarrhea", "rash", "teething", "pain", "other")
SEVERITIES = ("mild", "moderate", "severe")
DOCTOR_KINDS = ("checkup", "illness", "vaccination", "emergency", "other")
REACTIONS = ("none", "rash", "vomiting", "diarrhea", "other")
# Milk teeth in FDI numbering: upper right 51-55, upper left 61-65, lower left 71-75, lower right 81-85.
MILK_TEETH = tuple(quadrant * 10 + number for quadrant in (5, 6, 7, 8) for number in range(1, 6))
STOOL_COLORS = ("yellow", "green", "brown", "black", "red", "pale")
# Bilirubin is reported in micromole per litre in Switzerland and in milligram per decilitre elsewhere.
BILIRUBIN_UNITS: dict[str, tuple[float, float]] = {"umol": (0.0, 700.0), "mgdl": (0.0, 40.0)}

MAX_EVENTS_PER_PERSON = 8000
MAX_LABEL_LENGTH = 40
MAX_ACTIVITY_MINUTES = 600
MAX_NOTE_LENGTH = 200
MAX_AMOUNT_ML = 500
MAX_FEEDING_MINUTES = 240
# Limits of the dosing rules a user enters for a medicine (minimum hours between doses, doses per 24 hours).
INTERVAL_HOURS = (0.5, 72.0)
MAX_PER_DAY = (1, 24)
MAX_SLEEP_HOURS = 24
# The panel receives the events of this many days (plus all bilirubin values).
SNAPSHOT_DAYS = 60
SUMMARY_DAYS = 14

_ID_PATTERN = re.compile(r"^[a-z0-9_-]{1,32}$")


class DiaryError(ValueError):
    """Raised when a diary event is invalid."""


def parse_time(value: Any, field: str = "time", required: bool = True) -> datetime | None:
    """Parse a local date and time; a time zone is dropped and seconds are cut off."""
    if value is None or value == "":
        if required:
            raise DiaryError(f"{field} is required")
        return None
    if isinstance(value, datetime):
        moment = value
    else:
        try:
            moment = datetime.fromisoformat(str(value))
        except ValueError as err:
            raise DiaryError(f"{field} is not a valid date and time") from err
    return moment.replace(tzinfo=None, second=0, microsecond=0)


def _iso(moment: datetime) -> str:
    return moment.strftime("%Y-%m-%dT%H:%M")


def _number(value: Any, field: str, low: float, high: float) -> float:
    try:
        number = float(str(value).replace(",", "."))
    except ValueError as err:
        raise DiaryError(f"{field} must be a number") from err
    if not low <= number <= high:
        raise DiaryError(f"{field} must be between {low:g} and {high:g}")
    return round(number, 2)


def _text(value: Any, field: str, max_length: int) -> str:
    text = "" if value is None else str(value).strip()
    if len(text) > max_length:
        raise DiaryError(f"{field} is longer than {max_length} characters")
    return text


def _choice(value: Any, field: str, options: tuple[str, ...]) -> str:
    if value not in options:
        raise DiaryError(f"{field} must be one of {', '.join(options)}")
    return str(value)


def _flag(value: Any) -> bool:
    return value is True or str(value).lower() in ("true", "1", "yes")


def _timer_fields(raw: dict[str, Any], start: datetime, event: dict[str, Any]) -> None:
    """Breastfeeding and pumping can run as a timer: "running" until they get an end, which also gives the duration."""
    end = parse_time(raw.get("end"), "end", required=False)
    if end is not None:
        if end < start:
            raise DiaryError("the end must follow the start")
        # A timer that was forgotten is cut at the longest plausible duration.
        end = min(end, start + timedelta(minutes=MAX_FEEDING_MINUTES))
        event["end"] = _iso(end)
        if "duration_min" not in event:
            event["duration_min"] = max(1, round((end - start).total_seconds() / 60))
    elif _flag(raw.get("running")):
        event["running"] = True


def normalize_event(raw: Any) -> dict[str, Any]:
    """Validate one event and keep only the fields of its type."""
    if not isinstance(raw, dict):
        raise DiaryError("event must be an object")
    event_id = raw.get("id")
    if not isinstance(event_id, str) or not _ID_PATTERN.match(event_id):
        event_id = uuid.uuid4().hex[:8]
    kind = raw.get("type")
    if kind not in EVENT_TYPES:
        raise DiaryError("unknown event type")
    start = parse_time(raw.get("time"))
    assert start is not None
    event: dict[str, Any] = {"id": event_id, "type": kind, "time": _iso(start)}

    if kind == "feeding":
        feeding = raw.get("kind")
        if feeding not in FEEDING_KINDS:
            raise DiaryError("kind must be breast, bottle or solid")
        event["kind"] = feeding
        if raw.get("amount_ml") not in (None, ""):
            event["amount_ml"] = _number(raw["amount_ml"], "amount_ml", 1, MAX_AMOUNT_ML)
        if raw.get("duration_min") not in (None, ""):
            event["duration_min"] = _number(raw["duration_min"], "duration_min", 1, MAX_FEEDING_MINUTES)
        if feeding == "breast" and raw.get("side") not in (None, ""):
            event["side"] = _choice(raw["side"], "side", SIDES)
        if feeding == "breast":
            _timer_fields(raw, start, event)
        if feeding == "solid":
            food = _text(raw.get("food"), "food", MAX_LABEL_LENGTH)
            if food:
                event["food"] = food
            if raw.get("reaction") not in (None, ""):
                event["reaction"] = _choice(raw["reaction"], "reaction", REACTIONS)
    elif kind == "pumping":
        if raw.get("amount_ml") not in (None, ""):
            event["amount_ml"] = _number(raw["amount_ml"], "amount_ml", 1, MAX_AMOUNT_ML)
        if raw.get("duration_min") not in (None, ""):
            event["duration_min"] = _number(raw["duration_min"], "duration_min", 1, MAX_FEEDING_MINUTES)
        if raw.get("side") not in (None, ""):
            event["side"] = _choice(raw["side"], "side", SIDES)
        _timer_fields(raw, start, event)
    elif kind == "symptom":
        event["kind"] = _choice(raw.get("kind"), "kind", SYMPTOM_KINDS)
        if raw.get("severity") not in (None, ""):
            event["severity"] = _choice(raw["severity"], "severity", SEVERITIES)
        label = _text(raw.get("label"), "label", MAX_LABEL_LENGTH)
        if label:
            event["label"] = label
    elif kind == "doctor":
        event["kind"] = _choice(raw.get("kind"), "kind", DOCTOR_KINDS)
        label = _text(raw.get("label"), "label", MAX_LABEL_LENGTH)
        if label:
            event["label"] = label
    elif kind == "tooth":
        try:
            tooth = int(raw.get("tooth"))
        except (TypeError, ValueError) as err:
            raise DiaryError("tooth must be a milk tooth number (51-85)") from err
        if tooth not in MILK_TEETH:
            raise DiaryError("tooth must be a milk tooth number (51-85)")
        event["tooth"] = tooth
    elif kind == "medication":
        event["kind"] = _choice(raw.get("kind"), "kind", MEDICATION_KINDS)
        label = _text(raw.get("label"), "label", MAX_LABEL_LENGTH)
        if not label:
            raise DiaryError("label is required")
        event["label"] = label
        dose = _text(raw.get("dose"), "dose", MAX_LABEL_LENGTH)
        if dose:
            event["dose"] = dose
        if raw.get("interval_h") not in (None, ""):
            event["interval_h"] = _number(raw["interval_h"], "interval_h", *INTERVAL_HOURS)
        if raw.get("max_per_day") not in (None, ""):
            event["max_per_day"] = int(_number(raw["max_per_day"], "max_per_day", *MAX_PER_DAY))
        medicine_id = raw.get("medicine_id")
        if isinstance(medicine_id, str) and _ID_PATTERN.match(medicine_id):
            event["medicine_id"] = medicine_id
    elif kind == "activity":
        event["kind"] = _choice(raw.get("kind"), "kind", ACTIVITY_KINDS)
        if raw.get("duration_min") not in (None, ""):
            event["duration_min"] = _number(raw["duration_min"], "duration_min", 1, MAX_ACTIVITY_MINUTES)
    elif kind == "diaper":
        # Neither urine nor stool is a change of a dry diaper.
        urine, stool = _flag(raw.get("urine")), _flag(raw.get("stool"))
        event["urine"], event["stool"] = urine, stool
        color = raw.get("stool_color")
        if stool and color not in (None, ""):
            if color not in STOOL_COLORS:
                raise DiaryError("unknown stool colour")
            event["stool_color"] = color
    elif kind == "sleep":
        end = parse_time(raw.get("end"), "end", required=False)
        if end is not None:
            if end < start or end - start > timedelta(hours=MAX_SLEEP_HOURS):
                raise DiaryError(f"the end must follow the start within {MAX_SLEEP_HOURS} hours")
            event["end"] = _iso(end)
    elif kind == "bilirubin":
        unit = raw.get("unit") or "umol"
        if unit not in BILIRUBIN_UNITS:
            raise DiaryError("unit must be umol or mgdl")
        low, high = BILIRUBIN_UNITS[unit]
        event["value"] = _number(raw.get("value"), "value", low, high)
        event["unit"] = unit
    else:
        label = _text(raw.get("label"), "label", MAX_LABEL_LENGTH)
        if not label:
            raise DiaryError("label is required")
        event["label"] = label

    event["note"] = _text(raw.get("note"), "note", MAX_NOTE_LENGTH)
    return event


def sort_events(events: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return sorted(events, key=lambda e: (e["time"], e["id"]))


def sleep_minutes(event: dict[str, Any]) -> int:
    """Length of a finished sleep in minutes (0 while it has no end)."""
    if event["type"] != "sleep" or "end" not in event:
        return 0
    return int((datetime.fromisoformat(event["end"]) - datetime.fromisoformat(event["time"])).total_seconds() // 60)


def day_summary(events: list[dict[str, Any]], day: date) -> dict[str, Any]:
    """Counts and totals of the events that started on `day`."""
    prefix = day.isoformat()
    summary = {"date": prefix, "feedings": 0, "milk_ml": 0.0, "wet_diapers": 0, "stools": 0, "sleep_minutes": 0, "pumped_ml": 0.0}
    for event in events:
        if not event["time"].startswith(prefix):
            continue
        if event["type"] == "feeding":
            summary["feedings"] += 1
            summary["milk_ml"] += event.get("amount_ml", 0)
        elif event["type"] == "diaper":
            summary["wet_diapers"] += 1 if event["urine"] else 0
            summary["stools"] += 1 if event["stool"] else 0
        elif event["type"] == "sleep":
            summary["sleep_minutes"] += sleep_minutes(event)
        elif event["type"] == "pumping":
            summary["pumped_ml"] += event.get("amount_ml", 0)
    summary["milk_ml"] = round(summary["milk_ml"], 1)
    summary["pumped_ml"] = round(summary["pumped_ml"], 1)
    return summary


def _timer_info(event: dict[str, Any] | None) -> dict[str, Any] | None:
    return {"id": event["id"], "since": event["time"], "side": event.get("side")} if event else None


def running_timers(events: list[dict[str, Any]]) -> dict[str, dict[str, Any] | None]:
    """The running sleep, breastfeeding and pumping of a person (the newest of each), or None."""
    sleep = [e for e in events if e["type"] == "sleep" and "end" not in e]
    newest = lambda items: max(items, key=lambda e: e["time"]) if items else None  # noqa: E731
    return {
        "sleep": newest(sleep),
        "feeding": newest([e for e in events if e["type"] == "feeding" and e.get("running")]),
        "pumping": newest([e for e in events if e["type"] == "pumping" and e.get("running")]),
    }


def suggested_side(events: list[dict[str, Any]]) -> str:
    """The breast for the next feeding: the other one than last time (left when nothing is known)."""
    last = next((e.get("side") for e in reversed(events) if e["type"] == "feeding" and e.get("side") in ("left", "right")), None)
    return "right" if last == "left" else "left"


def medication_status(events: list[dict[str, Any]], now: datetime) -> list[dict[str, Any]]:
    """The medicines given in the last 24 hours (by name), with the time from which the next dose is allowed.

    Each item: {"label", "kind", "dose", "last", "count_24h", "interval_h", "max_per_day", "next_allowed",
    "allowed_now", "limit_reached"}; the dosing rules come from the latest dose. Vitamins are left out. The rules are the
    ones the user entered; nothing here is a dosing recommendation.
    """
    since = now - timedelta(hours=24)
    by_label: dict[str, list[dict[str, Any]]] = {}
    for event in events:
        if event["type"] != "medication" or event["kind"] == "vitamin":
            continue
        moment = datetime.fromisoformat(event["time"])
        if since < moment <= now:
            by_label.setdefault(event["label"].casefold(), []).append(event)
    status = []
    for doses in by_label.values():
        doses.sort(key=lambda e: e["time"])
        latest = doses[-1]
        last = datetime.fromisoformat(latest["time"])
        interval = latest.get("interval_h")
        limit = latest.get("max_per_day")
        next_allowed = last + timedelta(hours=interval) if interval else None
        limit_reached = bool(limit and len(doses) >= limit)
        if limit_reached:
            # With the daily maximum reached, the next dose is allowed when the oldest dose of the window is 24 hours old.
            oldest = datetime.fromisoformat(doses[-limit]["time"])
            next_allowed = max(next_allowed or oldest, oldest + timedelta(hours=24))
        status.append(
            {
                "label": latest["label"],
                "kind": latest["kind"],
                "dose": latest.get("dose"),
                "last": latest["time"],
                "count_24h": len(doses),
                "interval_h": interval,
                "max_per_day": limit,
                "next_allowed": next_allowed.strftime("%Y-%m-%dT%H:%M") if next_allowed else None,
                "allowed_now": next_allowed is None or next_allowed <= now,
                "limit_reached": limit_reached,
            }
        )
    return sorted(status, key=lambda item: item["next_allowed"] or item["last"])


def diary_view(events: list[dict[str, Any]], today: date, now: datetime | None = None, age_days: int | None = None) -> dict[str, Any]:
    """Today's totals, the recent days (newest first), the last feeding and diaper change and the sleep forecast."""

    def last(kind: str) -> str | None:
        return next((e["time"] for e in reversed(events) if e["type"] == kind), None)

    moment = now or datetime.combine(today, time(12))
    return {
        "count": len(events),
        # Events of baby care; a person with medication only (for example an adult) gets no baby diary sensors.
        "care_count": sum(1 for e in events if e["type"] != "medication"),
        "medication_count": sum(1 for e in events if e["type"] == "medication"),
        "feeding_running": _timer_info(running_timers(events)["feeding"]),
        "pumping_running": _timer_info(running_timers(events)["pumping"]),
        "teeth": {str(e["tooth"]): e["time"][:10] for e in events if e["type"] == "tooth"},
        "suggested_side": suggested_side(events),
        "medication": medication_status(events, moment),
        "today": day_summary(events, today),
        "days": [day_summary(events, today - timedelta(days=offset)) for offset in range(SUMMARY_DAYS)],
        "last_feeding": last("feeding"),
        "last_diaper": last("diaper"),
        "last_side": next((e.get("side") for e in reversed(events) if e["type"] == "feeding" and e.get("side")), None),
        "sleep": sleep_view(events, moment, age_days),
    }


def snapshot_events(events: list[dict[str, Any]], today: date) -> list[dict[str, Any]]:
    """Events for the panel, newest first: the recent days and every bilirubin value."""
    limit = (today - timedelta(days=SNAPSHOT_DAYS)).isoformat()
    shown = [e for e in events if e["time"] >= limit or e["type"] == "bilirubin"]
    return list(reversed(shown))
