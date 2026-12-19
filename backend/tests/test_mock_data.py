from pathlib import Path

import pytest

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
ALLOWED_AREAS = {"hakone", "kawagoe", "atami"}

REQUIRED = {
    "hotels.json": ["hotel_id", "area", "name", "badges", "bath_distance_m", "price", "image_url", "shuttle_available", "room_meal"],
    "spots.json": ["sid", "area", "name", "category", "stairs", "toilet_available", "indoor", "steps", "stay_min", "bookable"],
    "steps.json": ["from", "to", "distance_minutes", "direction"],
    "weather.json": ["area", "date", "disclaimer", "hourly"],
    "golf.json": ["gid", "area", "name", "cart_available", "step_free", "price", "slots"],
}


def _load(name: str) -> list:
    with (DATA_DIR / name).open(encoding="utf-8") as f:
        return json_load(f)


def json_load(f):
    import json

    return json.load(f)


def _ids() -> set:
    ids = set()
    for fname, key in [("hotels.json", "hotel_id"), ("spots.json", "sid"), ("golf.json", "gid")]:
        for item in _load(fname):
            ids.add(item[key])
    return ids


def _find(key: str, value: str) -> dict:
    for fname, idkey in [("hotels.json", "hotel_id"), ("spots.json", "sid"), ("golf.json", "gid")]:
        for item in _load(fname):
            if item[idkey] == value:
                return item
    raise KeyError(value)


@pytest.mark.parametrize("fname", ["hotels.json", "spots.json"])
def test_at_least_three_entries(fname: str) -> None:
    assert len(_load(fname)) >= 3


def test_step_edges_refer_to_real_ids() -> None:
    ids = _ids()
    misrefs = []
    for edge in _load("steps.json"):
        for endpoint in (edge["from"], edge["to"]):
            if endpoint not in ids:
                misrefs.append(endpoint)
    assert misrefs == []


def test_step_edges_stay_within_same_area() -> None:
    leaks = []
    for edge in _load("steps.json"):
        try:
            a_from = _find("from", edge["from"])["area"]
            a_to = _find("to", edge["to"])["area"]
        except KeyError:
            continue
        if a_from != a_to:
            leaks.append((edge["from"], edge["to"]))
    assert leaks == []


def test_weather_hour_range_and_disclaimer() -> None:
    for doc in _load("weather.json"):
        assert doc["disclaimer"].strip() != ""
        for hourly in doc["hourly"]:
            assert 0 <= hourly["hour"] <= 23


def test_area_values_are_allowed() -> None:
    bad = []
    for fname in REQUIRED:
        try:
            items = _load(fname)
        except FileNotFoundError:
            continue
        for item in items:
            if item.get("area") not in ALLOWED_AREAS:
                bad.append((fname, item.get("area")))
    assert bad == []


def test_required_keys_present() -> None:
    missing = []
    for fname, keys in REQUIRED.items():
        try:
            items = _load(fname)
        except FileNotFoundError:
            missing.append((fname, "file not found"))
            continue
        for item in items:
            for key in keys:
                if key not in item:
                    missing.append((fname, key))
    assert missing == []


def test_every_area_has_hotel_and_spot() -> None:
    hotels_by_area = {}
    spots_by_area = {}
    for h in _load("hotels.json"):
        hotels_by_area.setdefault(h["area"], 0)
        hotels_by_area[h["area"]] += 1
    for s in _load("spots.json"):
        spots_by_area.setdefault(s["area"], 0)
        spots_by_area[s["area"]] += 1
    for area in ALLOWED_AREAS:
        assert hotels_by_area.get(area, 0) >= 1, f"missing hotel in {area}"
        assert spots_by_area.get(area, 0) >= 1, f"missing spot in {area}"


def test_at_least_one_bookable_spot() -> None:
    count = sum(1 for s in _load("spots.json") if s.get("bookable") is True)
    assert count >= 1


def test_broken_json_raises() -> None:
    import json

    for fname in REQUIRED:
        with (DATA_DIR / fname).open(encoding="utf-8") as f:
            try:
                json.load(f)
            except json.JSONDecodeError:
                raise