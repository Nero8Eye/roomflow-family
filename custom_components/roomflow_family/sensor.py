"""Sensors per person: age, latest measurements, percentiles and the progress of a pregnancy."""

from __future__ import annotations

from collections.abc import Callable, Hashable
from dataclasses import dataclass
from datetime import date, datetime
from typing import Any

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorEntityDescription,
    SensorStateClass,
)
from homeassistant.const import PERCENTAGE, UnitOfLength, UnitOfMass, UnitOfTemperature, UnitOfTime
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback
from homeassistant.helpers.typing import StateType
from homeassistant.util import dt as dt_util

from . import RoomFlowFamilyConfigEntry
from .const import DOMAIN, FETAL_METRICS, METRIC_ORDER, METRIC_UNITS, PERCENTILE_METRICS
from .entity_sync import setup_dynamic_entities
from .manager import RoomFlowFamilyManager

PREGNANCY_KEYS = ("due_date", "gestational_age", "days_to_due", "pregnancy_progress", "trimester", "size_comparison")

_METRIC_ICONS = {
    "height": "mdi:human-male-height",
    "weight": "mdi:scale-bathroom",
    "shoe": "mdi:shoe-sneaker",
    "bra": "mdi:hanger",
    "top": "mdi:tshirt-crew",
    "pants": "mdi:hanger",
    "pants_length": "mdi:ruler",
    "shoe_heels": "mdi:shoe-heel",
    "ring_left": "mdi:ring",
    "ring_right": "mdi:ring",
    "jacket": "mdi:coat-rack",
    "dress": "mdi:hanger",
    "underwear": "mdi:hanger",
    "socks": "mdi:socks",
    "gloves": "mdi:hand-back-right",
    "hat": "mdi:hat-fedora",
    "fetal_weight": "mdi:baby-face-outline",
    "fetal_length": "mdi:baby-face-outline",
    "fetal_head": "mdi:baby-face-outline",
    "fetal_belly": "mdi:baby-face-outline",
    "fetal_bpd": "mdi:baby-face-outline",
    "fetal_femur": "mdi:baby-face-outline",
    "fetal_heartrate": "mdi:heart-pulse",
    "fetal_fluid": "mdi:water",
    "temperature": "mdi:thermometer",
    "bp_systolic": "mdi:heart-pulse",
    "bp_diastolic": "mdi:heart-pulse",
    "heart_rate": "mdi:heart-pulse",
    "resting_pulse": "mdi:heart",
    "diaper_size": "mdi:baby",
}
_DEFAULT_METRIC_ICON = "mdi:tape-measure"

_LENGTH_METRICS = tuple(
    key for key, unit in METRIC_UNITS.items() if unit == "cm"
)


# Measured values with their own unit (blood pressure, heart rate, millimetres) that have no device class.
_PLAIN_UNIT_METRICS = tuple(key for key, unit in METRIC_UNITS.items() if unit in ("mmHg", "bpm", "mm"))


@dataclass(frozen=True, kw_only=True)
class FamilySensorDescription(SensorEntityDescription):
    """Describes one sensor of a person; the functions read the derived view of that person."""

    value_fn: Callable[[dict[str, Any]], StateType | date]
    attrs_fn: Callable[[dict[str, Any]], dict[str, Any]] | None = None


def _compact(attrs: dict[str, Any]) -> dict[str, Any]:
    return {key: value for key, value in attrs.items() if value is not None}


