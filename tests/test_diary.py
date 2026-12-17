"""Baby diary events, their storage in the family data and the temperature assessment."""

from __future__ import annotations

from datetime import date

import pytest

from custom_components.roomflow_family.assessment import temperature_status
from custom_components.roomflow_family.diary import DiaryError, day_summary, diary_view, normalize_event, snapshot_events
from custom_components.roomflow_family.model import (
    ConfigError,
    delete_event,
    delete_person,
    empty_data,
    events_of,
    normalize_data,
    upsert_entry,
    upsert_event,
    upsert_person,
)
from custom_components.roomflow_family.views import build_person_view, build_snapshot

TODAY = date(2026, 11, 11)


def _baby():
    data, person = upsert_person(empty_data(), {"name": "Luca", "sex": "male", "birth_date": "2025-11-02"})
    return data, person


def test_event_types_keep_only_their_fields():
    feeding = normalize_event({"type": "feeding", "time": "2026-11-11T08:05:33", "kind": "bottle", "amount_ml": "120", "urine": True})
    assert feeding["time"] == "2026-11-11T08:05"
    assert feeding["kind"] == "bottle" and feeding["amount_ml"] == 120.0 and "urine" not in feeding
    diaper = normalize_event({"type": "diaper", "time": "2026-11-11T09:00", "urine": True, "stool": True, "stool_color": "green"})
    assert diaper["stool_color"] == "green"
    assert "stool_color" not in normalize_event({"type": "diaper", "time": "2026-11-11T09:00", "urine": True, "stool_color": "green"})
    sleep = normalize_event({"type": "sleep", "time": "2026-11-11T13:00", "end": "2026-11-11T14:30"})
    assert sleep["end"] == "2026-11-11T14:30"
    assert normalize_event({"type": "bilirubin", "time": "2026-11-11T07:00", "value": "180"})["unit"] == "umol"
    assert normalize_event({"type": "other", "time": "2026-11-11T07:00", "label": "Vitamin D"})["label"] == "Vitamin D"


@pytest.mark.parametrize(
    "raw",
    [
        {"type": "nap", "time": "2026-11-11T08:00"},
        {"type": "feeding", "time": "2026-11-11T08:00"},
        {"type": "feeding", "time": "2026-11-11T08:00", "kind": "breast", "amount_ml": 900},
        {"type": "sleep", "time": "2026-11-11T08:00", "end": "2026-11-11T07:00"},
        {"type": "sleep", "time": "2026-11-11T08:00", "end": "2026-11-13T08:00"},
        {"type": "bilirubin", "time": "2026-11-11T08:00", "value": 50, "unit": "mgdl"},
        {"type": "other", "time": "2026-11-11T08:00"},
        {"type": "feeding", "kind": "breast"},
        "text",
    ],
)
def test_invalid_events_are_rejected(raw):
    with pytest.raises(DiaryError):
        normalize_event(raw)


def test_events_are_stored_sorted_and_deleted_with_the_person():
    data, baby = _baby()
    for hour in (12, 8, 10):
        data, _ = upsert_event(data, baby["id"], {"type": "feeding", "time": f"2026-11-11T{hour:02d}:00", "kind": "breast"})
    assert [e["time"][11:13] for e in events_of(data, baby["id"])] == ["08", "10", "12"]
    event_id = events_of(data, baby["id"])[0]["id"]
    data, event = upsert_event(data, baby["id"], {"id": event_id, "type": "feeding", "time": "2026-11-11T08:30", "kind": "bottle"})
    assert len(events_of(data, baby["id"])) == 3 and events_of(data, baby["id"])[0]["kind"] == "bottle"
    data = delete_event(data, baby["id"], event_id)
    assert len(events_of(data, baby["id"])) == 2
    assert normalize_data(data)["diary"] == data["diary"]
    assert events_of(delete_person(data, baby["id"]), baby["id"]) == []
    with pytest.raises(ConfigError):
        upsert_event(data, "unknown", {"type": "feeding", "time": "2026-11-11T08:00", "kind": "breast"})
    with pytest.raises(ConfigError):
        upsert_event(data, baby["id"], {"type": "nap", "time": "2026-11-11T08:00"})


def test_lenient_load_skips_broken_events():
    data, baby = _baby()
    data["diary"] = {baby["id"]: [{"type": "feeding", "time": "2026-11-11T08:00", "kind": "breast"}, {"type": "bad"}]}
    assert len(normalize_data(data, strict=False)["diary"][baby["id"]]) == 1
    with pytest.raises(ConfigError):
        normalize_data(data)


