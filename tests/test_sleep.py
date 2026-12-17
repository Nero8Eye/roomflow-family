"""Sleep guidance, statistics and the forecast of the next sleep, plus the new diary event types."""

from __future__ import annotations

from datetime import date, datetime, timedelta

import pytest

from custom_components.roomflow_family.diary import DiaryError, day_summary, diary_view, normalize_event
from custom_components.roomflow_family.sleep import guideline, is_night, sleep_view


def _sleep(start: str, end: str | None = None) -> dict:
    raw = {"type": "sleep", "time": start}
    if end:
        raw["end"] = end
    return normalize_event(raw)


def _history(days: int, wake: int = 120, age_start: str = "2026-11-10") -> list[dict]:
    """A regular rhythm: night 19:30-06:30, naps of 60 minutes separated by `wake` minutes."""
    events = []
    base = datetime.fromisoformat(f"{age_start}T06:30")
    for offset in range(days, 0, -1):
        day = base - timedelta(days=offset - 1)
        cursor = day
        for _ in range(3):
            start = cursor + timedelta(minutes=wake)
            end = start + timedelta(minutes=60)
            events.append(_sleep(start.strftime("%Y-%m-%dT%H:%M"), end.strftime("%Y-%m-%dT%H:%M")))
            cursor = end
        night_start = day.replace(hour=19, minute=30)
        events.append(_sleep(night_start.strftime("%Y-%m-%dT%H:%M"), (night_start + timedelta(hours=11)).strftime("%Y-%m-%dT%H:%M")))
    return sorted(events, key=lambda e: e["time"])


def test_guideline_follows_age():
    assert guideline(10)["band"] == "newborn"
    assert guideline(200)["band"] == "m5_6"
    assert guideline(400)["naps_max"] == 2
    assert guideline(2000)["bedtime"] == "20:00"
    assert guideline(None)["band"] == "newborn"
    for days in range(0, 1500, 7):
        info = guideline(days)
        assert info["wake_min"] < info["wake_max"] and info["naps_min"] <= info["naps_max"]


def test_night_is_decided_by_the_midpoint():
    assert is_night(datetime(2026, 11, 10, 19, 30), datetime(2026, 11, 11, 6, 30))
    assert not is_night(datetime(2026, 11, 11, 13, 0), datetime(2026, 11, 11, 14, 30))
    assert is_night(datetime(2026, 11, 11, 2, 0), datetime(2026, 11, 11, 4, 0))


def test_unknown_without_sleep():
    view = sleep_view([], datetime(2026, 11, 11, 12, 0), 200)
    assert view["state"] == "unknown" and view["next"] is None
    assert view["guideline"]["band"] == "m5_6"


def test_ongoing_nap_and_night():
    nap = sleep_view([_sleep("2026-11-11T12:30")], datetime(2026, 11, 11, 13, 0), 200)
    assert nap["state"] == "sleeping" and nap["sleep_type"] == "nap" and nap["expected_wake"] == "2026-11-11T13:30"
    night = sleep_view([_sleep("2026-11-10T19:30")], datetime(2026, 11, 11, 2, 0), 200)
    assert night["sleep_type"] == "night" and night["expected_wake"] is None


def test_forecast_uses_guideline_for_few_data():
    events = [_sleep("2026-11-11T07:30", "2026-11-11T08:30")]
    view = sleep_view(events, datetime(2026, 11, 11, 9, 0), 200)  # m5_6: wake window 120-150 minutes
    assert view["state"] == "awake" and view["since"] == "2026-11-11T08:30"
    assert view["next"]["basis"] == "guideline" and view["next"]["type"] == "nap"
    assert view["next"]["time"] == "2026-11-11T10:45"
    assert view["next"]["earliest"] < view["next"]["time"] < view["next"]["latest"]
    assert not view["next"]["overdue"]


def test_forecast_moves_towards_the_childs_own_rhythm():
    events = _history(10, wake=100) + [_sleep("2026-11-11T08:00", "2026-11-11T09:00")]
    view = sleep_view(events, datetime(2026, 11, 11, 9, 30), 200)
    assert view["next"]["basis"] == "blend"
    assert view["wake_window"]["samples"] >= 3 and view["wake_window"]["own_median"] == 100
    predicted = datetime.fromisoformat(view["next"]["time"])
    # between the guideline middle (135 minutes) and the own median (100 minutes)
    assert datetime(2026, 11, 11, 9, 0) + timedelta(minutes=100) < predicted < datetime(2026, 11, 11, 9, 0) + timedelta(minutes=135)


