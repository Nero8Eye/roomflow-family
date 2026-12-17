"""Pregnancy progress calculations (free of Home Assistant imports)."""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from .const import FETAL_METRICS, PREGNANCY_DAYS, TRIMESTER_2_START_WEEK, TRIMESTER_3_START_WEEK

STATUS_NOT_STARTED = "not_started"
STATUS_PREGNANT = "pregnant"
STATUS_OVERDUE = "overdue"

# Playful size comparison per completed week of pregnancy. Names live in texts.py.
FRUIT_BY_WEEK: dict[int, str] = {
    4: "poppy_seed", 5: "sesame_seed", 6: "lentil", 7: "blueberry", 8: "raspberry", 9: "cherry",
    10: "strawberry", 11: "fig", 12: "lime", 13: "lemon", 14: "peach", 15: "apple", 16: "avocado",
    17: "pear", 18: "bell_pepper", 19: "mango", 20: "banana", 21: "carrot", 22: "papaya",
    23: "grapefruit", 24: "corn", 25: "turnip", 26: "scallion", 27: "cauliflower", 28: "eggplant",
    29: "butternut_squash", 30: "cabbage", 31: "coconut", 32: "squash", 33: "pineapple",
    34: "cantaloupe", 35: "honeydew", 36: "romaine", 37: "chard", 38: "leek", 39: "mini_watermelon",
    40: "pumpkin", 41: "watermelon", 42: "watermelon",
}
_FIRST_FRUIT_WEEK = min(FRUIT_BY_WEEK)
_LAST_FRUIT_WEEK = max(FRUIT_BY_WEEK)

# Typical estimated fetal weight in grams per completed week (50th percentile of the Hadlock 1991 reference).
FETAL_WEIGHT_REFERENCE: dict[int, int] = {
    20: 331, 21: 399, 22: 478, 23: 568, 24: 670, 25: 785, 26: 913, 27: 1055, 28: 1210, 29: 1379, 30: 1559,
    31: 1751, 32: 1953, 33: 2162, 34: 2377, 35: 2595, 36: 2813, 37: 3028, 38: 3236, 39: 3435, 40: 3619,
}

# Measurements of the mother are shown from the start of the pregnancy until shortly after the due date.
_AFTER_DUE_DAYS = 21


def start_of_pregnancy(due: date) -> date:
    """First day of the last menstrual period implied by the due date."""
    return due - timedelta(days=PREGNANCY_DAYS)


def trimester_of_week(weeks: int) -> int:
    if weeks < TRIMESTER_2_START_WEEK:
        return 1
    if weeks < TRIMESTER_3_START_WEEK:
        return 2
    return 3


def compute_pregnancy(due: date, today: date) -> dict[str, Any]:
    """Progress of a pregnancy on `today` for the given due date."""
    start = start_of_pregnancy(due)
    gestational_days = (today - start).days
    days_remaining = (due - today).days
    if gestational_days < 0:
        return {
            "status": STATUS_NOT_STARTED,
            "due_date": due.isoformat(),
            "start_date": start.isoformat(),
            "weeks": 0,
            "days": 0,
            "gestational_days": gestational_days,
            "week_label": "0+0",
            "trimester": 0,
            "progress": 0.0,
            "days_remaining": days_remaining,
            "fruit": None,
        }
    weeks, days = divmod(gestational_days, 7)
    fruit_week = min(max(weeks, _FIRST_FRUIT_WEEK), _LAST_FRUIT_WEEK)
    return {
        "status": STATUS_OVERDUE if days_remaining < 0 else STATUS_PREGNANT,
        "due_date": due.isoformat(),
        "start_date": start.isoformat(),
        "weeks": weeks,
        "days": days,
        "gestational_days": gestational_days,
        "week_label": f"{weeks}+{days}",
        "trimester": trimester_of_week(weeks),
        "progress": round(min(100.0, gestational_days / PREGNANCY_DAYS * 100), 1),
        "days_remaining": days_remaining,
        "fruit": FRUIT_BY_WEEK[fruit_week] if weeks >= _FIRST_FRUIT_WEEK else None,
    }


def mother_series(entries: list[dict[str, Any]], due: date) -> dict[str, Any]:
    """Weight and belly measurements of the mother during the pregnancy, by week of pregnancy.

    `entries` must be sorted by date. The weight gain compares the first and the last weight in that period.
    """
    start = start_of_pregnancy(due)
    end = due + timedelta(days=_AFTER_DUE_DAYS)
    points: list[dict[str, Any]] = []
    for entry in entries:
        moment = date.fromisoformat(entry["date"])
        if not start <= moment <= end:
            continue
        values = entry["values"]
        point = {"date": entry["date"], "week": round((moment - start).days / 7, 2)}
        if "weight" in values:
            point["weight"] = values["weight"]
        if "belly" in values:
            point["belly"] = values["belly"]
        if len(point) > 2:
            points.append(point)
    weights = [p["weight"] for p in points if "weight" in p]
    gain = round(weights[-1] - weights[0], 2) if len(weights) >= 2 else None
    return {"points": points, "weight_gain": gain}


def fetal_series(entries: list[dict[str, Any]], due: date) -> dict[str, Any]:
    """Ultrasound estimates of the unborn baby by week of pregnancy, with the typical weight as reference.

    `entries` must be sorted by date; only entries that hold a fetal_* value are used.
    """
    start = start_of_pregnancy(due)
    points: list[dict[str, Any]] = []
    for entry in entries:
        values = {key: entry["values"][key] for key in FETAL_METRICS if key in entry["values"]}
        if not values:
            continue
        moment = date.fromisoformat(entry["date"])
        points.append({"date": entry["date"], "week": round((moment - start).days / 7, 2), **values})
    reference = [{"week": week, "value": grams} for week, grams in FETAL_WEIGHT_REFERENCE.items()]
    return {"points": points, "reference_weight": reference}
