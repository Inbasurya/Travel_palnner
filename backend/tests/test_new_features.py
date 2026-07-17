"""Iteration 3 backend tests: UPI deep-link, Copilot suggestions, Receipt scan, Discover count regression."""
import os
import uuid
import pytest
import requests
from urllib.parse import urlparse, parse_qs

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://journey-sync-21.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"
STD_TIMEOUT = 20
AI_TIMEOUT = 60


@pytest.fixture(scope="module")
def client():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    yield s


def _create_trip(client, **overrides):
    payload = {
        "name": "TEST_UPI",
        "destination": "Goa",
        "budget": 10000,
        "currency": "INR",
        "members": [
            {"id": str(uuid.uuid4()), "name": "Alice", "color": "#D47A6A", "upi_id": "alice@upi"},
            {"id": str(uuid.uuid4()), "name": "Bob", "color": "#7C9082", "upi_id": "bob@upi"},
        ],
    }
    payload.update(overrides)
    r = client.post(f"{API}/trips", json=payload, timeout=STD_TIMEOUT)
    assert r.status_code == 200, r.text
    return r.json()


# ---------------- UPI deep-link ----------------
class TestUpiLink:
    def test_upi_link_valid(self, client):
        trip = _create_trip(client)
        try:
            payer = trip["members"][0]["id"]
            payee = trip["members"][1]["id"]
            r = client.post(f"{API}/upi/link", json={
                "trip_id": trip["id"], "from_member": payer,
                "to_member": payee, "amount": 500,
            }, timeout=STD_TIMEOUT)
            assert r.status_code == 200, r.text
            body = r.json()
            url = body["url"]
            assert url.startswith("upi://pay?"), url
            qs = parse_qs(urlparse(url).query)
            assert qs["am"][0] == "500.00"
            assert qs["cu"][0] == "INR"
            assert qs["pn"][0] == "Bob"
            assert "TEST_UPI" in qs["tn"][0]
            assert qs["pa"][0] == "bob@upi"
        finally:
            client.delete(f"{API}/trips/{trip['id']}", timeout=STD_TIMEOUT)

    def test_upi_link_amount_zero(self, client):
        trip = _create_trip(client)
        try:
            payer = trip["members"][0]["id"]
            payee = trip["members"][1]["id"]
            r = client.post(f"{API}/upi/link", json={
                "trip_id": trip["id"], "from_member": payer,
                "to_member": payee, "amount": 0,
            }, timeout=STD_TIMEOUT)
            assert r.status_code == 400, r.text
        finally:
            client.delete(f"{API}/trips/{trip['id']}", timeout=STD_TIMEOUT)

    def test_upi_link_invalid_payee(self, client):
        trip = _create_trip(client)
        try:
            payer = trip["members"][0]["id"]
            r = client.post(f"{API}/upi/link", json={
                "trip_id": trip["id"], "from_member": payer,
                "to_member": "nonexistent", "amount": 100,
            }, timeout=STD_TIMEOUT)
            assert r.status_code == 404, r.text
        finally:
            client.delete(f"{API}/trips/{trip['id']}", timeout=STD_TIMEOUT)

    def test_upi_amount_decimal_format(self, client):
        trip = _create_trip(client)
        try:
            payer = trip["members"][0]["id"]
            payee = trip["members"][1]["id"]
            r = client.post(f"{API}/upi/link", json={
                "trip_id": trip["id"], "from_member": payer,
                "to_member": payee, "amount": 333.3,
            }, timeout=STD_TIMEOUT)
            assert r.status_code == 200
            qs = parse_qs(urlparse(r.json()["url"]).query)
            # Always 2 decimals
            assert qs["am"][0] == "333.30"
        finally:
            client.delete(f"{API}/trips/{trip['id']}", timeout=STD_TIMEOUT)