def _metric_description(metric: str) -> FamilySensorDescription:
    device_class = None
    unit = None
    if metric == "weight":
        device_class, unit = SensorDeviceClass.WEIGHT, UnitOfMass.KILOGRAMS
    elif metric == "fetal_weight":
        device_class, unit = SensorDeviceClass.WEIGHT, UnitOfMass.GRAMS
    elif metric == "temperature":
        device_class, unit = SensorDeviceClass.TEMPERATURE, UnitOfTemperature.CELSIUS
    elif metric in _LENGTH_METRICS:
        device_class, unit = SensorDeviceClass.DISTANCE, UnitOfLength.CENTIMETERS
    elif metric in _PLAIN_UNIT_METRICS:
        unit = METRIC_UNITS[metric]

    def value(view: dict[str, Any]) -> StateType:
        latest = view["latest"].get(metric)
        return latest["value"] if latest else None

    def attrs(view: dict[str, Any]) -> dict[str, Any]:
        latest = view["latest"].get(metric)
        if not latest:
            return {}
        return _compact(
            {
                "date": latest["date"],
                "previous": latest["previous"],
                "change": latest["change"],
                "percentile": latest.get("percentile"),
                "z_score": latest.get("z"),
                "assessment": latest.get("status"),
                "measuring_site": latest.get("site"),
                "infant_alert": latest.get("infant_alert") or None,
            }
        )

    return FamilySensorDescription(
        key=f"metric_{metric}",
        translation_key=metric,
        icon=_METRIC_ICONS.get(metric, _DEFAULT_METRIC_ICON),
        device_class=device_class,
        native_unit_of_measurement=unit,
        state_class=SensorStateClass.MEASUREMENT if (device_class or unit) else None,
        suggested_display_precision=1 if (device_class or unit) else None,
        value_fn=value,
        attrs_fn=attrs,
    )


def _percentile_description(metric: str) -> FamilySensorDescription:
    def value(view: dict[str, Any]) -> StateType:
        latest = view["latest"].get(metric)
        return latest.get("percentile") if latest else None

    def attrs(view: dict[str, Any]) -> dict[str, Any]:
        latest = view["latest"].get(metric)
        if not latest or "percentile" not in latest:
            return {}
        return {"z_score": latest["z"], "date": latest["date"]}

    return FamilySensorDescription(
        key=f"percentile_{metric}",
        translation_key=f"percentile_{metric}",
        icon="mdi:chart-bell-curve",
        native_unit_of_measurement=PERCENTAGE,
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=1,
        value_fn=value,
        attrs_fn=attrs,
    )


def _age_attributes(view: dict[str, Any]) -> dict[str, Any]:
    age = view["age"]
    if age is None:
        return {}
    return {
        "birth_date": view["birth_date"],
        "age_days": age["total_days"],
        "age_months": age["months_float"],
        "age_years": round(age["total_days"] / 365.25, 2),
    }


def _pregnancy(view: dict[str, Any], key: str) -> Any:
    pregnancy = view["pregnancy"]
    return pregnancy[key] if pregnancy else None


def _pregnancy_attributes(view: dict[str, Any]) -> dict[str, Any]:
    pregnancy = view["pregnancy"]
    if not pregnancy:
        return {}
    return {
        "days": pregnancy["days"],
        "week_label": pregnancy["week_label"],
        "status": pregnancy["status"],
        "trimester": pregnancy["trimester"],
    }


def _diary(view: dict[str, Any], key: str) -> Any:
    diary = view["diary"]
    return diary["today"][key] if diary else None


def _diary_time(view: dict[str, Any], key: str) -> datetime | None:
    diary = view["diary"]
    value = diary[key] if diary else None
    return dt_util.as_utc(datetime.fromisoformat(value)) if value else None


def _sleep_next_time(view: dict[str, Any]) -> datetime | None:
    forecast = view["diary"]["sleep"]["next"] if view["diary"] else None
    return dt_util.as_utc(datetime.fromisoformat(forecast["time"])) if forecast else None


def _sleep_next_attrs(view: dict[str, Any]) -> dict[str, Any]:
    forecast = view["diary"]["sleep"]["next"] if view["diary"] else None
    if not forecast:
        return {}
    return {key: forecast[key] for key in ("earliest", "latest", "type", "basis", "overdue")}


def _sleep_state_attrs(view: dict[str, Any]) -> dict[str, Any]:
    sleep = view["diary"]["sleep"] if view["diary"] else None
    if not sleep:
        return {}
    attrs: dict[str, Any] = {
        "since": sleep["since"],
        "naps_today": sleep["naps_today"],
        "usual_bedtime": sleep["bedtime"],
        "wake_window_minutes": sleep["wake_window"]["used"],
        "expected_wake": sleep["expected_wake"],
    }
    average = sleep["stats"]["average"]
    if average:
        attrs["average_sleep_hours"] = round(average["total"] / 60, 1)
        attrs["average_naps"] = average["naps"]
        attrs["sleep_assessment"] = sleep["stats"]["status"]
    return attrs


