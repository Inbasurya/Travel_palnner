"""Discover feed + save-to-trip endpoint tests."""
import os
import pytest
import requests

BASE_URL = os.environ.get(
    "EXPO_PUBLIC_BACKEND_URL", "https://journey-sync-21.preview.emergentagent.com"
).rstrip("/")
API = f"{BASE_URL}/api"
STD = 20

_state = {}


@pytest.fixture(scope="module")
def client():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


# ---- Discover feed listing ----
def test_discover_all_24_items(client):
    # iteration 3: 12 plans + 12 places (5 famous + 4 hidden + 3 nearby)
    r = client.get(f"{API}/discover", timeout=STD)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["count"] == 24, f"Expected 24 seed items, got {body['count']}"
    assert isinstance(body["items"], list)
    # every item has required fields
    for it in body["items"]:
        for k in ("id", "kind", "category", "name", "region", "hook", "image"):
            assert k in it, f"missing {k} in {it.get('id')}"


@pytest.mark.parametrize("cat,min_count", [
    ("famous", 4),
    ("hidden", 4),
    ("nearby", 3),
    ("plans", 3),
])
def test_discover_filter_by_category(client, cat, min_count):
    r = client.get(f"{API}/discover", params={"category": cat}, timeout=STD)
    assert r.status_code == 200
    body = r.json()
    assert body["count"] >= min_count, f"{cat}: {body['count']}"
    for it in body["items"]:
        assert it["category"] == cat, f"leaked non-{cat} item: {it['id']}"


def test_discover_get_by_id(client):
    r = client.get(f"{API}/discover/famous-baga", timeout=STD)
    assert r.status_code == 200
    assert r.json()["id"] == "famous-baga"


def test_discover_get_unknown_404(client):
    r = client.get(f"{API}/discover/does-not-exist", timeout=STD)
    assert r.status_code == 404


# ---- Save to trip: place -> new trip ----
def test_save_place_creates_new_trip(client):
    r = client.post(f"{API}/discover/save",
                    json={"place_id": "famous-baga", "trip_id": None, "day": 1},
                    timeout=STD)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["created"] is True
    assert body["trip_id"]
    _state["place_trip"] = body["trip_id"]

    # verify itinerary item was added
    r2 = client.get(f"{API}/trips/{body['trip_id']}/itinerary", timeout=STD)
    assert r2.status_code == 200
    items = r2.json()
    assert len(items) == 1
    assert items[0]["title"] == "Baga Beach"


# ---- Save to trip: place -> existing trip ----
def test_save_place_to_existing_trip(client):
    tid = _state["place_trip"]
    r = client.post(f"{API}/discover/save",
                    json={"place_id": "famous-hawa-mahal", "trip_id": tid, "day": 1},
                    timeout=STD)
    assert r.status_code == 200
    body = r.json()
    assert body["created"] is False
    assert body["trip_id"] == tid

    r2 = client.get(f"{API}/trips/{tid}/itinerary", timeout=STD)
    items = r2.json()
    assert len(items) == 2
    # second item should have order > first
    titles = {i["title"] for i in items}
    assert "Hawa Mahal" in titles


# ---- Save to trip: themed plan -> full trip with itinerary ----
def test_save_plan_creates_full_trip(client):
    r = client.post(f"{API}/discover/save",
                    json={"place_id": "plan-goa-48h", "trip_id": None},
                    timeout=STD)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["created"] is True
    tid = body["trip_id"]
    _state["plan_trip"] = tid

    trip = client.get(f"{API}/trips/{tid}", timeout=STD).json()
    assert trip["name"] == "48 Hours in Goa"
    assert trip["destination"] == "Goa, India"

    items = client.get(f"{API}/trips/{tid}/itinerary", timeout=STD).json()
    # plan has 2 days with 4 items each = 8
    assert len(items) == 8
    days = sorted({i["day"] for i in items})
    assert days == [1, 2]


def test_save_plan_unknown_place_404(client):
    r = client.post(f"{API}/discover/save",
                    json={"place_id": "nope", "trip_id": None}, timeout=STD)
    assert r.status_code == 404


def test_save_to_unknown_trip_404(client):
    r = client.post(f"{API}/discover/save",
                    json={"place_id": "famous-baga", "trip_id": "does-not-exist"},
                    timeout=STD)
    assert r.status_code == 404


# ---- Cleanup ----
def test_cleanup(client):
    for k in ("place_trip", "plan_trip"):
        tid = _state.get(k)
        if tid:
            client.delete(f"{API}/trips/{tid}", timeout=STD)
