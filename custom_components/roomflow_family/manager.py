"""Glue between Home Assistant and the family data: storage, edits and change notifications."""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from datetime import date, datetime, timedelta
from typing import Any

from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.helpers.event import async_track_time_change, async_track_time_interval
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from . import model
from .diary import running_timers, suggested_side
from .const import STORAGE_KEY, STORAGE_VERSION
from .model import ConfigError
from .views import build_person_view, build_snapshot


REFRESH_MINUTES = 5


class RoomFlowFamilyManager:
    """Owns the stored data, applies edits and tells listeners when something changed."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store: Store[dict[str, Any]] = Store(hass, STORAGE_VERSION, STORAGE_KEY)
        self.data: dict[str, Any] = model.empty_data()
        self.views: dict[str, dict[str, Any]] = {}
        self._lock = asyncio.Lock()
        self._listeners: list[Callable[[], None]] = []
        self._unsub_daily: CALLBACK_TYPE | None = None
        self._unsub_refresh: CALLBACK_TYPE | None = None

    # -------------------------------------------------------------- lifecycle

    async def async_start(self) -> None:
        """Load the stored data and refresh derived values every night."""
        self.data = model.normalize_data(await self._store.async_load(), strict=False)
        self._rebuild_views()
        # Ages and the week of pregnancy change at midnight.
        self._unsub_daily = async_track_time_change(self.hass, self._on_refresh, hour=0, minute=0, second=15)
        # The forecast of the next sleep depends on the time of day.
        self._unsub_refresh = async_track_time_interval(self.hass, self._on_refresh, timedelta(minutes=REFRESH_MINUTES))

    async def async_stop(self) -> None:
        if self._unsub_daily:
            self._unsub_daily()
            self._unsub_daily = None
        if self._unsub_refresh:
            self._unsub_refresh()
            self._unsub_refresh = None

    @callback
    def add_listener(self, listener: Callable[[], None]) -> CALLBACK_TYPE:
        """Register a callback for any change of the data or of the derived values."""
        self._listeners.append(listener)

        @callback
        def remove() -> None:
            if listener in self._listeners:
                self._listeners.remove(listener)

        return remove

    # ------------------------------------------------------------------ views

    @property
    def language(self) -> str:
        return self.hass.config.language

    @staticmethod
    def today() -> date:
        return dt_util.now().date()

    @staticmethod
    def now() -> datetime:
        """The current local time without a time zone, like the times of the diary."""
        return dt_util.now().replace(tzinfo=None, second=0, microsecond=0)

    @callback
    def _rebuild_views(self) -> None:
        today = self.today()
        self.views = {
            person["id"]: build_person_view(self.data, person, today, self.language, self.now())[0]
            for person in self.data["people"]
        }
        for listener in list(self._listeners):
            listener()

    @callback
    def _on_refresh(self, _now: datetime) -> None:
        self._rebuild_views()

    def snapshot(self, language: str | None = None) -> dict[str, Any]:
        """Complete state for the panel and the dashboard card."""
        return build_snapshot(self.data, self.today(), language or self.language, self.now())

    # ------------------------------------------------------------------ edits

    async def _async_commit(self, data: dict[str, Any]) -> None:
        await self._store.async_save(data)
        self.data = data
        self._rebuild_views()

    async def async_save_person(self, raw: Any) -> dict[str, Any]:
        """Add or change a person."""
        async with self._lock:
            data, person = model.upsert_person(self.data, raw)
            await self._async_commit(data)
            return person

    async def async_delete_person(self, person_id: str) -> None:
        async with self._lock:
            await self._async_commit(model.delete_person(self.data, person_id))

    async def async_save_entry(self, person_id: str, raw: Any) -> dict[str, Any]:
        """Add or change an entry of a person."""
        async with self._lock:
            data, entry = model.upsert_entry(self.data, person_id, raw)
            await self._async_commit(data)
            return entry

    async def async_delete_entry(self, person_id: str, entry_id: str) -> None:
        async with self._lock:
            await self._async_commit(model.delete_entry(self.data, person_id, entry_id))

    async def async_add_measurement(
        self,
        person_ref: str,
        day: date | None,
        values: dict[str, Any],
        note: str = "",
        temperature_site: str | None = None,
        clock: str | None = None,
    ) -> dict[str, Any]:
        """Add values for a person (service call).

        Without a date the measurement is taken now and gets the current time. Values for the same date and time as an
        existing entry are merged into it, so several values sent at once end up in one entry.
        """
        async with self._lock:
            person = model.find_person(self.data, person_ref)
            if person is None:
                raise ConfigError(f"unknown person {person_ref}")
            if day is None and clock is None:
                clock = self.now().strftime("%H:%M")
            moment = (day or self.today()).isoformat()
            clock = model.parse_time(clock)
            existing = next(
                (
                    e
                    for e in model.entries_of(self.data, person["id"])
                    if e["date"] == moment and e.get("time") == clock
                ),
                None,
            )
            raw = {
                "id": existing["id"] if existing else None,
                "date": moment,
                "time": clock,
                "values": {**(existing["values"] if existing else {}), **values},
                "note": note or (existing["note"] if existing else ""),
                "temperature_site": temperature_site or (existing or {}).get("temperature_site"),
            }
            data, entry = model.upsert_entry(self.data, person["id"], raw)
            await self._async_commit(data)
            return entry

    async def async_save_event(self, person_id: str, raw: Any) -> dict[str, Any]:
        """Add or change a diary event of a person."""
        async with self._lock:
            data, event = model.upsert_event(self.data, person_id, raw)
            await self._async_commit(data)
            return event

    async def async_delete_event(self, person_id: str, event_id: str) -> None:
        async with self._lock:
            await self._async_commit(model.delete_event(self.data, person_id, event_id))

    async def async_add_diary_event(self, person_ref: str, raw: dict[str, Any]) -> dict[str, Any]:
        """Add a diary event for a person by name or id (service call)."""
        person = model.find_person(self.data, person_ref)
        if person is None:
            raise ConfigError(f"unknown person {person_ref}")
        return await self.async_save_event(person["id"], raw)

    async def async_start_sleep(self, person_ref: str, moment: datetime | None = None) -> dict[str, Any]:
        """Start a sleep now (or at `moment`); a sleep that is already running is returned unchanged."""
        async with self._lock:
            person = model.find_person(self.data, person_ref)
            if person is None:
                raise ConfigError(f"unknown person {person_ref}")
            for event in model.events_of(self.data, person["id"]):
                if event["type"] == "sleep" and "end" not in event:
                    return event
            data, event = model.upsert_event(
                self.data, person["id"], {"type": "sleep", "time": moment or self.now()}
            )
            await self._async_commit(data)
            return event

    async def async_stop_sleep(self, person_ref: str, moment: datetime | None = None) -> dict[str, Any]:
        """End the running sleep of a person now (or at `moment`)."""
        async with self._lock:
            person = model.find_person(self.data, person_ref)
            if person is None:
                raise ConfigError(f"unknown person {person_ref}")
            running = [e for e in model.events_of(self.data, person["id"]) if e["type"] == "sleep" and "end" not in e]
            if not running:
                raise ConfigError("no sleep is running")
            data, event = model.upsert_event(self.data, person["id"], {**running[-1], "end": moment or self.now()})
            await self._async_commit(data)
            return event

    async def async_start_pumping(self, person_ref: str, side: str | None = None, moment: datetime | None = None) -> dict[str, Any]:
        """Start pumping now (or at `moment`); pumping that is already running is returned unchanged."""
        async with self._lock:
            person = model.find_person(self.data, person_ref)
            if person is None:
                raise ConfigError(f"unknown person {person_ref}")
            running = running_timers(model.events_of(self.data, person["id"]))["pumping"]
            if running:
                return running
            raw = {"type": "pumping", "side": side or "both", "time": moment or self.now(), "running": True}
            data, event = model.upsert_event(self.data, person["id"], raw)
            await self._async_commit(data)
            return event

    async def async_start_feeding(self, person_ref: str, side: str | None = None, moment: datetime | None = None) -> dict[str, Any]:
        """Start breastfeeding now (or at `moment`) on `side` (default: the other breast than last time).

        A feeding that is already running is returned unchanged.
        """
        async with self._lock:
            person = model.find_person(self.data, person_ref)
            if person is None:
                raise ConfigError(f"unknown person {person_ref}")
            events = model.events_of(self.data, person["id"])
            running = running_timers(events)["feeding"]
            if running:
                return running
            raw = {"type": "feeding", "kind": "breast", "side": side or suggested_side(events), "time": moment or self.now(), "running": True}
            data, event = model.upsert_event(self.data, person["id"], raw)
            await self._async_commit(data)
            return event

    async def async_stop_feeding(self, person_ref: str, moment: datetime | None = None, kind: str = "feeding") -> dict[str, Any]:
        """End the running breastfeeding (or pumping) of a person now (or at `moment`); the duration follows."""
        async with self._lock:
            person = model.find_person(self.data, person_ref)
            if person is None:
                raise ConfigError(f"unknown person {person_ref}")
            running = running_timers(model.events_of(self.data, person["id"]))[kind]
            if not running:
                raise ConfigError(f"no {kind} is running")
            raw = {key: value for key, value in running.items() if key != "running"}
            data, event = model.upsert_event(self.data, person["id"], {**raw, "end": moment or self.now()})
            await self._async_commit(data)
            return event

    async def async_save_medicine(self, raw: Any) -> dict[str, Any]:
        """Add or change a medicine of the medicine cabinet."""
        async with self._lock:
            data, medicine = model.upsert_medicine(self.data, raw)
            await self._async_commit(data)
            return medicine

    async def async_delete_medicine(self, medicine_id: str) -> None:
        async with self._lock:
            await self._async_commit(model.delete_medicine(self.data, medicine_id))

    async def async_set_photo(self, person_id: str, photo: str | None) -> dict[str, Any]:
        """Change only the photo of a person (allowed without admin rights, unlike the other person fields)."""
        async with self._lock:
            person = model.find_person(self.data, person_id)
            if person is None:
                raise ConfigError(f"unknown person {person_id}")
            data, saved = model.upsert_person(self.data, {**person, "photo": photo})
            await self._async_commit(data)
            return saved

    async def async_save_reminder(self, raw: Any) -> dict[str, Any]:
        """Add or change a reminder."""
        async with self._lock:
            data, reminder = model.upsert_reminder(self.data, raw)
            await self._async_commit(data)
            return reminder

    async def async_delete_reminder(self, reminder_id: str) -> None:
        async with self._lock:
            await self._async_commit(model.delete_reminder(self.data, reminder_id))

    def events(self, person_id: str) -> list[dict[str, Any]]:
        """All diary events of a person, newest first (the snapshot only holds the recent ones)."""
        return list(reversed(model.events_of(self.data, person_id)))
