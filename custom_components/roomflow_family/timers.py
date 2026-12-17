"""Texts and data of the timer notifications (free of Home Assistant imports)."""

from __future__ import annotations

from typing import Any

ACTION_PREFIX = "ROOMFLOW_FAMILY_STOP"
ACTION_EVENT = "mobile_app_notification_action"
CHANNEL = "RoomFlow Family Timer"
TIMER_KINDS = ("sleep", "feeding", "pumping")

_TEXTS = {
    "en": {
        "sleep_title": "😴 {name} is sleeping",
        "feeding_title": "🤱 {name} – breastfeeding {side}",
        "pumping_title": "🍼 Pumping {side}",
        "reminder_message": "Last entry: {last}",
        "reminder_never": "No entry yet",
        "since": "Since {time}",
        "stop": "Stop",
        "left": "left",
        "right": "right",
        "both": "both sides",
        "none": "",
    },
    "de": {
        "sleep_title": "😴 {name} schläft",
        "feeding_title": "🤱 {name} – Stillen {side}",
        "pumping_title": "🍼 Abpumpen {side}",
        "reminder_message": "Letzter Eintrag: {last}",
        "reminder_never": "Noch kein Eintrag",
        "since": "Seit {time}",
        "stop": "Stoppen",
        "left": "links",
        "right": "rechts",
        "both": "beidseitig",
        "none": "",
    },
}


def tag_of(kind: str, person_id: str) -> str:
    """The notification tag, so that the notification of one timer is replaced and removed as one."""
    return f"roomflow_family_{kind}_{person_id}"


def action_of(kind: str, person_id: str) -> str:
    return f"{ACTION_PREFIX}:{kind}:{person_id}"


def parse_action(action: Any) -> tuple[str, str] | None:
    """(kind, person id) of a stop button, or None for any other action."""
    if not isinstance(action, str) or not action.startswith(f"{ACTION_PREFIX}:"):
        return None
    parts = action.split(":")
    if len(parts) != 3 or parts[1] not in TIMER_KINDS or not parts[2]:
        return None
    return parts[1], parts[2]


def timer_message(kind: str, person: dict[str, Any], event: dict[str, Any], language: str, start_ts: float) -> dict[str, Any]:
    """The data of the notify action for a running timer (Android shows a counting clock from `when`)."""
    texts = _TEXTS["de" if language.startswith("de") else "en"]
    side = texts.get(event.get("side") or "none", "")
    title = texts[f"{kind}_title"].format(name=person["name"], side=side).replace("  ", " ").strip()
    return {
        "title": title,
        "message": texts["since"].format(time=event["time"][11:16]),
        "data": {
            "tag": tag_of(kind, person["id"]),
            "group": "roomflow_family_timer",
            "channel": CHANNEL,
            "importance": "low",
            "alert_once": True,
            "sticky": True,
            "persistent": True,
            "chronometer": True,
            "when": int(start_ts),
            "notification_icon": {"sleep": "mdi:sleep", "feeding": "mdi:mother-nurse", "pumping": "mdi:baby-bottle-outline"}[kind],
            "actions": [{"action": action_of(kind, person["id"]), "title": texts["stop"]}],
        },
    }


def clear_message(kind: str, person_id: str) -> dict[str, Any]:
    return {"message": "clear_notification", "data": {"tag": tag_of(kind, person_id)}}


def reminder_message(reminder: dict[str, Any], person: dict[str, Any], status: dict[str, Any], language: str) -> dict[str, Any]:
    """The data of the notify action for a due reminder."""
    texts = _TEXTS["de" if language.startswith("de") else "en"]
    last = status.get("last")
    return {
        "title": f"⏰ {person['name']}: {reminder['title']}",
        "message": texts["reminder_message"].format(last=f"{last[8:10]}.{last[5:7]}. {last[11:16]}") if last else texts["reminder_never"],
        "data": {"tag": f"roomflow_family_reminder_{reminder['id']}", "group": "roomflow_family_reminder", "notification_icon": "mdi:bell-ring"},
    }
