"""AI Trip Planner backend API tests.

Covers: trips CRUD, members, itinerary, expenses+settlement (min-tx),
and AI endpoints (plan/commit/assistant via Gemini 3 Flash).
"""
import os
import time
import uuid
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://journey-sync-21.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

# Longer timeout for AI endpoints (Gemini 3 Flash can be slow)
AI_TIMEOUT = 60
STD_TIMEOUT = 20

# ---- Session-level trip we build up and reuse ----
_state = {}


@pytest.fixture(scope="module")
def client():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


# ---------- Health ----------
def test_root_healthy(client):
    r = client.get(f"{API}/", timeout=STD_TIMEOUT)
    assert r.status_code == 200
    body = r.json()
    assert body.get("status") == "ok"


# ---------- Trips CRUD ----------
def test_create_trip(client):
    payload = {
        "name": "TEST_Goa Trip",
        "destination": "Goa",
        "budget": 15000,
        "currency": "INR",
        "members": [
            {"id": str(uuid.uuid4()), "name": "Alice", "color": "#D47A6A"},
            {"id": str(uuid.uuid4()), "name": "Bob", "color": "#7C9082"},
        ],
    }
    r = client.post(f"{API}/trips", json=payload, timeout=STD_TIMEOUT)
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["id"]
    assert data["name"] == payload["name"]
    assert data["destination"] == "Goa"
    assert data["budget"] == 15000
    assert len(data["members"]) == 2
    _state["trip_id"] = data["id"]
    _state["members"] = data["members"]


def test_list_trips_contains_new(client):
    r = client.get(f"{API}/trips", timeout=STD_TIMEOUT)
    assert r.status_code == 200
    trips = r.json()
    assert isinstance(trips, list)
    assert any(t["id"] == _state["trip_id"] for t in trips)


def test_get_trip(client):
    r = client.get(f"{API}/trips/{_state['trip_id']}", timeout=STD_TIMEOUT)
    assert r.status_code == 200
    assert r.json()["id"] == _state["trip_id"]


# ---------- Expenses + Settlement ----------
def test_create_equal_split_expense(client):
    trip_id = _state["trip_id"]
    members = _state["members"]
    payer = members[0]["id"]
    payload = {
        "trip_id": trip_id,
        "description": "TEST_Dinner",
        "amount": 1000,
        "currency": "INR",
        "category": "food",
        "payer_id": payer,
        "split_type": "equal",
        "splits": [],
    }
    r = client.post(f"{API}/trips/{trip_id}/expenses", json=payload, timeout=STD_TIMEOUT)
    assert r.status_code == 200, r.text
    exp = r.json()
    assert exp["id"]
    assert len(exp["splits"]) == 2
    total = round(sum(s["share"] for s in exp["splits"]), 2)
    assert abs(total - 1000) < 0.5, f"Splits don't sum to amount: {total}"


def test_settlement_after_expense(client):
    trip_id = _state["trip_id"]
    r = client.get(f"{API}/trips/{trip_id}/settlement", timeout=STD_TIMEOUT)
    assert r.status_code == 200, r.text
    s = r.json()
    assert "net_by_member" in s
    assert "transactions" in s
    assert s["total_spent"] == 1000
    # For a 1000 dinner paid by member 0, member 1 owes member 0 500
    assert len(s["transactions"]) == 1
    tx = s["transactions"][0]
    payer = _state["members"][0]["id"]
    other = _state["members"][1]["id"]
    assert tx["to_member"] == payer
    assert tx["from_member"] == other
    assert abs(tx["amount"] - 500) < 0.5


