"""WHO percentile calculations."""

from __future__ import annotations

from datetime import date

import pytest

from custom_components.roomflow_family.growth import (
    add_months,
    age_in_months,
    age_parts,
    assess,
    curves,
    lms_at,
    normal_cdf,
    normal_inverse,
    value_at_z,
)
from custom_components.roomflow_family.who_data import MAX_MONTH, WHO_LMS

# WHO weight-for-age table for boys (kg, rounded to 0.1): month -> (P3, P15, P50, P85, P97).
WHO_BOYS_WEIGHT_ROUNDED = {
    0: (2.5, 2.9, 3.3, 3.9, 4.3),
    3: (5.1, 5.6, 6.4, 7.2, 7.9),
    6: (6.4, 7.1, 7.9, 8.9, 9.7),
    9: (7.2, 7.9, 8.9, 10.0, 10.9),
    12: (7.8, 8.6, 9.6, 10.8, 11.8),
    18: (8.9, 9.7, 10.9, 12.3, 13.5),
    24: (9.8, 10.8, 12.2, 13.7, 15.1),
}

# CDC WHO data table, boys head circumference (cm): month -> (P5, P50, P95).
WHO_BOYS_HEAD = {
    0: (32.37241, 34.4618, 36.55119),
    12: (43.95282, 46.0661, 48.17938),
    24: (46.01257, 48.2515, 50.49043),
}


def test_tables_are_complete() -> None:
    for metric, by_sex in WHO_LMS.items():
        for sex, table in by_sex.items():
            assert len(table) == MAX_MONTH + 1, (metric, sex)


def test_median_gives_percentile_50() -> None:
    result = assess("weight", "male", 12.0, 9.6479)
    assert result is not None
    assert result["percentile"] == pytest.approx(50.0, abs=0.05)
    assert result["z"] == pytest.approx(0.0, abs=0.01)


def test_boys_weight_matches_published_percentiles() -> None:
    z_values = [normal_inverse(p) for p in (0.03, 0.15, 0.5, 0.85, 0.97)]
    for month, expected in WHO_BOYS_WEIGHT_ROUNDED.items():
        l, m, s = WHO_LMS["weight"]["male"][month]
        for z, value in zip(z_values, expected):
            assert value_at_z(z, l, m, s) == pytest.approx(value, abs=0.051), (month, z)


def test_boys_head_matches_published_percentiles() -> None:
    z5, z95 = normal_inverse(0.05), normal_inverse(0.95)
    for month, (p5, p50, p95) in WHO_BOYS_HEAD.items():
        l, m, s = WHO_LMS["head"]["male"][month]
        assert value_at_z(z5, l, m, s) == pytest.approx(p5, abs=0.001)
        assert m == pytest.approx(p50)
        assert value_at_z(z95, l, m, s) == pytest.approx(p95, abs=0.001)


def test_percentile_is_monotonic_in_value() -> None:
    values = [8.0, 9.0, 10.0, 11.0, 12.0]
    percentiles = [assess("weight", "female", 12.0, v)["percentile"] for v in values]
    assert percentiles == sorted(percentiles)
    assert 0 < percentiles[0] < percentiles[-1] < 100


def test_known_percentile_of_a_one_year_old_boy() -> None:
    # 10.8 kg at exactly 12 months is the WHO 85th percentile (rounded table).
    result = assess("weight", "male", 12.0, 10.8)
    assert result is not None
    assert result["percentile"] == pytest.approx(85.0, abs=1.0)


def test_interpolation_between_months() -> None:
    low = lms_at("weight", "male", 6.0)
    mid = lms_at("weight", "male", 6.5)
    high = lms_at("weight", "male", 7.0)
    assert low is not None and mid is not None and high is not None
    assert mid[1] == pytest.approx((low[1] + high[1]) / 2)


def test_no_reference_outside_tables_or_for_unknown_sex() -> None:
    assert assess("weight", "male", 24.5, 12.0) is None
    assert assess("weight", "male", -0.1, 3.0) is None
    assert assess("weight", "unknown", 6.0, 7.0) is None
    assert assess("belly", "male", 6.0, 40.0) is None
    assert assess("weight", "male", 6.0, 0) is None


def test_percentile_is_clamped() -> None:
    result = assess("weight", "male", 6.0, 20.0)
    assert result is not None
    assert result["percentile"] == 99.9


def test_normal_inverse_roundtrip() -> None:
    for p in (0.001, 0.03, 0.15, 0.5, 0.85, 0.97, 0.999):
        assert normal_cdf(normal_inverse(p)) == pytest.approx(p, abs=1e-6)


def test_curves_are_ordered() -> None:
    result = curves("height", "female")
    assert result is not None
    assert result["months"][0] == 0 and result["months"][-1] == 24
    series = result["series"]
    for index in range(25):
        assert series["p3"][index] < series["p15"][index] < series["p50"][index]
        assert series["p50"][index] < series["p85"][index] < series["p97"][index]
    assert series["p50"][0] == pytest.approx(49.15, abs=0.01)
    assert curves("height", "unknown") is None


def test_age_parts_and_months() -> None:
    assert age_parts(date(2025, 11, 10), date(2026, 11, 10)) == (1, 0, 0)
    assert age_parts(date(2025, 1, 31), date(2025, 3, 1)) == (0, 1, 1)
    assert age_parts(date(2020, 2, 29), date(2021, 2, 28)) == (1, 0, 0)
    assert age_parts(date(2020, 2, 29), date(2021, 2, 27)) == (0, 11, 29)
    assert age_parts(date(2026, 6, 1), date(2026, 5, 1)) == (0, 0, 0)
    assert age_in_months(date(2026, 1, 1), date(2026, 7, 2)) == pytest.approx(182 / 30.4375)


def test_add_months_clamps_day() -> None:
    assert add_months(date(2025, 1, 31), 1) == date(2025, 2, 28)
    assert add_months(date(2025, 11, 15), 3) == date(2026, 2, 15)