def test_day_summary_and_view():
    events = [
        normalize_event(raw)
        for raw in (
            {"type": "feeding", "time": "2026-11-11T07:00", "kind": "bottle", "amount_ml": 100},
            {"type": "feeding", "time": "2026-11-11T11:00", "kind": "breast"},
            {"type": "diaper", "time": "2026-11-11T08:00", "urine": True},
            {"type": "diaper", "time": "2026-11-11T12:00", "urine": True, "stool": True},
            {"type": "sleep", "time": "2026-11-11T13:00", "end": "2026-11-11T14:30"},
            {"type": "sleep", "time": "2026-11-11T20:00"},
            {"type": "feeding", "time": "2026-11-10T07:00", "kind": "bottle", "amount_ml": 80},
        )
    ]
    summary = day_summary(events, TODAY)
    assert summary == {"date": "2026-11-11", "feedings": 2, "milk_ml": 100.0, "wet_diapers": 2, "stools": 1, "sleep_minutes": 90, "pumped_ml": 0.0}
    view = diary_view(sorted(events, key=lambda e: e["time"]), TODAY)
    assert view["last_feeding"] == "2026-11-11T11:00" and view["last_diaper"] == "2026-11-11T12:00"
    assert len(view["days"]) == 14 and view["days"][1]["milk_ml"] == 80.0


def test_snapshot_limits_events_but_keeps_bilirubin():
    events = [
        normalize_event(raw)
        for raw in (
            {"type": "feeding", "time": "2026-05-01T07:00", "kind": "breast"},
            {"type": "bilirubin", "time": "2026-05-01T08:00", "value": 200},
            {"type": "feeding", "time": "2026-11-10T07:00", "kind": "breast"},
        )
    ]
    shown = snapshot_events(events, TODAY)
    assert [e["type"] for e in shown] == ["feeding", "bilirubin"] and shown[0]["time"].startswith("2026-11-10")


def test_views_contain_diary_and_unborn_have_none():
    data, baby = _baby()
    data, _ = upsert_event(data, baby["id"], {"type": "diaper", "time": "2026-11-11T08:00", "urine": True})
    snapshot = build_snapshot(data, TODAY, "en")
    assert snapshot["diary"][baby["id"]][0]["type"] == "diaper"
    assert snapshot["people"][0]["diary"]["today"]["wet_diapers"] == 1
    data, unborn = upsert_person(data, {"name": "Baby", "due_date": "2027-03-01"})
    assert build_person_view(data, unborn, TODAY, "en")[0]["diary"] is None


@pytest.mark.parametrize(
    ("value", "age_days", "site", "expected"),
    [
        (35.9, None, None, "low"),
        (36.5, None, None, "normal"),
        (37.3, None, "ear", "elevated"),
        (37.4, 3000, "ear", "normal"),
        (38.0, None, "ear", "fever"),
        (39.5, None, "ear", "high_fever"),
        (36.4, 200, "rectal", "low"),
        (37.4, 200, "rectal", "normal"),
        (37.5, 200, "rectal", "elevated"),
        (38.0, 200, "rectal", "fever"),
        (37.2, 200, "armpit", "elevated"),
        (37.5, 200, "armpit", "fever"),
        (36.9, 10000, "armpit", "elevated"),
        (36.7, 10000, "armpit", "normal"),
        (37.4, 200, None, "normal"),
    ],
)
def test_temperature_status_by_age_and_site(value, age_days, site, expected):
    assert temperature_status(value, age_days, site)["status"] == expected


def test_default_site_and_groups():
    assert temperature_status(37.0, 200)["site"] == "rectal"
    assert temperature_status(37.0, 200, "forehead")["site"] == "forehead"
    assert temperature_status(37.0, 5000)["site"] == "ear" and temperature_status(37.0, 5000)["group"] == "child"
    assert temperature_status(37.0, 20000)["group"] == "adult"
    assert temperature_status(37.0, 200, "unknown")["site_given"] is False


def test_infant_fever_alert_and_entry_status():
    assert temperature_status(38.1, 40)["infant_alert"] is True
    assert temperature_status(37.6, 40, "armpit")["infant_alert"] is True
    assert temperature_status(38.1, 200)["infant_alert"] is False
    assert temperature_status(37.0, 40)["infant_alert"] is False
    data, baby = _baby()
    data, entry = upsert_entry(data, baby["id"], {"date": "2026-11-05", "values": {"temperature": 38.4}, "temperature_site": "armpit"})
    assert entry["temperature_site"] == "armpit"
    latest = build_person_view(data, baby, TODAY, "en")[0]["latest"]["temperature"]
    assert latest["status"] == "fever" and latest["site"] == "armpit" and latest["infant_alert"] is False
    with pytest.raises(ConfigError):
        upsert_entry(data, baby["id"], {"date": "2026-11-05", "values": {"temperature": 37}, "temperature_site": "knee"})
    _, plain = upsert_entry(data, baby["id"], {"date": "2026-11-06", "values": {"weight": 9}, "temperature_site": "ear"})
    assert "temperature_site" not in plain