def test_settlement_min_tx_multiple_members(client):
    """Create a 3-member trip with mixed expenses and verify min-tx simplification."""
    m = [
        {"id": str(uuid.uuid4()), "name": "A", "color": "#111"},
        {"id": str(uuid.uuid4()), "name": "B", "color": "#222"},
        {"id": str(uuid.uuid4()), "name": "C", "color": "#333"},
    ]
    r = client.post(f"{API}/trips", json={
        "name": "TEST_Settlement3",
        "destination": "X",
        "budget": 3000,
        "members": m,
    }, timeout=STD_TIMEOUT)
    assert r.status_code == 200
    tid = r.json()["id"]

    # A pays 900, split equally among 3 -> B and C each owe A 300
    client.post(f"{API}/trips/{tid}/expenses", json={
        "trip_id": tid, "description": "TEST_e1", "amount": 900,
        "category": "food", "payer_id": m[0]["id"],
        "split_type": "equal", "splits": [],
    }, timeout=STD_TIMEOUT).raise_for_status()

    # B pays 300, split among 3 -> A and C each owe B 100
    client.post(f"{API}/trips/{tid}/expenses", json={
        "trip_id": tid, "description": "TEST_e2", "amount": 300,
        "category": "transport", "payer_id": m[1]["id"],
        "split_type": "equal", "splits": [],
    }, timeout=STD_TIMEOUT).raise_for_status()

    r = client.get(f"{API}/trips/{tid}/settlement", timeout=STD_TIMEOUT)
    assert r.status_code == 200
    s = r.json()
    # Net: A=+600-100=+500 wait: A paid 900, owes share 400 (300+100) -> +500 ; B paid 300, owes 400 -> -100; C paid 0, owes 400 -> -400
    net = s["net_by_member"]
    assert abs(net[m[0]["id"]] - 500) < 1
    assert abs(net[m[1]["id"]] - (-100)) < 1
    assert abs(net[m[2]["id"]] - (-400)) < 1
    # min-tx: 2 transactions (C->A 400, B->A 100)
    assert len(s["transactions"]) == 2, f"Expected minimum 2 transactions, got {s['transactions']}"

    # cleanup
    client.delete(f"{API}/trips/{tid}", timeout=STD_TIMEOUT)


# ---------- AI Plan / Commit ----------
def test_ai_plan(client):
    prompt = "2 friends, Goa, 3 days, ₹15000, from Mumbai"
    r = client.post(f"{API}/ai/plan", json={"prompt": prompt}, timeout=AI_TIMEOUT)
    assert r.status_code == 200, r.text
    data = r.json()
    assert "trip" in data, f"Missing trip key: {list(data.keys())}"
    assert "budget_breakdown" in data
    assert "itinerary" in data
    assert isinstance(data["itinerary"], list)
    assert len(data["itinerary"]) >= 1
    _state["plan"] = data


def test_ai_commit(client):
    plan = _state.get("plan")
    if not plan:
        pytest.skip("ai_plan didn't return a plan")
    r = client.post(f"{API}/ai/commit", json={"plan": plan}, timeout=STD_TIMEOUT)
    assert r.status_code == 200, r.text
    trip = r.json()
    assert trip["id"]
    _state["ai_trip_id"] = trip["id"]


def test_itinerary_after_commit(client):
    tid = _state.get("ai_trip_id")
    if not tid:
        pytest.skip("no ai trip")
    r = client.get(f"{API}/trips/{tid}/itinerary", timeout=STD_TIMEOUT)
    assert r.status_code == 200
    items = r.json()
    assert isinstance(items, list)
    assert len(items) > 0, "Expected itinerary items after AI commit"
    # each should have required fields
    it = items[0]
    for k in ("id", "trip_id", "day", "title", "category"):
        assert k in it


def test_ai_assistant(client):
    tid = _state.get("ai_trip_id") or _state.get("trip_id")
    r = client.post(f"{API}/ai/assistant", json={
        "trip_id": tid,
        "message": "Suggest one thing to do on day 1",
        "history": [],
    }, timeout=AI_TIMEOUT)
    assert r.status_code == 200, r.text
    assert isinstance(r.json().get("reply"), str)
    assert len(r.json()["reply"]) > 0


# ---------- Delete cascade ----------
def test_delete_trip_cascade(client):
    # delete AI trip and verify itinerary is gone
    tid = _state.get("ai_trip_id")
    if not tid:
        pytest.skip("no ai trip")
    r = client.delete(f"{API}/trips/{tid}", timeout=STD_TIMEOUT)
    assert r.status_code == 200

    r = client.get(f"{API}/trips/{tid}", timeout=STD_TIMEOUT)
    assert r.status_code == 404

    r = client.get(f"{API}/trips/{tid}/itinerary", timeout=STD_TIMEOUT)
    # itinerary endpoint doesn't 404 on missing trip; returns empty list
    assert r.status_code == 200
    assert r.json() == []


def test_cleanup_original(client):
    tid = _state.get("trip_id")
    if tid:
        client.delete(f"{API}/trips/{tid}", timeout=STD_TIMEOUT)
