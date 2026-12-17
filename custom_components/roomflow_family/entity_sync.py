"""Helper for entities that appear and disappear together with the stored data."""

from __future__ import annotations

from collections.abc import Callable, Hashable
from typing import Any, Protocol

from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .manager import RoomFlowFamilyManager


class DynamicEntity(Protocol):
    """Entity that can be updated when its specification changes."""

    entity_id: str

    def update_spec(self, spec: Any) -> None: ...


@callback
def setup_dynamic_entities(
    hass: HomeAssistant,
    manager: RoomFlowFamilyManager,
    async_add_entities: AddConfigEntryEntitiesCallback,
    wanted: Callable[[RoomFlowFamilyManager], dict[Hashable, Any]],
    factory: Callable[[Hashable, Any], DynamicEntity],
) -> Callable[[], None]:
    """Create, update and remove entities whenever the data changes.

    Returns the sync callback; register it with `manager.add_listener` to follow later changes.
    """
    known: dict[Hashable, DynamicEntity] = {}

    @callback
    def sync() -> None:
        specs = wanted(manager)
        registry = er.async_get(hass)
        for key in [k for k in known if k not in specs]:
            entity = known.pop(key)
            if entity.entity_id:
                registry.async_remove(entity.entity_id)

        new: list[DynamicEntity] = []
        for key, spec in specs.items():
            entity = known.get(key)
            if entity is None:
                entity = factory(key, spec)
                known[key] = entity
                new.append(entity)
            else:
                entity.update_spec(spec)
        if new:
            async_add_entities(new)  # type: ignore[arg-type]

    sync()
    return sync