def _next_dose(view: dict[str, Any]) -> dict[str, Any] | None:
    """The medicine of the last 24 hours whose next dose comes first; with none pending, the one allowed most recently."""
    status = view["diary"]["medication"] if view["diary"] else []
    timed = [item for item in status if item["next_allowed"]]
    pending = [item for item in timed if not item["allowed_now"]]
    if pending:
        return min(pending, key=lambda item: item["next_allowed"])
    return max(timed, key=lambda item: item["next_allowed"]) if timed else None


def _next_dose_time(view: dict[str, Any]) -> datetime | None:
    item = _next_dose(view)
    return dt_util.as_utc(datetime.fromisoformat(item["next_allowed"])) if item else None


def _next_dose_attrs(view: dict[str, Any]) -> dict[str, Any]:
    item = _next_dose(view)
    status = view["diary"]["medication"] if view["diary"] else []
    attrs: dict[str, Any] = {
        "medicines_24h": [
            {key: entry[key] for key in ("label", "dose", "last", "count_24h", "next_allowed", "allowed_now", "limit_reached")}
            for entry in status
        ]
    }
    if item:
        attrs.update({"medicine": item["label"], "dose": item["dose"], "last_dose": item["last"], "allowed_now": item["allowed_now"], "limit_reached": item["limit_reached"]})
    return attrs


DIARY_KEYS = (
    "diary_feedings_today",
    "diary_milk_today",
    "diary_wet_diapers_today",
    "diary_stools_today",
    "diary_sleep_today",
    "diary_last_feeding",
    "diary_last_diaper",
    "diary_next_sleep",
    "diary_sleep_state",
    "diary_feeding_state",
)

