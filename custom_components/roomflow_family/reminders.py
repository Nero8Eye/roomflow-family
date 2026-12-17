"""Reminders: when the next one is due (free of Home Assistant imports).

Two modes: "interval" is due a number of hours after the last diary entry of its type (for example feeding every
3 hours), "daily" at a fixed time unless an entry of its type was already made that day (for example vitamin D at 09:00).
"""

from __future__ import annotations

from datetime import datetime, time, timedelta
from typing import Any

MODES = ("interval", "daily")
INTERVAL_HOURS = (0.25, 48.0)


def _last_of(events: list[dict[str, Any]], kind: str) -> datetime | None:
    times = [datetime.fromisoformat(e["time"]) for e in events if e["type"] == kind]
    return max(times) if times else None


def reminder_status(reminder: dict[str, Any], events: list[dict[str, Any]], now: datetime) -> dict[str, Any]:
    """{"due": "YYYY-MM-DDTHH:MM" or None, "last": the last entry of its type or None, "overdue": bool}."""
    last = _last_of(events, reminder["type"])
    if reminder["mode"] == "interval":
        # Without any entry yet the reminder is due right away.
        due = last + timedelta(hours=reminder["hours"]) if last else now
    else:
        hour, minute = (int(part) for part in reminder["time"].split(":"))
        due = datetime.combine(now.date(), time(hour, minute))
        if last and last.date() == now.date():
            due += timedelta(days=1)
    return {
        "due": due.strftime("%Y-%m-%dT%H:%M"),
        "last": last.strftime("%Y-%m-%dT%H:%M") if last else None,
        "overdue": bool(reminder["enabled"]) and now >= due,
    }
