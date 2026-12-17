"""RoomFlow Family: pregnancy, baby and family growth tracking with WHO percentiles."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import voluptuous as vol

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, ServiceCall, callback
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers.typing import ConfigType
from homeassistant.util import dt as dt_util

from .const import (
    CONF_NOTIFY_FEEDING,
    CONF_NOTIFY_REMINDERS,
    CONF_NOTIFY_SLEEP,
    CARD_MODULE,
    DOMAIN,
    NUMERIC_METRICS,
    PANEL_ELEMENT,
    PANEL_URL_PATH,
    STATIC_URL,
    TEMPERATURE_SITES,
    TEXT_METRICS,
    VERSION,
)
from .diary import (
    ACTIVITY_KINDS,
    BILIRUBIN_UNITS,
    EVENT_TYPES,
    FEEDING_KINDS,
    DOCTOR_KINDS,
    MEDICATION_KINDS,
    MILK_TEETH,
    REACTIONS,
    SEVERITIES,
    SIDES,
    SYMPTOM_KINDS,
    STOOL_COLORS,
)
from .manager import RoomFlowFamilyManager
from .timer_notify import TimerNotifier
from .model import ConfigError
from .websocket_api import async_register_websocket_commands

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)

PLATFORMS = ["sensor"]

type RoomFlowFamilyConfigEntry = ConfigEntry[RoomFlowFamilyManager]

_FRONTEND_DIR = Path(__file__).parent / "frontend"
_STATIC_REGISTERED = f"{DOMAIN}_static_registered"

SERVICE_ADD_MEASUREMENT = "add_measurement"
SERVICE_ADD_DIARY_EVENT = "add_diary_event"
SERVICE_START_SLEEP = "start_sleep"
SERVICE_STOP_SLEEP = "stop_sleep"
SERVICE_START_FEEDING = "start_feeding"
SERVICE_STOP_FEEDING = "stop_feeding"
SERVICE_START_PUMPING = "start_pumping"
SERVICE_STOP_PUMPING = "stop_pumping"

_ADD_MEASUREMENT_SCHEMA = vol.Schema(
    {
        vol.Required("person"): cv.string,
        vol.Optional("date"): cv.date,
        vol.Optional("time"): cv.time,
        vol.Optional("note"): cv.string,
        vol.Optional("temperature_site"): vol.In(TEMPERATURE_SITES),
        **{vol.Optional(key): vol.Coerce(float) for key in NUMERIC_METRICS},
        **{vol.Optional(key): cv.string for key in TEXT_METRICS},
    }
)

_ADD_DIARY_EVENT_SCHEMA = vol.Schema(
    {
        vol.Required("person"): cv.string,
        vol.Required("type"): vol.In(EVENT_TYPES),
        vol.Optional("time"): cv.datetime,
        vol.Optional("end"): cv.datetime,
        vol.Optional("kind"): vol.In((*FEEDING_KINDS, *MEDICATION_KINDS, *ACTIVITY_KINDS, *SYMPTOM_KINDS, *DOCTOR_KINDS)),
        vol.Optional("severity"): vol.In(SEVERITIES),
        vol.Optional("food"): cv.string,
        vol.Optional("reaction"): vol.In(REACTIONS),
        vol.Optional("tooth"): vol.In(MILK_TEETH),
        vol.Optional("side"): vol.In(SIDES),
        vol.Optional("dose"): cv.string,
        vol.Optional("interval_h"): vol.Coerce(float),
        vol.Optional("max_per_day"): vol.Coerce(int),
        vol.Optional("amount_ml"): vol.Coerce(float),
        vol.Optional("duration_min"): vol.Coerce(float),
        vol.Optional("urine"): cv.boolean,
        vol.Optional("stool"): cv.boolean,
        vol.Optional("stool_color"): vol.In(STOOL_COLORS),
        vol.Optional("value"): vol.Coerce(float),
        vol.Optional("unit"): vol.In(tuple(BILIRUBIN_UNITS)),
        vol.Optional("label"): cv.string,
        vol.Optional("note"): cv.string,
    }
)

_SLEEP_SCHEMA = vol.Schema({vol.Required("person"): cv.string, vol.Optional("time"): cv.datetime})
_FEEDING_SCHEMA = _SLEEP_SCHEMA.extend({vol.Optional("side"): vol.In(SIDES)})


def _manager(hass: HomeAssistant) -> RoomFlowFamilyManager | None:
    for entry in hass.config_entries.async_entries(DOMAIN):
        manager = getattr(entry, "runtime_data", None)
        if manager is not None:
            return manager
    return None


async def _async_handle_add_measurement(call: ServiceCall) -> None:
    """Add measurements for a person, for example from an automation fed by a smart scale."""
    manager = _manager(call.hass)
    if manager is None:
        raise ServiceValidationError("RoomFlow Family is not set up")
    values: dict[str, Any] = {key: call.data[key] for key in (*NUMERIC_METRICS, *TEXT_METRICS) if key in call.data}
    try:
        await manager.async_add_measurement(
            call.data["person"],
            call.data.get("date"),
            values,
            call.data.get("note", ""),
            call.data.get("temperature_site"),
            call.data["time"].strftime("%H:%M") if call.data.get("time") else None,
        )
    except ConfigError as err:
        raise ServiceValidationError(str(err)) from err


def _local_naive(moment: Any) -> Any:
    """A date and time given with a time zone becomes Home Assistant's local time."""
    if moment is not None and moment.tzinfo is not None:
        return dt_util.as_local(moment).replace(tzinfo=None)
    return moment


