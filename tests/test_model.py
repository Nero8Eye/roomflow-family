"""Validation and editing of the family data."""

from __future__ import annotations

from datetime import date

import pytest

from custom_components.roomflow_family.model import (
    ConfigError,
    delete_entry,
    delete_person,
    empty_data,
    find_person,
    normalize_data,
    normalize_entry,
    normalize_person,
    person_status,
    upsert_entry,
    upsert_person,
)


def _data_with_two_people():
    data, mother = upsert_person(empty_data(), {"name": "Jana", "sex": "female", "birth_date": "1992-04-03"})
    data, baby = upsert_person(
        data, {"name": "Baby", "sex": "unknown", "due_date": "2027-03-01", "mother_id": mother["id"]}
    )
    return data, mother, baby


def test_person_defaults_and_validation() -> None:
    person = normalize_person({"name": "  Luca  ", "sex": "male", "birth_date": "2025-11-02"})
    assert person["name"] == "Luca"
    assert person["sensors"] is True
    assert person["color"].startswith("#")
    assert person["mother_id"] is None
    with pytest.raises(ConfigError):
        normalize_person({"name": ""})
    with pytest.raises(ConfigError):
        normalize_person({"name": "X", "sex": "robot"})
    with pytest.raises(ConfigError):
        normalize_person({"name": "X", "birth_date": "02.11.2025"})
    with pytest.raises(ConfigError):
        normalize_person("not a dict")


def test_entry_values_are_cleaned() -> None:
    entry = normalize_entry(
        {"date": "2026-11-10", "values": {"weight": "9,6", "height": "", "bra": " 75B ", "shoe": 21}, "note": " ok "}
    )
    assert entry["values"] == {"weight": 9.6, "bra": "75B", "shoe": 21.0}
    assert entry["note"] == "ok"
    assert entry["id"]


@pytest.mark.parametrize(
    "raw",
    [
        {"date": "2026-11-10", "values": {}},
        {"date": "2026-11-10", "values": {"weight": 1000}},
        {"date": "2026-11-10", "values": {"weight": "abc"}},
        {"date": "2026-11-10", "values": {"unknown": 1}},
        {"date": "", "values": {"weight": 5}},
        {"date": "2026-11-10", "values": {"bra": "x" * 20}},
    ],
)
def test_invalid_entries_are_rejected(raw) -> None:
    with pytest.raises(ConfigError):
        normalize_entry(raw)


def test_upsert_person_keeps_entries_and_names_are_unique() -> None:
    data, mother, _baby = _data_with_two_people()
    data, _entry = upsert_entry(data, mother["id"], {"date": "2026-11-01", "values": {"weight": 60}})
    renamed, person = upsert_person(data, {**mother, "name": "Jana Carol"})
    assert person["id"] == mother["id"]
    assert len(renamed["entries"][mother["id"]]) == 1
    with pytest.raises(ConfigError):
        upsert_person(renamed, {"name": "jana carol"})


def test_entries_are_sorted_by_date() -> None:
    data, mother, _ = _data_with_two_people()
    for day in ("2026-05-01", "2026-01-01", "2026-03-01"):
        data, _ = upsert_entry(data, mother["id"], {"date": day, "values": {"weight": 60}})
    assert [e["date"] for e in data["entries"][mother["id"]]] == ["2026-01-01", "2026-03-01", "2026-05-01"]


def test_replace_and_delete_entry() -> None:
    data, mother, _ = _data_with_two_people()
    data, entry = upsert_entry(data, mother["id"], {"date": "2026-01-01", "values": {"weight": 60}})
    data, same = upsert_entry(data, mother["id"], {**entry, "values": {"weight": 61}})
    assert same["id"] == entry["id"]
    assert data["entries"][mother["id"]][0]["values"]["weight"] == 61.0
    data = delete_entry(data, mother["id"], entry["id"])
    assert data["entries"][mother["id"]] == []
    with pytest.raises(ConfigError):
        upsert_entry(data, "nobody", {"date": "2026-01-01", "values": {"weight": 60}})


def test_delete_person_clears_mother_link_and_entries() -> None:
    data, mother, baby = _data_with_two_people()
    data, _ = upsert_entry(data, mother["id"], {"date": "2026-01-01", "values": {"weight": 60}})
    data = delete_person(data, mother["id"])
    assert [p["id"] for p in data["people"]] == [baby["id"]]
    assert data["people"][0]["mother_id"] is None
    assert mother["id"] not in data["entries"]