_STATIC_DESCRIPTIONS: dict[str, FamilySensorDescription] = {
    "diary_feedings_today": FamilySensorDescription(
        key="diary_feedings_today",
        translation_key="diary_feedings_today",
        icon="mdi:baby-bottle-outline",
        state_class=SensorStateClass.MEASUREMENT,
        value_fn=lambda view: _diary(view, "feedings"),
    ),
    "diary_milk_today": FamilySensorDescription(
        key="diary_milk_today",
        translation_key="diary_milk_today",
        icon="mdi:cup",
        native_unit_of_measurement="mL",
        state_class=SensorStateClass.MEASUREMENT,
        value_fn=lambda view: _diary(view, "milk_ml"),
    ),
    "diary_wet_diapers_today": FamilySensorDescription(
        key="diary_wet_diapers_today",
        translation_key="diary_wet_diapers_today",
        icon="mdi:water",
        state_class=SensorStateClass.MEASUREMENT,
        value_fn=lambda view: _diary(view, "wet_diapers"),
    ),
    "diary_stools_today": FamilySensorDescription(
        key="diary_stools_today",
        translation_key="diary_stools_today",
        icon="mdi:emoticon-poop",
        state_class=SensorStateClass.MEASUREMENT,
        value_fn=lambda view: _diary(view, "stools"),
    ),
    "diary_sleep_today": FamilySensorDescription(
        key="diary_sleep_today",
        translation_key="diary_sleep_today",
        icon="mdi:sleep",
        device_class=SensorDeviceClass.DURATION,
        native_unit_of_measurement=UnitOfTime.HOURS,
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=1,
        value_fn=lambda view: round(_diary(view, "sleep_minutes") / 60, 2) if view["diary"] else None,
    ),
    "diary_last_feeding": FamilySensorDescription(
        key="diary_last_feeding",
        translation_key="diary_last_feeding",
        icon="mdi:baby-bottle",
        device_class=SensorDeviceClass.TIMESTAMP,
        value_fn=lambda view: _diary_time(view, "last_feeding"),
    ),
    "diary_last_diaper": FamilySensorDescription(
        key="diary_last_diaper",
        translation_key="diary_last_diaper",
        icon="mdi:baby",
        device_class=SensorDeviceClass.TIMESTAMP,
        value_fn=lambda view: _diary_time(view, "last_diaper"),
    ),
    "medication_next_dose": FamilySensorDescription(
        key="medication_next_dose",
        translation_key="medication_next_dose",
        icon="mdi:pill-multiple",
        device_class=SensorDeviceClass.TIMESTAMP,
        value_fn=lambda view: _next_dose_time(view),
        attrs_fn=lambda view: _next_dose_attrs(view),
    ),
    "diary_feeding_state": FamilySensorDescription(
        key="diary_feeding_state",
        translation_key="diary_feeding_state",
        icon="mdi:mother-nurse",
        device_class=SensorDeviceClass.ENUM,
        options=["feeding", "idle"],
        value_fn=lambda view: ("feeding" if view["diary"]["feeding_running"] else "idle") if view["diary"] else None,
        attrs_fn=lambda view: (
            {"since": view["diary"]["feeding_running"]["since"], "side": view["diary"]["feeding_running"]["side"]}
            if view["diary"] and view["diary"]["feeding_running"]
            else {"suggested_side": view["diary"]["suggested_side"]} if view["diary"] else {}
        ),
    ),
    "diary_next_sleep": FamilySensorDescription(
        key="diary_next_sleep",
        translation_key="diary_next_sleep",
        icon="mdi:sleep",
        device_class=SensorDeviceClass.TIMESTAMP,
        value_fn=lambda view: _sleep_next_time(view),
        attrs_fn=lambda view: _sleep_next_attrs(view),
    ),
    "diary_sleep_state": FamilySensorDescription(
        key="diary_sleep_state",
        translation_key="diary_sleep_state",
        icon="mdi:power-sleep",
        device_class=SensorDeviceClass.ENUM,
        options=["sleeping", "awake", "unknown"],
        value_fn=lambda view: view["diary"]["sleep"]["state"] if view["diary"] else None,
        attrs_fn=lambda view: _sleep_state_attrs(view),
    ),
    "age": FamilySensorDescription(
        key="age",
        translation_key="age",
        icon="mdi:cake-variant",
        value_fn=lambda view: view["age_text"],
        attrs_fn=_age_attributes,
    ),
    "due_date": FamilySensorDescription(
        key="due_date",
        translation_key="due_date",
        device_class=SensorDeviceClass.DATE,
        icon="mdi:calendar-heart",
        value_fn=lambda view: date.fromisoformat(view["pregnancy"]["due_date"]) if view["pregnancy"] else None,
    ),
    "gestational_age": FamilySensorDescription(
        key="gestational_age",
        translation_key="gestational_age",
        native_unit_of_measurement=UnitOfTime.WEEKS,
        state_class=SensorStateClass.MEASUREMENT,
        icon="mdi:baby-carriage",
        value_fn=lambda view: _pregnancy(view, "weeks"),
        attrs_fn=_pregnancy_attributes,
    ),
    "days_to_due": FamilySensorDescription(
        key="days_to_due",
        translation_key="days_to_due",
        native_unit_of_measurement=UnitOfTime.DAYS,
        state_class=SensorStateClass.MEASUREMENT,
        icon="mdi:timer-sand",
        value_fn=lambda view: _pregnancy(view, "days_remaining"),
    ),
    "pregnancy_progress": FamilySensorDescription(
        key="pregnancy_progress",
        translation_key="pregnancy_progress",
        native_unit_of_measurement=PERCENTAGE,
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=1,
        icon="mdi:progress-clock",
        value_fn=lambda view: _pregnancy(view, "progress"),
    ),
    "trimester": FamilySensorDescription(
        key="trimester",
        translation_key="trimester",
        icon="mdi:timeline-clock-outline",
        value_fn=lambda view: _pregnancy(view, "trimester"),
    ),
    "size_comparison": FamilySensorDescription(
        key="size_comparison",
        translation_key="size_comparison",
        icon="mdi:food-apple",
        value_fn=lambda view: _pregnancy(view, "fruit_name"),
    ),
}


