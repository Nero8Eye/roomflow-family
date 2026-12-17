"""Pregnancy progress calculations."""

from __future__ import annotations

from datetime import date

import pytest

from custom_components.roomflow_family.pregnancy import (
    FRUIT_BY_WEEK,
    STATUS_NOT_STARTED,
    STATUS_OVERDUE,
    STATUS_PREGNANT,
    compute_pregnancy,
    mother_series,
    start_of_pregnancy,
    trimester_of_week,
)
from custom_components.roomflow_family.texts import fruit_name

DUE = date(2027, 3, 1)


def test_start_is_280_days_before_due_date() -> None:
    assert (DUE - start_of_pregnancy(DUE)).days == 280


def test_progress_at_midpoint() -> None:
    result = compute_pregnancy(DUE, date.fromordinal(start_of_pregnancy(DUE).toordinal() + 140))
    assert result["status"] == STATUS_PREGNANT
    assert result["weeks"] == 20
    assert result["days"] == 0
    assert result["progress"] == 50.0
    assert result["trimester"] == 2
    assert result["week_label"] == "20+0"


def test_week_and_day_counting() -> None:
    start = start_of_pregnancy(DUE)
    result = compute_pregnancy(DUE, date.fromordinal(start.toordinal() + 23 * 7 + 4))
    assert (result["weeks"], result["days"]) == (23, 4)
    assert result["week_label"] == "23+4"
    assert result["days_remaining"] == 280 - (23 * 7 + 4)


def test_trimester_boundaries() -> None:
    assert [trimester_of_week(w) for w in (0, 13, 14, 27, 28, 41)] == [1, 1, 2, 2, 3, 3]


def test_due_day_and_overdue() -> None:
    on_due = compute_pregnancy(DUE, DUE)
    assert on_due["status"] == STATUS_PREGNANT
    assert on_due["weeks"] == 40 and on_due["days"] == 0
    assert on_due["progress"] == 100.0
    assert on_due["days_remaining"] == 0

    overdue = compute_pregnancy(DUE, date(2027, 3, 4))
    assert overdue["status"] == STATUS_OVERDUE
    assert overdue["days_remaining"] == -3
    assert overdue["progress"] == 100.0


def test_not_started() -> None:
    result = compute_pregnancy(DUE, date(2026, 1, 1))
    assert result["status"] == STATUS_NOT_STARTED
    assert result["fruit"] is None and result["trimester"] == 0 and result["progress"] == 0.0


def test_fruit_follows_week() -> None:
    assert compute_pregnancy(DUE, date.fromordinal(start_of_pregnancy(DUE).toordinal() + 3 * 7))["fruit"] is None
    week_20 = compute_pregnancy(DUE, date.fromordinal(start_of_pregnancy(DUE).toordinal() + 20 * 7))
    assert week_20["fruit"] == "banana"
    assert fruit_name("banana", "de") == "Banane"
    assert fruit_name("banana", "en") == "banana"
    for key in FRUIT_BY_WEEK.values():
        assert fruit_name(key, "de") and fruit_name(key, "en")


def test_mother_series_and_weight_gain() -> None:
    start = start_of_pregnancy(DUE)
    entries = [
        {"id": "a", "date": start.isoformat(), "values": {"weight": 60.0}, "note": ""},
        {"id": "b", "date": date.fromordinal(start.toordinal() + 140).isoformat(), "values": {"weight": 64.5, "belly": 90.0}, "note": ""},
        {"id": "c", "date": date.fromordinal(start.toordinal() + 14).isoformat(), "values": {"height": 170.0}, "note": ""},
        {"id": "d", "date": date.fromordinal(start.toordinal() - 30).isoformat(), "values": {"weight": 58.0}, "note": ""},
    ]
    entries.sort(key=lambda e: e["date"])
    result = mother_series(entries, DUE)
    assert result["weight_gain"] == pytest.approx(4.5)
    assert [p["week"] for p in result["points"]] == [0.0, 20.0]
    assert result["points"][1]["belly"] == 90.0


def test_fetal_series_uses_only_fetal_values_and_counts_weeks():
    from custom_components.roomflow_family.pregnancy import FETAL_WEIGHT_REFERENCE, fetal_series

    due = date(2027, 3, 1)
    start = start_of_pregnancy(due)
    entries = [
        {"id": "a", "date": date.fromordinal(start.toordinal() + 140).isoformat(), "values": {"fetal_weight": 330, "fetal_length": 25.6}, "note": ""},
        {"id": "b", "date": date.fromordinal(start.toordinal() + 150).isoformat(), "values": {"weight": 60.0}, "note": ""},
        {"id": "c", "date": date.fromordinal(start.toordinal() + 224).isoformat(), "values": {"fetal_weight": 1950}, "note": ""},
    ]
    result = fetal_series(entries, due)
    assert [p["week"] for p in result["points"]] == [20.0, 32.0]
    assert result["points"][0] == {"date": entries[0]["date"], "week": 20.0, "fetal_weight": 330, "fetal_length": 25.6}
    reference = [item["value"] for item in result["reference_weight"]]
    assert reference == sorted(reference)
    assert result["reference_weight"][0] == {"week": 20, "value": FETAL_WEIGHT_REFERENCE[20]}