def test_mother_cannot_be_self_or_unknown() -> None:
    data, mother, _ = _data_with_two_people()
    data, person = upsert_person(data, {**mother, "mother_id": mother["id"]})
    assert person["mother_id"] is None
    data, person = upsert_person(data, {**mother, "mother_id": "ghost"})
    assert person["mother_id"] is None


def test_lenient_load_skips_broken_items() -> None:
    raw = {
        "people": [{"name": "Ok", "id": "p1"}, {"name": ""}, {"name": "Ok2", "id": "p2", "sex": "alien"}],
        "entries": {"p1": [{"date": "2026-01-01", "values": {"weight": 5}}, {"date": "bad", "values": {}}], "zz": []},
    }
    data = normalize_data(raw, strict=False)
    assert [p["id"] for p in data["people"]] == ["p1"]
    assert len(data["entries"]["p1"]) == 1 and "zz" not in data["entries"]
    with pytest.raises(ConfigError):
        normalize_data(raw)


def test_find_person_by_name_or_id() -> None:
    data, mother, _ = _data_with_two_people()
    assert find_person(data, "jana")["id"] == mother["id"]
    assert find_person(data, mother["id"])["name"] == "Jana"
    assert find_person(data, "nobody") is None


def test_person_status() -> None:
    today = date(2026, 11, 10)
    assert person_status({"birth_date": None, "due_date": "2027-03-01"}, today) == "unborn"
    assert person_status({"birth_date": "2027-03-01", "due_date": "2027-03-01"}, today) == "unborn"
    assert person_status({"birth_date": "2025-11-10", "due_date": None}, today) == "born"
    assert person_status({"birth_date": None, "due_date": None}, today) == "born"


def test_new_body_and_fetal_metrics_are_validated():
    data, person = upsert_person(empty_data(), {"name": "Anna", "sex": "female", "birth_date": "1990-01-01"})
    data, entry = upsert_entry(
        data, person["id"], {"date": "2026-11-01", "values": {"neck": "32,5", "inseam": 78, "waist": 70, "fetal_weight": 1200}}
    )
    assert entry["values"] == {"neck": 32.5, "inseam": 78.0, "waist": 70.0, "fetal_weight": 1200.0}
    with pytest.raises(ConfigError):
        upsert_entry(data, person["id"], {"date": "2026-11-01", "values": {"neck": 3}})
    with pytest.raises(ConfigError):
        upsert_entry(data, person["id"], {"date": "2026-11-01", "values": {"fetal_weight": 9000}})


def test_shoe_ring_and_clothing_sizes_are_validated():
    data, person = upsert_person(empty_data(), {"name": "Anna", "sex": "female", "birth_date": "1990-01-01"})
    values = {
        "shoe": "39",
        "shoe_heels": "39,5",
        "ring_left": 54,
        "ring_right": "55",
        "underbust": 78,
        "bra": "75B",
        "dress": "38",
        "jacket": "M",
        "socks": "37-40",
        "hat": 55,
    }
    data, entry = upsert_entry(data, person["id"], {"date": "2026-11-01", "values": values})
    assert entry["values"] == {
        "shoe": 39.0,
        "shoe_heels": 39.5,
        "ring_left": 54.0,
        "ring_right": 55.0,
        "underbust": 78.0,
        "bra": "75B",
        "dress": "38",
        "jacket": "M",
        "socks": "37-40",
        "hat": "55",
    }
    with pytest.raises(ConfigError):
        upsert_entry(data, person["id"], {"date": "2026-11-01", "values": {"ring_left": 5}})
    with pytest.raises(ConfigError):
        upsert_entry(data, person["id"], {"date": "2026-11-01", "values": {"gloves": "x" * 13}})


def test_entry_time_is_optional_and_validated():
    from custom_components.roomflow_family.model import normalize_entry

    timed = normalize_entry({"date": "2026-11-20", "time": "18:05:30", "values": {"temperature": 38.4}})
    assert timed["time"] == "18:05"
    assert "time" not in normalize_entry({"date": "2026-11-20", "values": {"temperature": 38.4}})
    with pytest.raises(ConfigError):
        normalize_entry({"date": "2026-11-20", "time": "25:00", "values": {"temperature": 38.4}})


def test_several_measurements_per_day_stay_apart_and_sorted():
    from custom_components.roomflow_family.model import entries_of, upsert_entry

    data, mother, _ = _data_with_two_people()
    pid = mother["id"]
    for clock, value in (("20:10", 38.9), ("08:00", 37.2), ("14:30", 39.1)):
        data, _ = upsert_entry(data, pid, {"date": "2026-11-20", "time": clock, "values": {"temperature": value}})
    entries = entries_of(data, pid)
    assert [e["time"] for e in entries] == ["08:00", "14:30", "20:10"]
