"""Derived values for sensors and panel."""

from __future__ import annotations

from datetime import date

import pytest

from custom_components.roomflow_family.model import empty_data, upsert_entry, upsert_person
from custom_components.roomflow_family.texts import age_text
from custom_components.roomflow_family.views import build_snapshot

TODAY = date(2026, 11, 10)


def _family():
    data, mother = upsert_person(empty_data(), {"name": "Jana", "sex": "female", "birth_date": "1992-04-03"})
    data, son = upsert_person(data, {"name": "Luca", "sex": "male", "birth_date": "2025-11-02"})
    data, baby = upsert_person(data, {"name": "Baby", "due_date": "2027-03-01", "mother_id": mother["id"]})
    for day, weight, height, head in (
        ("2025-11-02", 3.4, 50.0, 34.5),
        ("2026-05-02", 7.9, 67.6, 43.3),
        ("2026-11-02", 9.6, 75.7, 46.0),
    ):
        data, _ = upsert_entry(data, son["id"], {"date": day, "values": {"weight": weight, "height": height, "head": head}})
    data, _ = upsert_entry(data, mother["id"], {"date": "2026-10-01", "values": {"weight": 61.0, "belly": 88, "bra": "75B"}})
    data, _ = upsert_entry(data, mother["id"], {"date": "2026-11-05", "values": {"weight": 63.0, "belly": 92}})
    return data, mother, son, baby


def test_snapshot_of_a_child_has_percentiles_and_history() -> None:
    data, _mother, son, _baby = _family()
    snapshot = build_snapshot(data, TODAY, "de")
    view = next(p for p in snapshot["people"] if p["id"] == son["id"])
    assert view["status"] == "born" and view["has_percentiles"] is True
    assert view["age"]["months"] == 0 and view["age"]["years"] == 1 and view["age"]["days"] == 8
    assert view["age_text"] == "1 Jahr"
    weight = view["latest"]["weight"]
    assert weight["value"] == 9.6 and weight["previous"] == 7.9 and weight["change"] == pytest.approx(1.7)
    assert 40 < weight["percentile"] < 60
    first = snapshot["entries"][son["id"]][0]
    assert first["age_months"] == 0.0
    assert set(first["percentiles"]) == {"weight", "height", "head"}


def test_adults_have_no_percentiles_but_latest_values() -> None:
    data, mother, _son, _baby = _family()
    snapshot = build_snapshot(data, TODAY, "en")
    view = next(p for p in snapshot["people"] if p["id"] == mother["id"])
    assert view["has_percentiles"] is False
    assert "percentile" not in view["latest"]["weight"]
    assert view["latest"]["bra"]["value"] == "75B" and view["latest"]["bra"]["change"] is None
    assert view["latest"]["belly"]["change"] == 4.0
    assert list(view["latest"]) == ["weight", "belly", "bra"]


def test_unborn_baby_gets_pregnancy_with_mother_series() -> None:
    data, mother, _son, baby = _family()
    snapshot = build_snapshot(data, TODAY, "de")
    view = next(p for p in snapshot["people"] if p["id"] == baby["id"])
    pregnancy = view["pregnancy"]
    assert view["status"] == "unborn" and view["age"] is None
    assert pregnancy["mother_id"] == mother["id"]
    assert pregnancy["weeks"] >= 20 and pregnancy["fruit_name"]
    assert pregnancy["mother"]["weight_gain"] == pytest.approx(2.0)
    assert len(pregnancy["mother"]["points"]) == 2


def test_age_text_languages() -> None:
    assert age_text(0, 0, 5, "de") == "5 Tage"
    assert age_text(0, 0, 1, "en") == "1 day"
    assert age_text(0, 2, 10, "de") == "2 Monate, 10 Tage"
    assert age_text(0, 8, 10, "de") == "8 Monate"
    assert age_text(1, 2, 3, "de") == "1 Jahr, 2 Monate"
    assert age_text(3, 0, 12, "en") == "3 years"


def test_unborn_baby_gets_fetal_series_and_sensors_keys():
    data, mother = upsert_person(empty_data(), {"name": "Jana", "sex": "female", "birth_date": "1992-04-03"})
    data, baby = upsert_person(data, {"name": "Baby", "due_date": "2027-03-01", "mother_id": mother["id"]})
    data, _ = upsert_entry(data, baby["id"], {"date": "2026-10-20", "values": {"fetal_weight": 600, "fetal_head": 22.5}})
    snapshot = build_snapshot(data, TODAY, "en")
    view = next(p for p in snapshot["people"] if p["name"] == "Baby")
    assert view["latest"]["fetal_weight"]["value"] == 600.0
    points = view["pregnancy"]["fetal"]["points"]
    assert len(points) == 1 and points[0]["fetal_head"] == 22.5
    assert view["pregnancy"]["fetal"]["reference_weight"][0]["week"] == 20