# ---------------- Copilot suggestions ----------------
class TestCopilot:
    def test_meal_gap_default(self, client):
        trip = _create_trip(client, name="TEST_Cop1", budget=10000,
                            members=[{"id": str(uuid.uuid4()), "name": "Solo", "color": "#111"}])
        try:
            r = client.get(f"{API}/trips/{trip['id']}/copilot/suggestions?day=1", timeout=STD_TIMEOUT)
            assert r.status_code == 200
            body = r.json()
            keys = [s["key"] for s in body["suggestions"]]
            assert "meal_gap:1:lunch" in keys
            assert "meal_gap:1:dinner" in keys
            assert len(body["suggestions"]) <= 3
        finally:
            client.delete(f"{API}/trips/{trip['id']}", timeout=STD_TIMEOUT)

    def test_dismiss_persists(self, client):
        trip = _create_trip(client, name="TEST_Cop2", budget=10000,
                            members=[{"id": str(uuid.uuid4()), "name": "Solo", "color": "#111"}])
        try:
            r = client.post(f"{API}/trips/{trip['id']}/copilot/dismiss",
                            json={"key": "meal_gap:1:lunch"}, timeout=STD_TIMEOUT)
            assert r.status_code == 200
            r = client.get(f"{API}/trips/{trip['id']}/copilot/suggestions?day=1", timeout=STD_TIMEOUT)
            keys = [s["key"] for s in r.json()["suggestions"]]
            assert "meal_gap:1:lunch" not in keys
            assert "meal_gap:1:dinner" in keys
        finally:
            client.delete(f"{API}/trips/{trip['id']}", timeout=STD_TIMEOUT)

    def test_budget_overspend_signal(self, client):
        # 2-day trip with itinerary; 9500 spent on 10000 budget (95%) -> projected 19000 > 10500
        m_id = str(uuid.uuid4())
        trip = _create_trip(client, name="TEST_CopBudget", budget=10000,
                            members=[{"id": m_id, "name": "Solo", "color": "#111"}])
        try:
            # add itinerary items for day 1 and day 2
            for day in (1, 2):
                client.post(f"{API}/trips/{trip['id']}/itinerary", json={
                    "trip_id": trip["id"], "day": day, "title": f"Day{day} item",
                    "category": "activity", "duration_min": 60, "order": 0,
                }, timeout=STD_TIMEOUT).raise_for_status()
            # add expense: 9500 spent
            client.post(f"{API}/trips/{trip['id']}/expenses", json={
                "trip_id": trip["id"], "description": "TEST_big",
                "amount": 9500, "category": "food", "payer_id": m_id,
                "split_type": "equal", "splits": [{"member_id": m_id, "share": 9500}],
            }, timeout=STD_TIMEOUT).raise_for_status()

            r = client.get(f"{API}/trips/{trip['id']}/copilot/suggestions?day=1", timeout=STD_TIMEOUT)
            assert r.status_code == 200
            sugs = r.json()["suggestions"]
            budget_cards = [s for s in sugs if s.get("signal") == "budget"]
            assert len(budget_cards) == 1, f"Expected 1 budget card, got: {sugs}"
            card = budget_cards[0]
            assert "faster than planned" in card["title"].lower()
            # body should mention INR amounts
            assert "INR" in card["body"] or "₹" in card["body"]
            assert len(sugs) <= 3
        finally:
            client.delete(f"{API}/trips/{trip['id']}", timeout=STD_TIMEOUT)

    def test_late_time_suppresses_meals(self, client):
        trip = _create_trip(client, name="TEST_CopLate", budget=10000,
                            members=[{"id": str(uuid.uuid4()), "name": "Solo", "color": "#111"}])
        try:
            r = client.get(f"{API}/trips/{trip['id']}/copilot/suggestions?day=1&now_hhmm=22:00",
                           timeout=STD_TIMEOUT)
            assert r.status_code == 200
            keys = [s["key"] for s in r.json()["suggestions"]]
            assert "meal_gap:1:lunch" not in keys
            assert "meal_gap:1:dinner" not in keys
        finally:
            client.delete(f"{API}/trips/{trip['id']}", timeout=STD_TIMEOUT)

    def test_max_three_cards(self, client):
        trip = _create_trip(client, name="TEST_CopMax", budget=10000,
                            members=[{"id": str(uuid.uuid4()), "name": "Solo", "color": "#111"}])
        try:
            r = client.get(f"{API}/trips/{trip['id']}/copilot/suggestions?day=1", timeout=STD_TIMEOUT)
            assert r.status_code == 200
            assert len(r.json()["suggestions"]) <= 3
        finally:
            client.delete(f"{API}/trips/{trip['id']}", timeout=STD_TIMEOUT)


# ---------------- Receipt scan ----------------
class TestReceiptScan:
    def test_empty_image_400(self, client):
        r = client.post(f"{API}/receipts/scan", json={"image_b64": ""}, timeout=STD_TIMEOUT)
        assert r.status_code == 400

    def test_tiny_image_graceful(self, client):
        # 1x1 transparent PNG base64
        tiny = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="
        r = client.post(f"{API}/receipts/scan", json={"image_b64": tiny}, timeout=AI_TIMEOUT)
        assert r.status_code == 200, r.text
        body = r.json()
        # Either ok:true with confidence 0 or ok:false with error
        if body.get("ok") is True:
            conf = body.get("confidence") or 0
            assert conf <= 0.3, f"Unexpectedly confident on 1x1 image: {body}"
        else:
            assert body.get("ok") is False
            assert "error" in body


# ---------------- Discover regression ----------------
class TestDiscoverRegression:
    def test_discover_total_24(self, client):
        r = client.get(f"{API}/discover", timeout=STD_TIMEOUT)
        assert r.status_code == 200
        items = r.json()["items"]
        assert len(items) == 24, f"Expected 24 items (12 plans + 12 places), got {len(items)}"
        plans = [i for i in items if i["category"] == "plans"]
        places = [i for i in items if i["category"] in ("famous", "hidden", "nearby")]
        assert len(plans) == 12, f"Expected 12 plans, got {len(plans)}"
        assert len(places) == 12, f"Expected 12 places, got {len(places)}"
