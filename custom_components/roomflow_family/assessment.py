"""Plain-language assessment of a body temperature by age group and measuring site (no Home Assistant imports).

The limits are general guidance values, not a diagnosis; they are kept in one table so that they are easy to adjust.
"""

from __future__ import annotations

from .const import TEMPERATURE_SITES

# Age groups: babies and toddlers (under 3 years), children (under 18) and adults.
YOUNG_DAYS = 1096
CHILD_DAYS = 6574

# Per age group and site: (too low below, elevated from, fever from) in degrees Celsius.
# Under the arm the readings are about 0.5 degrees lower, so all limits are 0.5 lower there.
_LIMITS: dict[str, dict[str, tuple[float, float, float]]] = {
    "young": {
        "rectal": (36.5, 37.5, 38.0),
        "ear": (36.0, 37.5, 38.0),
        "mouth": (36.0, 37.5, 38.0),
        "forehead": (36.0, 37.5, 38.0),
        "armpit": (35.5, 37.0, 37.5),
    },
    "child": {
        "rectal": (36.5, 37.5, 38.0),
        "ear": (36.0, 37.5, 38.0),
        "mouth": (36.0, 37.5, 38.0),
        "forehead": (36.0, 37.5, 38.0),
        "armpit": (35.5, 37.0, 37.5),
    },
    "adult": {
        "rectal": (36.5, 37.5, 38.0),
        "ear": (36.0, 37.3, 38.0),
        "mouth": (36.0, 37.3, 38.0),
        "forehead": (36.0, 37.3, 38.0),
        "armpit": (35.5, 36.8, 37.5),
    },
}

# A fever from this much above the fever limit counts as a high fever.
HIGH_FEVER_MARGIN = 1.5

# A fever in a baby younger than three months needs medical advice right away.
INFANT_DAYS = 90


def age_group(age_days: int | None) -> str:
    """"young" (under 3 years), "child" (under 18) or "adult"; an unknown age counts as adult."""
    if age_days is None:
        return "adult"
    if age_days < YOUNG_DAYS:
        return "young"
    return "child" if age_days < CHILD_DAYS else "adult"


def default_site(group: str) -> str:
    """The site assumed when none was recorded: rectal for babies and toddlers, otherwise in the ear."""
    return "rectal" if group == "young" else "ear"


def temperature_status(value: float, age_days: int | None = None, site: str | None = None) -> dict[str, object]:
    """Class ("low", "normal", "elevated", "fever", "high_fever"), the site used and an alert for a fever under 3 months."""
    group = age_group(age_days)
    used = site if site in TEMPERATURE_SITES else default_site(group)
    low, elevated, fever = _LIMITS[group][used]
    if value < low:
        status = "low"
    elif value < elevated:
        status = "normal"
    elif value < fever:
        status = "elevated"
    elif value < fever + HIGH_FEVER_MARGIN:
        status = "fever"
    else:
        status = "high_fever"
    infant_alert = age_days is not None and age_days < INFANT_DAYS and status in ("fever", "high_fever")
    return {"status": status, "infant_alert": infant_alert, "site": used, "group": group, "site_given": site in TEMPERATURE_SITES}
