"""Sleep guidance, analysis and the forecast of the next sleep (free of Home Assistant imports).

The guideline table holds orientation values for the age of the child as they are commonly given in paediatric
sleep advice. The forecast starts from the guideline and moves towards the child's own wake windows once enough
sleeps have been recorded. It is an aid for planning, not medical advice: every child differs.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta
from statistics import median
from typing import Any

DAYS_PER_MONTH = 30.4375
# Sleeps of this many days are analysed; the forecast needs at least MIN_SAMPLES wake windows of the child.
ANALYSIS_DAYS = 14
STATS_DAYS = 7
MIN_SAMPLES = 3
FULL_WEIGHT_SAMPLES = 10
MAX_OWN_WEIGHT = 0.7
# Own wake windows are only trusted within this factor of the guideline range.
OWN_LOW_FACTOR = 0.75
OWN_HIGH_FACTOR = 1.25
# Gaps outside these limits are not wake windows but missing records or night wakings.
MIN_WAKE_MINUTES = 10
MAX_WAKE_MINUTES = 480
# A sleep counts as night sleep when its midpoint lies between these hours.
NIGHT_FROM_HOUR = 19
NIGHT_UNTIL_HOUR = 6
# Before this hour a forecast sleep is a continuation of the night.
EARLY_MORNING_HOUR = 5
# Hours shifted when a sleep is assigned to a day, so that a night belongs to the evening it started in.
DAY_SHIFT_HOURS = 4
# A forecast sleep this close to the usual bedtime (or later) is bedtime.
BEDTIME_MARGIN_MINUTES = 45
# A forecast is ignored when the last sleep ended longer ago than this.
STALE_HOURS = 18

# (first day, label, wake min, wake max, naps min, naps max, typical nap minutes, total hours min, total hours max)
_GUIDELINES: tuple[tuple[int, str, int, int, int, int, int, int, int], ...] = (
    (0, "newborn", 30, 60, 4, 8, 45, 14, 17),
    (30, "m1_2", 45, 90, 4, 6, 45, 14, 17),
    (91, "m3_4", 75, 120, 3, 5, 60, 12, 16),
    (152, "m5_6", 120, 150, 3, 3, 60, 12, 16),
    (213, "m7_9", 150, 210, 2, 3, 75, 12, 16),
    (305, "m10_13", 180, 240, 2, 2, 75, 11, 15),
    (426, "m14_17", 210, 300, 1, 2, 90, 11, 14),
    (548, "m18_35", 300, 360, 1, 1, 90, 11, 14),
    (1096, "y3_4", 360, 420, 0, 1, 90, 10, 13),
)


def guideline(age_days: int | None) -> dict[str, Any]:
    """The orientation values for a child of this age (a missing age is treated like a newborn)."""
    days = max(age_days or 0, 0)
    row = _GUIDELINES[0]
    for candidate in _GUIDELINES:
        if days >= candidate[0]:
            row = candidate
    _, band, wake_min, wake_max, naps_min, naps_max, nap_minutes, total_min, total_max = row
    return {
        "band": band,
        "wake_min": wake_min,
        "wake_max": wake_max,
        "naps_min": naps_min,
        "naps_max": naps_max,
        "nap_minutes": nap_minutes,
        "total_min_hours": total_min,
        "total_max_hours": total_max,
        "bedtime": "20:00" if days >= 1096 else "19:30",
    }


def _moment(value: str) -> datetime:
    return datetime.fromisoformat(value)


def _iso(moment: datetime) -> str:
    return moment.strftime("%Y-%m-%dT%H:%M")


def is_night(start: datetime, end: datetime) -> bool:
    """A sleep whose midpoint lies in the night counts as night sleep."""
    midpoint = start + (end - start) / 2
    return midpoint.hour >= NIGHT_FROM_HOUR or midpoint.hour < NIGHT_UNTIL_HOUR


def _is_night_start(start: datetime) -> bool:
    return start.hour >= NIGHT_FROM_HOUR or start.hour < NIGHT_UNTIL_HOUR


def _sleep_day(start: datetime) -> date:
    return (start - timedelta(hours=DAY_SHIFT_HOURS)).date()


def _finished(events: list[dict[str, Any]], since: datetime, now: datetime) -> list[tuple[datetime, datetime]]:
    """Finished sleeps that ended before `now` and after `since`, oldest first."""
    result = []
    for event in events:
        if event["type"] != "sleep" or "end" not in event:
            continue
        start, end = _moment(event["time"]), _moment(event["end"])
        if end <= now and end >= since and end > start:
            result.append((start, end))
    return sorted(result)


def _bedtime(sleeps: list[tuple[datetime, datetime]], default: str) -> str:
    """The usual bedtime: the median start of the first night sleep of each evening."""
    firsts: dict[date, datetime] = {}
    for start, end in sleeps:
        if is_night(start, end) and start.hour >= 17:
            firsts.setdefault(start.date(), start)
    if len(firsts) < MIN_SAMPLES:
        return default
    minutes = int(median(start.hour * 60 + start.minute for start in firsts.values()))
    return f"{minutes // 60:02d}:{minutes % 60:02d}"


def _at(day: date, clock: str) -> datetime:
    hour, minute = clock.split(":")
    return datetime(day.year, day.month, day.day, int(hour), int(minute))


def sleep_stats(sleeps: list[tuple[datetime, datetime]], today: date, info: dict[str, Any]) -> dict[str, Any]:
    """Totals per day and averages of the completed days against the guideline."""
    days: dict[date, dict[str, Any]] = {}
    for offset in range(STATS_DAYS + 1):
        day = today - timedelta(days=offset)
        days[day] = {"date": day.isoformat(), "total": 0, "night": 0, "nap": 0, "naps": 0, "longest": 0}
    for start, end in sleeps:
        row = days.get(_sleep_day(start))
        if row is None:
            continue
        minutes = int((end - start).total_seconds() // 60)
        row["total"] += minutes
        row["longest"] = max(row["longest"], minutes)
        if is_night(start, end):
            row["night"] += minutes
        else:
            row["nap"] += minutes
            row["naps"] += 1
    ordered = [days[today - timedelta(days=offset)] for offset in range(STATS_DAYS + 1)]
    complete = [row for row in ordered[1:] if row["total"]]
    stats: dict[str, Any] = {"days": ordered, "average": None, "status": None}
    if len(complete) >= 2:
        count = len(complete)
        average_total = sum(row["total"] for row in complete) / count
        naps = [row for row in complete if row["naps"]]
        stats["average"] = {
            "days": count,
            "total": round(average_total),
            "night": round(sum(row["night"] for row in complete) / count),
            "nap": round(sum(row["nap"] for row in complete) / count),
            "naps": round(sum(row["naps"] for row in complete) / count, 1),
            "nap_length": round(sum(row["nap"] for row in naps) / sum(row["naps"] for row in naps)) if naps else None,
        }
        hours = average_total / 60
        # A margin of half an hour keeps a child at the edge of the range from being flagged.
        if hours < info["total_min_hours"] - 0.5:
            stats["status"] = "below"
        elif hours > info["total_max_hours"] + 0.5:
            stats["status"] = "above"
        else:
            stats["status"] = "within"
    return stats


def sleep_view(events: list[dict[str, Any]], now: datetime, age_days: int | None) -> dict[str, Any]:
    """State, forecast of the next sleep and statistics for the sleep of one child at `now`."""
    info = guideline(age_days)
    since = now - timedelta(days=ANALYSIS_DAYS)
    sleeps = _finished(events, since, now)
    ongoing = [
        _moment(e["time"]) for e in events if e["type"] == "sleep" and "end" not in e and _moment(e["time"]) <= now
    ]
    start_ongoing = max(ongoing) if ongoing else None

    wakes: list[float] = []
    for (_, previous_end), (next_start, next_end) in zip(sleeps, sleeps[1:]):
        gap = (next_start - previous_end).total_seconds() / 60
        if MIN_WAKE_MINUTES <= gap <= MAX_WAKE_MINUTES and not is_night(next_start, next_end):
            wakes.append(gap)
    naps = [(end - start).total_seconds() / 60 for start, end in sleeps if not is_night(start, end)]
    nap_minutes = round(median(naps)) if len(naps) >= MIN_SAMPLES else info["nap_minutes"]
    bedtime = _bedtime(sleeps, info["bedtime"])

    guideline_mid = (info["wake_min"] + info["wake_max"]) / 2
    window = guideline_mid
    basis = "guideline"
    own_median = None
    if len(wakes) >= MIN_SAMPLES:
        own_median = round(median(wakes))
        trusted = min(max(own_median, info["wake_min"] * OWN_LOW_FACTOR), info["wake_max"] * OWN_HIGH_FACTOR)
        weight = min(len(wakes), FULL_WEIGHT_SAMPLES) / FULL_WEIGHT_SAMPLES * MAX_OWN_WEIGHT
        window = weight * trusted + (1 - weight) * guideline_mid
        basis = "blend"

    view: dict[str, Any] = {
        "state": "unknown",
        "since": None,
        "guideline": info,
        "bedtime": bedtime,
        "wake_window": {"guideline_min": info["wake_min"], "guideline_max": info["wake_max"], "own_median": own_median,
                        "samples": len(wakes), "used": round(window)},
        "nap_minutes": nap_minutes,
        "naps_today": sum(1 for start, end in sleeps if start.date() == now.date() and not is_night(start, end)),
        "next": None,
        "expected_wake": None,
        "stats": sleep_stats(sleeps, now.date(), info),
    }

    if start_ongoing is not None:
        night = _is_night_start(start_ongoing)
        view["state"] = "sleeping"
        view["since"] = _iso(start_ongoing)
        view["sleep_type"] = "night" if night else "nap"
        if not night:
            view["expected_wake"] = _iso(start_ongoing + timedelta(minutes=nap_minutes))
        return view

    if not sleeps or now - sleeps[-1][1] > timedelta(hours=STALE_HOURS):
        return view

    last_start, last_end = sleeps[-1]
    view["state"] = "awake"
    view["since"] = _iso(last_end)
    margin = max(10, round(window * 0.12))
    predicted = last_end + timedelta(minutes=round(window))
    kind = "nap"
    if last_end.hour < EARLY_MORNING_HOUR or predicted.hour < EARLY_MORNING_HOUR:
        # Awake in the middle of the night: the next sleep continues the night.
        kind = "night"
    else:
        bed = _at(predicted.date(), bedtime)
        if view["naps_today"] >= info["naps_max"] and predicted.date() == now.date() and bed > now:
            kind, predicted = "night", bed
        elif predicted >= bed - timedelta(minutes=BEDTIME_MARGIN_MINUTES):
            kind, predicted = "night", min(predicted, bed) if predicted.date() == bed.date() else bed
    view["next"] = {
        "time": _iso(predicted),
        "earliest": _iso(predicted - timedelta(minutes=margin)),
        "latest": _iso(predicted + timedelta(minutes=margin)),
        "type": kind,
        "basis": basis,
        "overdue": now > predicted + timedelta(minutes=margin),
    }
    return view
