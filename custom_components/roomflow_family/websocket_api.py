"""Websocket commands used by the panel and the dashboard card.

Everyone who can open the panel may read the data and add or change measurements; people (profiles) can only be
managed by administrators.
"""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback

from .const import DOMAIN, PERCENTILE_METRICS, SEX_FEMALE, SEX_MALE
from .growth import curves
from .manager import RoomFlowFamilyManager
from .model import ConfigError


def _manager(hass: HomeAssistant) -> RoomFlowFamilyManager | None:
    for entry in hass.config_entries.async_entries(DOMAIN):
        manager = getattr(entry, "runtime_data", None)
        if manager is not None:
            return manager
    return None


def async_register_websocket_commands(hass: HomeAssistant) -> None:
    """Register all commands of this integration."""
    websocket_api.async_register_command(hass, ws_get_state)
    websocket_api.async_register_command(hass, ws_subscribe)
    websocket_api.async_register_command(hass, ws_get_curves)
    websocket_api.async_register_command(hass, ws_save_entry)
    websocket_api.async_register_command(hass, ws_delete_entry)
    websocket_api.async_register_command(hass, ws_save_event)
    websocket_api.async_register_command(hass, ws_delete_event)
    websocket_api.async_register_command(hass, ws_save_person)
    websocket_api.async_register_command(hass, ws_delete_person)
    websocket_api.async_register_command(hass, ws_get_events)
    websocket_api.async_register_command(hass, ws_save_medicine)
    websocket_api.async_register_command(hass, ws_delete_medicine)
    websocket_api.async_register_command(hass, ws_save_reminder)
    websocket_api.async_register_command(hass, ws_set_photo)
    websocket_api.async_register_command(hass, ws_delete_reminder)


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/get_state", vol.Optional("language"): str})
@websocket_api.async_response
async def ws_get_state(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Return all people with their derived values and entries."""
    manager = _manager(hass)
    if manager is None:
        connection.send_error(msg["id"], "not_loaded", "RoomFlow Family is not loaded")
        return
    snapshot = manager.snapshot(msg.get("language"))
    user = connection.user
    users: list[dict[str, str]] = []
    if user.is_admin:
        users = [
            {"id": candidate.id, "name": candidate.name or ""}
            for candidate in await hass.auth.async_get_users()
            if candidate.is_active and not candidate.system_generated
        ]
    snapshot.update({"current_user_id": user.id, "is_admin": user.is_admin, "users": users})
    connection.send_result(msg["id"], snapshot)


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/subscribe"})
@websocket_api.async_response
async def ws_subscribe(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Tell the client whenever the data changed so that it can reload."""
    manager = _manager(hass)
    if manager is None:
        connection.send_error(msg["id"], "not_loaded", "RoomFlow Family is not loaded")
        return

    @callback
    def forward() -> None:
        connection.send_message(websocket_api.event_message(msg["id"], {"changed": True}))

    connection.subscriptions[msg["id"]] = manager.add_listener(forward)
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/get_curves",
        vol.Required("metric"): vol.In(PERCENTILE_METRICS),
        vol.Required("sex"): vol.In((SEX_MALE, SEX_FEMALE)),
    }
)
@websocket_api.async_response
async def ws_get_curves(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Return the WHO reference curves for a metric and sex."""
    connection.send_result(msg["id"], curves(msg["metric"], msg["sex"]))


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/save_entry", vol.Required("person_id"): str, vol.Required("entry"): dict}
)
@websocket_api.async_response
async def ws_save_entry(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Add or change a measurement entry."""
    manager = _manager(hass)
    if manager is None:
        connection.send_error(msg["id"], "not_loaded", "RoomFlow Family is not loaded")
        return
    try:
        entry = await manager.async_save_entry(msg["person_id"], msg["entry"])
    except ConfigError as err:
        connection.send_error(msg["id"], "invalid_config", str(err))
        return
    connection.send_result(msg["id"], {"entry": entry})


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/delete_entry", vol.Required("person_id"): str, vol.Required("entry_id"): str}
)
@websocket_api.async_response
async def ws_delete_entry(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Delete a measurement entry."""
    manager = _manager(hass)
    if manager is None:
        connection.send_error(msg["id"], "not_loaded", "RoomFlow Family is not loaded")
        return
    await manager.async_delete_entry(msg["person_id"], msg["entry_id"])
    connection.send_result(msg["id"], {})


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/save_event", vol.Required("person_id"): str, vol.Required("event"): dict}
)
@websocket_api.async_response
async def ws_save_event(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Add or change a diary event."""
    manager = _manager(hass)
    if manager is None:
        connection.send_error(msg["id"], "not_loaded", "RoomFlow Family is not loaded")
        return
    try:
        event = await manager.async_save_event(msg["person_id"], msg["event"])
    except ConfigError as err:
        connection.send_error(msg["id"], "invalid_config", str(err))
        return
    connection.send_result(msg["id"], {"event": event})


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/delete_event", vol.Required("person_id"): str, vol.Required("event_id"): str}
)
@websocket_api.async_response
async def ws_delete_event(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Delete a diary event."""
    manager = _manager(hass)
    if manager is None:
        connection.send_error(msg["id"], "not_loaded", "RoomFlow Family is not loaded")
        return
    await manager.async_delete_event(msg["person_id"], msg["event_id"])
    connection.send_result(msg["id"], {})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/save_person", vol.Required("person"): dict})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_save_person(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Add or change a person."""
    manager = _manager(hass)
    if manager is None:
        connection.send_error(msg["id"], "not_loaded", "RoomFlow Family is not loaded")
        return
    try:
        person = await manager.async_save_person(msg["person"])
    except ConfigError as err:
        connection.send_error(msg["id"], "invalid_config", str(err))
        return
    connection.send_result(msg["id"], {"person": person})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/delete_person", vol.Required("person_id"): str})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_delete_person(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Delete a person with all their entries."""
    manager = _manager(hass)
    if manager is None:
        connection.send_error(msg["id"], "not_loaded", "RoomFlow Family is not loaded")
        return
    await manager.async_delete_person(msg["person_id"])
    connection.send_result(msg["id"], {})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/get_events", vol.Required("person_id"): str})
@websocket_api.async_response
async def ws_get_events(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """All diary events of a person, for the history beyond the recent days."""
    manager = _manager(hass)
    if manager is None:
        connection.send_error(msg["id"], "not_loaded", "RoomFlow Family is not loaded")
        return
    connection.send_result(msg["id"], {"events": manager.events(msg["person_id"])})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/save_medicine", vol.Required("medicine"): dict})
@websocket_api.async_response
async def ws_save_medicine(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Add or change a medicine of the medicine cabinet."""
    manager = _manager(hass)
    if manager is None:
        connection.send_error(msg["id"], "not_loaded", "RoomFlow Family is not loaded")
        return
    try:
        medicine = await manager.async_save_medicine(msg["medicine"])
    except ConfigError as err:
        connection.send_error(msg["id"], "invalid_config", str(err))
        return
    connection.send_result(msg["id"], {"medicine": medicine})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/delete_medicine", vol.Required("medicine_id"): str})
@websocket_api.async_response
async def ws_delete_medicine(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Delete a medicine of the medicine cabinet (recorded doses stay)."""
    manager = _manager(hass)
    if manager is None:
        connection.send_error(msg["id"], "not_loaded", "RoomFlow Family is not loaded")
        return
    await manager.async_delete_medicine(msg["medicine_id"])
    connection.send_result(msg["id"], {})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/save_reminder", vol.Required("reminder"): dict})
@websocket_api.async_response
async def ws_save_reminder(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Add or change a reminder."""
    manager = _manager(hass)
    if manager is None:
        connection.send_error(msg["id"], "not_loaded", "RoomFlow Family is not loaded")
        return
    try:
        reminder = await manager.async_save_reminder(msg["reminder"])
    except ConfigError as err:
        connection.send_error(msg["id"], "invalid_config", str(err))
        return
    connection.send_result(msg["id"], {"reminder": reminder})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/delete_reminder", vol.Required("reminder_id"): str})
@websocket_api.async_response
async def ws_delete_reminder(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Delete a reminder."""
    manager = _manager(hass)
    if manager is None:
        connection.send_error(msg["id"], "not_loaded", "RoomFlow Family is not loaded")
        return
    await manager.async_delete_reminder(msg["reminder_id"])
    connection.send_result(msg["id"], {})


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/set_photo", vol.Required("person_id"): str, vol.Optional("photo"): vol.Any(str, None)}
)
@websocket_api.async_response
async def ws_set_photo(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Set or remove the photo of a person."""
    manager = _manager(hass)
    if manager is None:
        connection.send_error(msg["id"], "not_loaded", "RoomFlow Family is not loaded")
        return
    try:
        await manager.async_set_photo(msg["person_id"], msg.get("photo"))
    except ConfigError as err:
        connection.send_error(msg["id"], "invalid_config", str(err))
        return
    connection.send_result(msg["id"], {})
