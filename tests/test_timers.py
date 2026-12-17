"""Breastfeeding timer and the data of the timer notifications."""

from __future__ import annotations

from datetime import date, datetime

from custom_components.roomflow_family.diary import diary_view, normalize_event, running_timers, suggested_side
from custom_components.roomflow_family.timers import action_of, clear_message, parse_action, tag_of, timer_message


def test_feeding_timer_runs_until_it_gets_an_end():
    running = normalize_event({"type": "feeding", "kind": "breast", "side": "left", "time": "2026-11-23T20:00", "running": True})
    assert running["running"] is True and "duration_min" not in running
    stopped = normalize_event({**running, "end": "2026-11-23T20:17"})
    assert "running" not in stopped and stopped["duration_min"] == 17 and stopped["end"] == "2026-11-23T20:17"
    forgotten = normalize_event({**running, "end": "2026-11-24T08:00"})
    assert forgotten["duration_min"] == 240
    bottle = normalize_event({"type": "feeding", "kind": "bottle", "time": "2026-11-23T20:00", "running": True})
    assert "running" not in bottle


def test_running_timers_and_suggested_side():
    events = [
        normalize_event({"type": "feeding", "kind": "breast", "side": "left", "time": "2026-11-23T18:00", "end": "2026-11-23T18:15"}),
        normalize_event({"type": "sleep", "time": "2026-11-23T19:30"}),
    ]
    timers = running_timers(events)
    assert timers["sleep"]["time"] == "2026-11-23T19:30" and timers["feeding"] is None
    assert suggested_side(events) == "right" and suggested_side([]) == "left"
    events.append(normalize_event({"type": "feeding", "kind": "breast", "side": "right", "time": "2026-11-23T21:00", "running": True}))
    view = diary_view(events, date(2026, 11, 23), datetime(2026, 11, 23, 21, 5), 30)
    assert view["feeding_running"]["side"] == "right" and view["suggested_side"] == "left"


def test_notification_data():
    person = {"id": "p1", "name": "Luca"}
    event = {"id": "e1", "time": "2026-11-23T20:35", "side": "left"}
    message = timer_message("feeding", person, event, "de", 1795462500)
    assert message["title"] == "🤱 Luca – Stillen links" and message["message"] == "Seit 20:35"
    data = message["data"]
    assert data["chronometer"] is True and data["when"] == 1795462500 and data["tag"] == tag_of("feeding", "p1")
    assert data["actions"] == [{"action": action_of("feeding", "p1"), "title": "Stoppen"}]
    assert timer_message("sleep", person, {"time": "2026-11-23T20:35"}, "en", 0)["title"] == "😴 Luca is sleeping"
    assert clear_message("sleep", "p1") == {"message": "clear_notification", "data": {"tag": "roomflow_family_sleep_p1"}}
    assert parse_action(action_of("sleep", "p1")) == ("sleep", "p1")
    assert parse_action("OTHER") is None and parse_action("ROOMFLOW_FAMILY_STOP:bath:p1") is None
