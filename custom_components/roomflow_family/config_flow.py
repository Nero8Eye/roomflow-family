"""Config flow: a single instance; people and data are managed in the panel, the options choose notified phones."""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.config_entries import ConfigEntry, ConfigFlow, ConfigFlowResult, OptionsFlow
from homeassistant.core import callback
from homeassistant.helpers.selector import SelectSelector, SelectSelectorConfig, SelectSelectorMode

from .const import CONF_NOTIFY_FEEDING, CONF_NOTIFY_REMINDERS, CONF_NOTIFY_SLEEP, DOMAIN


class RoomFlowFamilyConfigFlow(ConfigFlow, domain=DOMAIN):
    """Handle the setup of RoomFlow Family."""

    VERSION = 1

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        await self.async_set_unique_id(DOMAIN)
        self._abort_if_unique_id_configured()
        if user_input is not None:
            return self.async_create_entry(title="RoomFlow Family", data={})
        return self.async_show_form(step_id="user")

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> RoomFlowFamilyOptionsFlow:
        return RoomFlowFamilyOptionsFlow()


class RoomFlowFamilyOptionsFlow(OptionsFlow):
    """Choose the phones (notify services of the companion app) that get the timer notifications."""

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            return self.async_create_entry(data=user_input)
        services = sorted(self.hass.services.async_services().get("notify", {}))
        # Companion apps first; other notify services stay selectable, and custom values are allowed.
        options = [s for s in services if s.startswith("mobile_app_")] + [s for s in services if not s.startswith("mobile_app_") and s not in ("notify", "persistent_notification", "send_message")]
        selector = SelectSelector(SelectSelectorConfig(options=options, multiple=True, custom_value=True, mode=SelectSelectorMode.DROPDOWN))
        current = self.config_entry.options
        schema = vol.Schema(
            {
                vol.Optional(CONF_NOTIFY_SLEEP, default=current.get(CONF_NOTIFY_SLEEP, [])): selector,
                vol.Optional(CONF_NOTIFY_FEEDING, default=current.get(CONF_NOTIFY_FEEDING, [])): selector,
                vol.Optional(CONF_NOTIFY_REMINDERS, default=current.get(CONF_NOTIFY_REMINDERS, [])): selector,
            }
        )
        return self.async_show_form(step_id="init", data_schema=schema)
