"""Medicine cabinet, dosing rules entered by the user and the growth review fields."""

from __future__ import annotations

from datetime import date, datetime

import pytest

from custom_components.roomflow_family.diary import diary_view, medication_status, normalize_event
from custom_components.roomflow_family.model import (
    ConfigError,
    delete_medicine,
    empty_data,
    normalize_data,
    upsert_entry,
    upsert_medicine,
    upsert_person,
)
from custom_components.roomflow_family.views import build_snapshot, latest_values


def _dose(time: str, label: str = "Paracetamol", **extra) -> dict:
    return normalize_event({"type": "medication", "time": time, "kind": "medicine", "label": label, **extra})


def test_medicine_cabinet():
    data, medicine = upsert_medicine(empty_data(), {"name": "Paracetamol Kind", "dose": "125 mg", "interval_h": "6", "max_per_day": 4})
    assert medicine["interval_h"] == 6 and medicine["max_per_day"] == 4 and medicine["kind"] == "medicine"
    data, _ = upsert_medicine(data, {"name": "Algifor", "kind": "medicine"})
    assert [m["name"] for m in data["medicines"]] == ["Algifor", "Paracetamol Kind"]
    data, changed = upsert_medicine(data, {**medicine, "dose": "250 mg"})
    assert len(data["medicines"]) == 2 and changed["dose"] == "250 mg"
    assert len(delete_medicine(data, medicine["id"])["medicines"]) == 1
    for bad in ({"name": ""}, {"name": "x", "interval_h": 0}, {"name": "x", "max_per_day": 30}, {"name": "x", "kind": "candy"}):
        with pytest.raises(ConfigError):
            upsert_medicine(empty_data(), bad)
    assert normalize_data({"people": []})["medicines"] == []


def test_dose_rules_are_stored_on_the_event():
    event = _dose("2026-11-20T08:00", interval_h=6, max_per_day="4", medicine_id="abc")
    assert event["interval_h"] == 6 and event["max_per_day"] == 4 and event["medicine_id"] == "abc"


def test_next_dose_by_interval_and_daily_limit():
    events = [
        _dose("2026-11-20T08:00", interval_h=6, max_per_day=3),
        _dose("2026-11-20T14:00", interval_h=6, max_per_day=3),
        _dose("2026-11-20T09:00", label="Ibuprofen", interval_h=8),
        normalize_event({"type": "medication", "time": "2026-11-20T08:00", "kind": "vitamin", "label": "Vitamin D"}),
    ]
    status = medication_status(sorted(events, key=lambda e: e["time"]), datetime(2026, 11, 20, 16, 0))
    by_label = {item["label"]: item for item in status}
    assert "Vitamin D" not in by_label
    assert by_label["Paracetamol"]["next_allowed"] == "2026-11-20T20:00" and not by_label["Paracetamol"]["allowed_now"]
    assert by_label["Ibuprofen"]["next_allowed"] == "2026-11-20T17:00"

    events.append(_dose("2026-11-20T20:00", interval_h=6, max_per_day=3))
    late = {i["label"]: i for i in medication_status(sorted(events, key=lambda e: e["time"]), datetime(2026, 11, 20, 21, 0))}
    assert late["Paracetamol"]["limit_reached"] and late["Paracetamol"]["count_24h"] == 3
    assert late["Paracetamol"]["next_allowed"] == "2026-11-21T08:00"


def test_adults_with_medication_only_get_no_baby_diary():
    view = diary_view([_dose("2026-11-20T08:00", interval_h=6)], date(2026, 11, 20), datetime(2026, 11, 20, 9, 0), 12000)
    assert view["care_count"] == 0 and view["medication_count"] == 1
    assert view["medication"][0]["next_allowed"] == "2026-11-20T14:00"


def test_growth_review_fields_and_snapshot():
    data, person = upsert_person(empty_data(), {"name": "Luca", "sex": "male", "birth_date": "2025-11-02"})
    data, _ = upsert_entry(data, person["id"], {"date": "2026-10-01", "values": {"weight": 9.0}})
    data, _ = upsert_entry(data, person["id"], {"date": "2026-11-01", "values": {"weight": 9.4}})
    data, _ = upsert_medicine(data, {"name": "Algifor"})
    snapshot = build_snapshot(data, date(2026, 11, 20), "de")
    weight = snapshot["people"][0]["latest"]["weight"]
    assert weight["previous_date"] == "2026-10-01" and weight["change"] == 0.4
    assert weight["percentile"] is not None and weight["previous_percentile"] is not None
    assert snapshot["medicines"][0]["name"] == "Algifor"
    assert latest_values([])  == {}