async def _async_handle_add_diary_event(call: ServiceCall) -> None:
    """Add a baby diary event, for example from an automation."""
    manager = _manager(call.hass)
    if manager is None:
        raise ServiceValidationError("RoomFlow Family is not set up")
    raw = {key: value for key, value in call.data.items() if key != "person"}
    raw["time"] = _local_naive(raw.get("time")) or dt_util.now().replace(tzinfo=None)
    raw["end"] = _local_naive(raw.get("end"))
    try:
        await manager.async_add_diary_event(call.data["person"], raw)
    except ConfigError as err:
        raise ServiceValidationError(str(err)) from err


async def _async_handle_start_sleep(call: ServiceCall) -> None:
    """Start the sleep timer of a person."""
    manager = _manager(call.hass)
    if manager is None:
        raise ServiceValidationError("RoomFlow Family is not set up")
    try:
        await manager.async_start_sleep(call.data["person"], _local_naive(call.data.get("time")))
    except ConfigError as err:
        raise ServiceValidationError(str(err)) from err


async def _async_handle_stop_sleep(call: ServiceCall) -> None:
    """Stop the sleep timer of a person."""
    manager = _manager(call.hass)
    if manager is None:
        raise ServiceValidationError("RoomFlow Family is not set up")
    try:
        await manager.async_stop_sleep(call.data["person"], _local_naive(call.data.get("time")))
    except ConfigError as err:
        raise ServiceValidationError(str(err)) from err


