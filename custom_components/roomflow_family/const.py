"""Constants shared by the RoomFlow Family integration (free of Home Assistant imports)."""

from __future__ import annotations

DOMAIN = "roomflow_family"
VERSION = "0.9.0"

STORAGE_KEY = "roomflow_family.data"
STORAGE_VERSION = 1

PANEL_URL_PATH = "roomflow-family"
STATIC_URL = "/roomflow_family_static"
PANEL_ELEMENT = "roomflow-family-panel"
CARD_MODULE = "roomflow-family-card.js"

SEX_FEMALE = "female"
SEX_MALE = "male"
SEX_UNKNOWN = "unknown"
SEXES = (SEX_FEMALE, SEX_MALE, SEX_UNKNOWN)

MAX_PEOPLE = 24
MAX_ENTRIES_PER_PERSON = 3000
MAX_NAME_LENGTH = 40
MAX_NOTE_LENGTH = 200

# Mean length of a month in days, used to turn an age in days into months for the growth tables.
DAYS_PER_MONTH = 30.4375

# Pregnancy is counted from the first day of the last menstrual period (Naegele's rule: 280 days).
PREGNANCY_DAYS = 280
TRIMESTER_2_START_WEEK = 14
TRIMESTER_3_START_WEEK = 28

# Numeric measurements with their plausible range (inclusive). Entries outside the range are rejected.
# The fetal_* metrics are ultrasound values of an unborn baby: weight in grams, biparietal diameter and femur length
# in millimetres, heart rate in beats per minute, the others in centimetres.
NUMERIC_METRICS: dict[str, tuple[float, float]] = {
    "height": (20.0, 260.0),
    "weight": (0.3, 400.0),
    "head": (20.0, 80.0),
    "neck": (15.0, 70.0),
    "shoulder": (10.0, 80.0),
    "chest": (20.0, 200.0),
    "underbust": (20.0, 200.0),
    "waist": (20.0, 250.0),
    "belly": (20.0, 250.0),
    "hip": (20.0, 250.0),
    "upper_arm": (8.0, 80.0),
    "wrist": (5.0, 40.0),
    "arm_length": (10.0, 100.0),
    "thigh": (15.0, 120.0),
    "knee": (10.0, 80.0),
    "calf": (10.0, 80.0),
    "ankle": (8.0, 50.0),
    "inseam": (10.0, 110.0),
    "temperature": (30.0, 45.0),
    "bp_systolic": (40.0, 260.0),
    "bp_diastolic": (20.0, 160.0),
    "heart_rate": (20.0, 260.0),
    "resting_pulse": (20.0, 220.0),
    "shoe": (15.0, 60.0),
    "shoe_heels": (15.0, 60.0),
    "ring_left": (30.0, 80.0),
    "ring_right": (30.0, 80.0),
    "pants_length": (10.0, 130.0),
    "fetal_weight": (1.0, 6000.0),
    "fetal_length": (1.0, 65.0),
    "fetal_head": (3.0, 40.0),
    "fetal_belly": (3.0, 45.0),
    "fetal_bpd": (5.0, 110.0),
    "fetal_femur": (3.0, 90.0),
    "fetal_heartrate": (60.0, 220.0),
    "fetal_fluid": (0.5, 40.0),
}

# Where a body temperature was measured (a field of the entry, not a metric).
TEMPERATURE_SITES = ("rectal", "ear", "mouth", "forehead", "armpit")

FETAL_METRICS = (
    "fetal_weight",
    "fetal_length",
    "fetal_head",
    "fetal_belly",
    "fetal_bpd",
    "fetal_femur",
    "fetal_heartrate",
    "fetal_fluid",
)

# Free-text sizes (bra "75B", top "M" or "92", trousers "W32" or "38") with their maximum length.
TEXT_METRICS: dict[str, int] = {
    "bra": 12,
    "top": 12,
    "jacket": 12,
    "dress": 12,
    "pants": 12,
    "underwear": 12,
    "socks": 12,
    "gloves": 12,
    "hat": 12,
    "diaper_size": 12,
}

METRIC_ORDER = (
    "height",
    "weight",
    "head",
    "neck",
    "shoulder",
    "chest",
    "underbust",
    "waist",
    "belly",
    "hip",
    "upper_arm",
    "wrist",
    "arm_length",
    "thigh",
    "knee",
    "calf",
    "ankle",
    "inseam",
    "temperature",
    "bp_systolic",
    "bp_diastolic",
    "heart_rate",
    "resting_pulse",
    "shoe",
    "shoe_heels",
    "ring_left",
    "ring_right",
    "bra",
    "top",
    "jacket",
    "dress",
    "pants",
    "pants_length",
    "underwear",
    "socks",
    "gloves",
    "hat",
    "diaper_size",
    "fetal_weight",
    "fetal_length",
    "fetal_head",
    "fetal_belly",
    "fetal_bpd",
    "fetal_femur",
    "fetal_heartrate",
    "fetal_fluid",
)

# Unit of each metric; None for sizes without a unit.
METRIC_UNITS: dict[str, str | None] = {
    **{key: "cm" for key in NUMERIC_METRICS},
    "weight": "kg",
    "fetal_weight": "g",
    **{key: None for key in TEXT_METRICS},
    "shoe": None,
    "shoe_heels": None,
    "ring_left": None,
    "ring_right": None,
    "pants_length": None,
    "temperature": "°C",
    "bp_systolic": "mmHg",
    "bp_diastolic": "mmHg",
    "heart_rate": "bpm",
    "resting_pulse": "bpm",
    "fetal_bpd": "mm",
    "fetal_femur": "mm",
    "fetal_heartrate": "bpm",
}

# Metrics for which WHO percentiles exist.
PERCENTILE_METRICS = ("weight", "height", "head")

# Curves drawn in the growth chart (percentiles of the WHO standard).
CURVE_PERCENTILES = (3, 15, 50, 85, 97)

DEFAULT_COLORS = (
    "#4f8cff",
    "#f06595",
    "#40c057",
    "#fd7e14",
    "#845ef7",
    "#15aabf",
    "#fab005",
    "#e64980",
)

# Options: notify services (for example "mobile_app_pixel_8") that get the timer notifications.
CONF_NOTIFY_SLEEP = "notify_sleep"
CONF_NOTIFY_FEEDING = "notify_feeding"
CONF_NOTIFY_REMINDERS = "notify_reminders"
