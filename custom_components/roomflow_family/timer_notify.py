"""Timer notifications for running sleep and breastfeeding, sent to the Home Assistant companion apps.

When a timer starts (from the panel, the card, a service or the notification itself) a notification with a running
clock (Android chronometer) and a stop button is sent to the configured phones; when it stops, the notification is
removed. Pressing the stop button fires `mobile_app_notification_action`, which ends the timer.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta
from typing import Any


from homeassistant.core import CALLBACK_TYPE, Event, HomeAssistant, callback
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.util import dt as dt_util

from .diary import running_timers
from .manager import RoomFlowFamilyManager
from .model import ConfigError, events_of
from .reminders import reminder_status
from .timers import ACTION_EVENT, TIMER_KINDS, clear_message, parse_action, reminder_message, timer_message

_LOGGER = logging.getLogger(__name__)

class TimerNotifier:
    """Sends and removes the timer notifications and handles their stop buttons."""

    def __init__(self, hass: HomeAssistant, manager: RoomFlowFamilyManager, targets: dict[str, list[str]]) -> None:
        self.hass = hass
        self.manager = manager
        # Notify services per timer kind, for example {"sleep": ["mobile_app_pixel"], "feeding": [...]}.
        self.targets = {kind: [self._service_name(s) for s in targets.get(kind, []) if s] for kind in (*TIMER_KINDS, "reminder")}
        self._known: dict[tuple[str, str], str] = {}
        # The due time each reminder was last sent for, so that it is sent once per due time.
        self._reminded: dict[str, str] = {}
        self._unsubs: list[CALLBACK_TYPE] = []

    @staticmethod
    def _service_name(value: str) -> str:
        return value.removeprefix("notify.")

    def start(self) -> None:
        # Timers already running at startup keep the notification the phone still shows.
        self._known = self._running()
        self._unsubs.append(self.manager.add_listener(self._on_change))
        self._unsubs.append(self.hass.bus.async_listen(ACTION_EVENT, self._on_action))
        # Reminders that are already overdue at startup are not sent again.
        self._reminded = {r["id"]: s["due"] for r, s in self._reminder_states() if s["overdue"]}
        self._unsubs.append(async_track_time_interval(self.hass, self._on_minute, timedelta(minutes=1)))

    def stop(self) -> None:
        for unsub in self._unsubs:
            unsub()
        self._unsubs.clear()

    def _running(self) -> dict[tuple[str, str], str]:
        """{(kind, person id): event id} of all running timers."""
        result = {}
        for person in self.manager.data["people"]:
            for kind, event in running_timers(events_of(self.manager.data, person["id"])).items():
                if event:
                    result[(kind, person["id"])] = event["id"]
        return result

    @callback
    def _on_change(self) -> None:
        current = self._running()
        for key, event_id in current.items():
            if self._known.get(key) != event_id:
                self.hass.async_create_task(self._async_send(*key, event_id))
        for key in self._known.keys() - current.keys():
            self.hass.async_create_task(self._async_notify(key[0], clear_message(*key)))
        self._known = current

    async def _async_send(self, kind: str, person_id: str, event_id: str) -> None:
        person = next((p for p in self.manager.data["people"] if p["id"] == person_id), None)
        event = next((e for e in events_of(self.manager.data, person_id) if e["id"] == event_id), None)
        if not person or not event:
            return
        start = datetime.fromisoformat(event["time"]).replace(tzinfo=dt_util.get_default_time_zone())
        message = timer_message(kind, person, event, self.hass.config.language or "en", start.timestamp())
        await self._async_notify(kind, message)

    async def _async_notify(self, kind: str, message: dict[str, Any]) -> None:
        for service in self.targets[kind]:
            if not self.hass.services.has_service("notify", service):
                _LOGGER.warning("RoomFlow Family: notify.%s does not exist", service)
                continue
            try:
                await self.hass.services.async_call("notify", service, message, blocking=True)
            except Exception:  # noqa: BLE001 - a phone that cannot be reached must not break the timer
                _LOGGER.exception("RoomFlow Family: sending the timer notification to notify.%s failed", service)

    def _reminder_states(self) -> list[tuple[dict[str, Any], dict[str, Any]]]:
        now = self.manager.now()
        return [
            (reminder, reminder_status(reminder, events_of(self.manager.data, reminder["person_id"]), now))
            for reminder in self.manager.data.get("reminders", [])
            if reminder["enabled"]
        ]

    async def _on_minute(self, _now: datetime) -> None:
        """Send every reminder that became due since the last check."""
        for reminder, status in self._reminder_states():
            if not status["overdue"] or self._reminded.get(reminder["id"]) == status["due"]:
                continue
            self._reminded[reminder["id"]] = status["due"]
            person = next((p for p in self.manager.data["people"] if p["id"] == reminder["person_id"]), None)
            if person:
                await self._async_notify("reminder", reminder_message(reminder, person, status, self.hass.config.language or "en"))

    async def _on_action(self, event: Event) -> None:
        parsed = parse_action(event.data.get("action"))
        if parsed is None:
            return
        kind, person_id = parsed
        try:
            if kind == "sleep":
                await self.manager.async_stop_sleep(person_id)
            else:
                await self.manager.async_stop_feeding(person_id, None, kind)
        except ConfigError:
            # Already stopped elsewhere: just remove the notification.
            await self._async_notify(kind, clear_message(kind, person_id))
