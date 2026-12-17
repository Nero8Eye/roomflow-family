"""New diary types, pumping timer, photos and reminders."""

from __future__ import annotations

from datetime import date, datetime

import pytest

from custom_components.roomflow_family.diary import DiaryError, diary_view, normalize_event, running_timers
from custom_components.roomflow_family.model import (
    ConfigError,
    delete_person,
    empty_data,
    upsert_person,
    upsert_reminder,
)
from custom_components.roomflow_family.reminders import reminder_status
from custom_components.roomflow_family.timers import reminder_message
from custom_components.roomflow_family.views import build_snapshot


def test_new_types():
    symptom = normalize_event({"type": "symptom", "time": "2026-11-23T08:00", "kind": "cough", "severity": "mild", "label": "nachts"})
    assert symptom["kind"] == "cough" and symptom["severity"] == "mild"
    doctor = normalize_event({"type": "doctor", "time": "2026-11-23T08:00", "kind": "checkup", "label": "Dr. Muster"})
    assert doctor["label"] == "Dr. Muster"
    tooth = normalize_event({"type": "tooth", "time": "2026-11-23T08:00", "tooth": "71"})
    assert tooth["tooth"] == 71
    solid = normalize_event({"type": "feeding", "time": "2026-11-23T08:00", "kind": "solid", "food": "Karotte", "reaction": "rash"})
    assert solid["food"] == "Karotte" and solid["reaction"] == "rash"
    dry = normalize_event({"type": "diaper", "time": "2026-11-23T08:00"})
    assert dry["urine"] is False and dry["stool"] is False
    for bad in ({"type": "tooth", "time": "2026-11-23T08:00", "tooth": 11}, {"type": "symptom", "time": "2026-11-23T08:00", "kind": "x"},
                {"type": "doctor", "time": "2026-11-23T08:00"}, {"type": "feeding", "time": "2026-11-23T08:00", "kind": "solid", "reaction": "x"}):
        with pytest.raises(DiaryError):
            normalize_event(bad)
    view = diary_view([tooth], date(2026, 11, 23), datetime(2026, 11, 23, 9, 0), 400)
    assert view["teeth"] == {"71": "2026-11-23"}


def test_pumping_timer():
    running = normalize_event({"type": "pumping", "time": "2026-11-23T08:00", "side": "both", "running": True})
    assert running_timers([running])["pumping"]["id"] == running["id"]
    done = normalize_event({**running, "end": "2026-11-23T08:20", "amount_ml": 90})
    assert "running" not in done and done["duration_min"] == 20


def test_photo_validation():
    data, person = upsert_person(empty_data(), {"name": "Eric", "photo": "data:image/jpeg;base64,AAAA"})
    assert person["photo"].startswith("data:image/jpeg")
    with pytest.raises(ConfigError):
        upsert_person(empty_data(), {"name": "Eric", "photo": "http://example.com/x.jpg"})
    with pytest.raises(ConfigError):
        upsert_person(empty_data(), {"name": "Eric", "photo": "data:image/jpeg;base64," + "A" * 200_000})


def test_reminders():
    data, person = upsert_person(empty_data(), {"name": "Eric", "birth_date": "2025-10-05"})
    data, feed = upsert_reminder(data, {"person_id": person["id"], "type": "feeding", "title": "Füttern", "mode": "interval", "hours": "3"})
    data, vit = upsert_reminder(data, {"person_id": person["id"], "type": "medication", "title": "Vitamin D", "mode": "daily", "time": "09:00"})
    events = [normalize_event({"type": "feeding", "time": "2026-11-23T08:00", "kind": "bottle"})]
    now = datetime(2026, 11, 23, 11, 30)
    status = reminder_status(feed, events, now)
    assert status["due"] == "2026-11-23T11:00" and status["overdue"]
    assert reminder_status(vit, events, now)["overdue"]
    events.append(normalize_event({"type": "medication", "time": "2026-11-23T09:05", "kind": "vitamin", "label": "Vitamin D"}))
    assert reminder_status(vit, events, now) == {"due": "2026-11-24T09:00", "last": "2026-11-23T09:05", "overdue": False}
    assert reminder_status(feed, [], now)["due"] == "2026-11-23T11:30"
    message = reminder_message(feed, person, status, "de")
    assert message["title"] == "⏰ Eric: Füttern" and message["message"] == "Letzter Eintrag: 23.11. 08:00"
    snapshot = build_snapshot(data, date(2026, 11, 23), "de", now)
    assert {r["title"] for r in snapshot["reminders"]} == {"Füttern", "Vitamin D"}
    assert delete_person(data, person["id"])["reminders"] == []
    for bad in ({"person_id": "x", "type": "feeding", "title": "a", "mode": "interval", "hours": 3},
                {"person_id": person["id"], "type": "feeding", "title": "a", "mode": "interval"},
                {"person_id": person["id"], "type": "feeding", "title": "a", "mode": "daily", "time": "9"}):
        with pytest.raises(ConfigError):
            upsert_reminder(data, bad)