async def _async_handle_feeding(call: ServiceCall) -> None:
    """Start or stop the breastfeeding or pumping timer of a person."""
    manager = _manager(call.hass)
    if manager is None:
        raise ServiceValidationError("RoomFlow Family is not set up")
    moment = _local_naive(call.data.get("time"))
    try:
        if call.service == SERVICE_START_FEEDING:
            await manager.async_start_feeding(call.data["person"], call.data.get("side"), moment)
        elif call.service == SERVICE_START_PUMPING:
            await manager.async_start_pumping(call.data["person"], call.data.get("side"), moment)
        elif call.service == SERVICE_STOP_PUMPING:
            await manager.async_stop_feeding(call.data["person"], moment, "pumping")
        else:
            await manager.async_stop_feeding(call.data["person"], moment)
    except ConfigError as err:
        raise ServiceValidationError(str(err)) from err


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Register the websocket API, the service and the static frontend files once."""
    async_register_websocket_commands(hass)
    hass.services.async_register(
        DOMAIN, SERVICE_ADD_MEASUREMENT, _async_handle_add_measurement, schema=_ADD_MEASUREMENT_SCHEMA
    )
    hass.services.async_register(
        DOMAIN, SERVICE_ADD_DIARY_EVENT, _async_handle_add_diary_event, schema=_ADD_DIARY_EVENT_SCHEMA
    )
    hass.services.async_register(DOMAIN, SERVICE_START_SLEEP, _async_handle_start_sleep, schema=_SLEEP_SCHEMA)
    hass.services.async_register(DOMAIN, SERVICE_STOP_SLEEP, _async_handle_stop_sleep, schema=_SLEEP_SCHEMA)
    hass.services.async_register(DOMAIN, SERVICE_START_FEEDING, _async_handle_feeding, schema=_FEEDING_SCHEMA)
    hass.services.async_register(DOMAIN, SERVICE_STOP_FEEDING, _async_handle_feeding, schema=_SLEEP_SCHEMA)
    hass.services.async_register(DOMAIN, SERVICE_START_PUMPING, _async_handle_feeding, schema=_FEEDING_SCHEMA)
    hass.services.async_register(DOMAIN, SERVICE_STOP_PUMPING, _async_handle_feeding, schema=_SLEEP_SCHEMA)
    if not hass.data.get(_STATIC_REGISTERED):
        await hass.http.async_register_static_paths(
            [StaticPathConfig(STATIC_URL, str(_FRONTEND_DIR), cache_headers=False)]
        )
        # The dashboard card is loaded on every dashboard so that it needs no manual resource entry.
        frontend.add_extra_js_url(hass, f"{STATIC_URL}/{CARD_MODULE}?v={VERSION}")
        hass.data[_STATIC_REGISTERED] = True
    return True


@callback
def _async_remove_stale_devices(
    hass: HomeAssistant, entry: RoomFlowFamilyConfigEntry, manager: RoomFlowFamilyManager
) -> None:
    """Remove the devices of people who were deleted or whose sensors were switched off."""
    wanted = {f"{entry.entry_id}_{pid}" for pid, view in manager.views.items() if view["sensors"]}
    registry = dr.async_get(hass)
    for device in dr.async_entries_for_config_entry(registry, entry.entry_id):
        identifiers = {value for domain, value in device.identifiers if domain == DOMAIN}
        if identifiers and not identifiers & wanted:
            registry.async_remove_device(device.id)


async def async_setup_entry(hass: HomeAssistant, entry: RoomFlowFamilyConfigEntry) -> bool:
    """Start the manager and register the panel."""
    manager = RoomFlowFamilyManager(hass)
    await manager.async_start()
    entry.runtime_data = manager

    await panel_custom.async_register_panel(
        hass,
        webcomponent_name=PANEL_ELEMENT,
        frontend_url_path=PANEL_URL_PATH,
        module_url=f"{STATIC_URL}/roomflow-family-panel.js?v={VERSION}",
        sidebar_title="RoomFlow Family",
        sidebar_icon="mdi:baby-carriage",
        require_admin=False,
        config={},
        embed_iframe=False,
    )

    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    entry.async_on_unload(manager.add_listener(lambda: _async_remove_stale_devices(hass, entry, manager)))

    notifier = TimerNotifier(
        hass,
        manager,
        {
            "sleep": entry.options.get(CONF_NOTIFY_SLEEP, []),
            "feeding": entry.options.get(CONF_NOTIFY_FEEDING, []),
            "pumping": entry.options.get(CONF_NOTIFY_FEEDING, []),
            "reminder": entry.options.get(CONF_NOTIFY_REMINDERS, []),
        },
    )
    notifier.start()
    entry.async_on_unload(notifier.stop)
    # Changed notification targets take effect by reloading the entry.
    entry.async_on_unload(entry.add_update_listener(_async_reload_entry))
    return True


async def _async_reload_entry(hass: HomeAssistant, entry: RoomFlowFamilyConfigEntry) -> None:
    await hass.config_entries.async_reload(entry.entry_id)


async def async_unload_entry(hass: HomeAssistant, entry: RoomFlowFamilyConfigEntry) -> bool:
    """Stop the manager and remove the panel."""
    unloaded = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if unloaded:
        await entry.runtime_data.async_stop()
        frontend.async_remove_panel(hass, PANEL_URL_PATH)
    return unloaded