def test_own_rhythm_stays_within_reasonable_limits():
    events = _history(10, wake=400)
    view = sleep_view(events, datetime(2026, 11, 11, 12, 0), 200)
    assert view["wake_window"]["used"] <= 150 * 1.25 + 1


def test_last_wake_window_before_bedtime_becomes_night():
    events = [
        _sleep("2026-11-11T07:00", "2026-11-11T08:00"),
        _sleep("2026-11-11T10:30", "2026-11-11T11:30"),
        _sleep("2026-11-11T14:00", "2026-11-11T15:00"),
        _sleep("2026-11-11T17:15", "2026-11-11T17:45"),
    ]
    view = sleep_view(events, datetime(2026, 11, 11, 18, 0), 200)
    assert view["naps_today"] == 4
    assert view["next"]["type"] == "night" and view["next"]["time"] == "2026-11-11T19:30"


def test_awake_during_the_night_continues_the_night():
    events = [_sleep("2026-11-10T19:30", "2026-11-11T02:00")]
    view = sleep_view(events, datetime(2026, 11, 11, 2, 30), 200)
    assert view["next"]["type"] == "night"


def test_old_sleep_gives_no_forecast():
    view = sleep_view([_sleep("2026-11-08T08:00", "2026-11-08T09:00")], datetime(2026, 11, 11, 12, 0), 200)
    assert view["state"] == "unknown" and view["next"] is None


def test_overdue_flag():
    view = sleep_view([_sleep("2026-11-11T07:00", "2026-11-11T08:00")], datetime(2026, 11, 11, 12, 0), 200)
    assert view["next"]["overdue"] is True


def test_stats_and_assessment():
    view = sleep_view(_history(8), datetime(2026, 11, 11, 12, 0), 200)
    average = view["stats"]["average"]
    assert average and average["days"] >= 2 and average["naps"] == 3.0 and average["nap_length"] == 60
    assert average["night"] == 660 and view["stats"]["status"] == "within"
    assert len(view["stats"]["days"]) == 8


def test_stats_below_guideline():
    events = [_sleep(f"2026-11-0{d}T20:00", f"2026-11-0{d}T22:00") for d in range(3, 9)]
    view = sleep_view(events, datetime(2026, 11, 11, 12, 0), 200)
    assert view["stats"]["status"] == "below"


def test_diary_view_contains_sleep_and_last_side():
    events = [
        normalize_event({"type": "feeding", "time": "2026-11-11T07:00", "kind": "breast", "side": "left"}),
        _sleep("2026-11-11T08:00", "2026-11-11T09:00"),
    ]
    view = diary_view(events, date(2026, 11, 11), datetime(2026, 11, 11, 9, 30), 200)
    assert view["last_side"] == "left" and view["sleep"]["state"] == "awake"


def test_new_event_types():
    pump = normalize_event({"type": "pumping", "time": "2026-11-11T07:00", "amount_ml": 90, "side": "both", "duration_min": 20})
    assert pump["amount_ml"] == 90 and pump["side"] == "both"
    medicine = normalize_event({"type": "medication", "time": "2026-11-11T07:00", "kind": "vitamin", "label": "Vitamin D", "dose": "1 drop"})
    assert medicine["kind"] == "vitamin" and medicine["dose"] == "1 drop"
    activity = normalize_event({"type": "activity", "time": "2026-11-11T07:00", "kind": "walk", "duration_min": 45})
    assert activity["duration_min"] == 45
    side = normalize_event({"type": "feeding", "time": "2026-11-11T07:00", "kind": "bottle", "side": "left"})
    assert "side" not in side
    summary = day_summary([pump], date(2026, 11, 11))
    assert summary["pumped_ml"] == 90.0 and summary["feedings"] == 0
    for bad in (
        {"type": "medication", "time": "2026-11-11T07:00", "kind": "sweets", "label": "x"},
        {"type": "medication", "time": "2026-11-11T07:00", "kind": "medicine"},
        {"type": "activity", "time": "2026-11-11T07:00", "kind": "run"},
        {"type": "pumping", "time": "2026-11-11T07:00", "side": "top"},
    ):
        with pytest.raises(DiaryError):
            normalize_event(bad)
