"""Age and percentile calculations based on the WHO Child Growth Standards (free of Home Assistant imports)."""

from __future__ import annotations

import calendar
import math
from datetime import date
from typing import Any

from .const import CURVE_PERCENTILES, DAYS_PER_MONTH, PERCENTILE_METRICS, SEX_FEMALE, SEX_MALE
from .who_data import MAX_MONTH, WHO_LMS

# Percentiles are reported within these bounds; beyond them a number would suggest false precision.
_MIN_PERCENTILE = 0.1
_MAX_PERCENTILE = 99.9


def add_months(start: date, months: int) -> date:
    """Add whole months, clamping the day to the length of the target month."""
    index = start.year * 12 + (start.month - 1) + months
    year, month = divmod(index, 12)
    month += 1
    day = min(start.day, calendar.monthrange(year, month)[1])
    return date(year, month, day)


def age_parts(birth: date, today: date) -> tuple[int, int, int]:
    """Age as completed (years, months, days) in calendar terms; (0, 0, 0) for a date before birth."""
    if today <= birth:
        return (0, 0, 0)
    total_months = (today.year - birth.year) * 12 + (today.month - birth.month)
    if add_months(birth, total_months) > today:
        total_months -= 1
    anniversary = add_months(birth, total_months)
    return (total_months // 12, total_months % 12, (today - anniversary).days)


def age_in_months(birth: date, on: date) -> float:
    """Fractional age in months as used by the growth tables; negative before birth."""
    return (on - birth).days / DAYS_PER_MONTH


def supports_percentiles(sex: str) -> bool:
    return sex in (SEX_MALE, SEX_FEMALE)


def lms_at(metric: str, sex: str, months: float) -> tuple[float, float, float] | None:
    """Interpolate the (L, M, S) parameters at a fractional age; None outside the 0..24 month tables."""
    table = WHO_LMS.get(metric, {}).get(sex)
    if table is None or months < 0 or months > MAX_MONTH:
        return None
    lower = min(int(months), MAX_MONTH - 1)
    fraction = months - lower
    (l0, m0, s0), (l1, m1, s1) = table[lower], table[lower + 1]
    return (l0 + (l1 - l0) * fraction, m0 + (m1 - m0) * fraction, s0 + (s1 - s0) * fraction)


def z_score(value: float, l: float, m: float, s: float) -> float:
    """Z-score of a measurement for the given LMS parameters."""
    if l == 0:
        return math.log(value / m) / s
    return ((value / m) ** l - 1) / (l * s)


def value_at_z(z: float, l: float, m: float, s: float) -> float:
    """Measurement belonging to a z-score for the given LMS parameters."""
    if l == 0:
        return m * math.exp(s * z)
    return m * (1 + l * s * z) ** (1 / l)


def normal_cdf(z: float) -> float:
    return 0.5 * (1 + math.erf(z / math.sqrt(2)))


def normal_inverse(p: float) -> float:
    """Inverse of the standard normal distribution for 0 < p < 1 (Acklam's rational approximation)."""
    a = (-3.969683028665376e01, 2.209460984245205e02, -2.759285104469687e02,
         1.383577518672690e02, -3.066479806614716e01, 2.506628277459239e00)
    b = (-5.447609879822406e01, 1.615858368580409e02, -1.556989798598866e02,
         6.680131188771972e01, -1.328068155288572e01)
    c = (-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e00,
         -2.549732539343734e00, 4.374664141464968e00, 2.938163982698783e00)
    d = (7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e00, 3.754408661907416e00)
    low = 0.02425
    if p < low:
        q = math.sqrt(-2 * math.log(p))
        return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / (
            (((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1
        )
    if p > 1 - low:
        q = math.sqrt(-2 * math.log(1 - p))
        return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / (
            (((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1
        )
    q = p - 0.5
    r = q * q
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (
        ((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1
    )


def assess(metric: str, sex: str, months: float, value: float) -> dict[str, float] | None:
    """Z-score and percentile of a measurement, or None when no reference exists for it."""
    if metric not in PERCENTILE_METRICS or value is None or value <= 0:
        return None
    lms = lms_at(metric, sex, months)
    if lms is None:
        return None
    z = z_score(value, *lms)
    percentile = min(_MAX_PERCENTILE, max(_MIN_PERCENTILE, normal_cdf(z) * 100))
    return {"z": round(z, 2), "percentile": round(percentile, 1)}


def curves(metric: str, sex: str, percentiles: tuple[int, ...] = CURVE_PERCENTILES) -> dict[str, Any] | None:
    """Reference curves per completed month for the growth chart; None for unsupported metric or sex."""
    table = WHO_LMS.get(metric, {}).get(sex)
    if table is None:
        return None
    z_values = {p: normal_inverse(p / 100) for p in percentiles}
    series = {
        f"p{p}": [round(value_at_z(z_values[p], *lms), 2) for lms in table] for p in percentiles
    }
    return {"months": list(range(MAX_MONTH + 1)), "series": series, "max_month": MAX_MONTH}