def describe(key: str) -> FamilySensorDescription:
    """Description for a sensor key such as 'age', 'metric_weight' or 'percentile_head'."""
    if key in _STATIC_DESCRIPTIONS:
        return _STATIC_DESCRIPTIONS[key]
    kind, _, metric = key.partition("_")
    if kind == "metric":
        return _metric_description(metric)
    return _percentile_description(metric)


def wanted_sensors(manager: RoomFlowFamilyManager) -> dict[Hashable, str]:
    """Sensor keys per person (mapped to the person's name) for everyone who has sensors enabled."""
    wanted: dict[Hashable, str] = {}
    for person_id, view in manager.views.items():
        if not view["sensors"]:
            continue
        name = view["name"]
        if view["status"] == "unborn":
            if view["pregnancy"]:
                for key in PREGNANCY_KEYS:
                    wanted[(person_id, key)] = name
            for metric in FETAL_METRICS:
                if metric in view["latest"]:
                    wanted[(person_id, f"metric_{metric}")] = name
            continue
        if view["age"] is not None:
            wanted[(person_id, "age")] = name
        if view["diary"] and view["diary"]["care_count"]:
            for key in DIARY_KEYS:
                wanted[(person_id, key)] = name
        if view["diary"] and view["diary"]["medication_count"]:
            wanted[(person_id, "medication_next_dose")] = name
        for metric in METRIC_ORDER:
            if metric in view["latest"] and metric not in FETAL_METRICS:
                wanted[(person_id, f"metric_{metric}")] = name
        for metric in PERCENTILE_METRICS:
            if metric in view["percentile_metrics"]:
                wanted[(person_id, f"percentile_{metric}")] = name
    return wanted


async def async_setup_entry(
    hass: HomeAssistant,
    entry: RoomFlowFamilyConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Create the sensors of all people and keep them in line with the stored data."""
    manager = entry.runtime_data
    sync = setup_dynamic_entities(
        hass,
        manager,
        async_add_entities,
        wanted_sensors,
        lambda key, name: FamilySensor(manager, entry.entry_id, key[0], key[1], name),  # type: ignore[index]
    )
    entry.async_on_unload(manager.add_listener(sync))


def person_identifier(entry_id: str, person_id: str) -> str:
    return f"{entry_id}_{person_id}"


class FamilySensor(SensorEntity):
    """A sensor showing one aspect of a person."""

    _attr_has_entity_name = True
    _attr_should_poll = False

    def __init__(
        self, manager: RoomFlowFamilyManager, entry_id: str, person_id: str, key: str, person_name: str
    ) -> None:
        self._manager = manager
        self._entry_id = entry_id
        self._person_id = person_id
        self._person_name = person_name
        self.entity_description = describe(key)
        self._attr_unique_id = f"{entry_id}_{person_id}_{key}"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, person_identifier(entry_id, person_id))},
            name=person_name,
            manufacturer="RoomFlow Family",
            entry_type=DeviceEntryType.SERVICE,
        )

    @property
    def _view(self) -> dict[str, Any] | None:
        return self._manager.views.get(self._person_id)

    @property
    def native_value(self) -> StateType | date:
        view = self._view
        return self.entity_description.value_fn(view) if view else None

    @property
    def extra_state_attributes(self) -> dict[str, Any] | None:
        view = self._view
        attrs_fn = self.entity_description.attrs_fn
        if view is None or attrs_fn is None:
            return None
        return attrs_fn(view) or None

    async def async_added_to_hass(self) -> None:
        self.async_on_remove(self._manager.add_listener(self._handle_update))

    @callback
    def _handle_update(self) -> None:
        self.async_write_ha_state()

    @callback
    def update_spec(self, spec: str) -> None:
        """Follow a renamed person by renaming the device."""
        if spec == self._person_name:
            return
        self._person_name = spec
        if self.hass is None:
            return
        registry = dr.async_get(self.hass)
        device = registry.async_get_device(
            identifiers={(DOMAIN, person_identifier(self._entry_id, self._person_id))}
        )
        if device is not None:
            registry.async_update_device(device.id, name=spec)
