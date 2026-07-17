"""AI Trip Planner backend.

Modules:
- Trips (create, list, detail, update, delete)
- Members
- Itinerary items (day-by-day)
- Places / pins
- Expenses (with split rules) + Auto-settlement (debt simplification)
- Tickets
- AI planning + AI assistant (Gemini 3 Flash via emergentintegrations)
"""

from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import json
import uuid
from pathlib import Path
from datetime import datetime, timezone
from typing import List, Optional, Literal, Dict, Any

from pydantic import BaseModel, Field

from emergentintegrations.llm.chat import LlmChat, UserMessage


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

EMERGENT_LLM_KEY = os.environ["EMERGENT_LLM_KEY"]

app = FastAPI(title="AI Trip Planner API")
api_router = APIRouter(prefix="/api")


# ---------------------------------------------------------------------------
# Models
# ---------------------------------------------------------------------------

def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


class Member(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    color: str = "#D47A6A"


class TripCreate(BaseModel):
    name: str
    destination: str
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    budget: float = 0
    currency: str = "INR"
    cover_url: Optional[str] = None
    members: List[Member] = []


class Trip(TripCreate):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    created_at: str = Field(default_factory=_now)


class ItineraryItem(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    trip_id: str
    day: int
    time: str = ""  # HH:MM
    title: str
    category: Literal[
        "hotel", "attraction", "restaurant", "fuel", "medical", "shopping", "transport", "activity"
    ] = "activity"
    location: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None
    duration_min: int = 60
    notes: Optional[str] = None
    order: int = 0


class Pin(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    trip_id: str
    name: str
    category: Literal[
        "hotel", "attraction", "restaurant", "fuel", "medical", "shopping"
    ]
    lat: float = 0.0
    lng: float = 0.0
    address: Optional[str] = None
    notes: Optional[str] = None


class Split(BaseModel):
    member_id: str
    share: float  # amount owed by this member


class ExpenseCreate(BaseModel):
    trip_id: str
    description: str
    amount: float
    currency: str = "INR"
    category: Literal["food", "transport", "hotel", "shopping", "activity", "other"] = "other"
    payer_id: str
    split_type: Literal["equal", "custom", "percentage"] = "equal"
    splits: List[Split] = []  # for equal, backend computes from members
    disputed: bool = False


class Expense(ExpenseCreate):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    created_at: str = Field(default_factory=_now)


class Ticket(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    trip_id: str
    type: Literal["flight", "train", "bus", "hotel", "passport", "visa", "insurance", "other"] = "other"
    title: str
    date: Optional[str] = None
    notes: Optional[str] = None
    image_b64: Optional[str] = None  # base64 encoded ticket/document


class AIPlanRequest(BaseModel):
    prompt: str  # e.g., "4 friends, Goa, 5 days, ₹30000, from Chennai"


class AIAssistantRequest(BaseModel):
    trip_id: str
    message: str
    history: List[Dict[str, str]] = []


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _strip_id(doc: dict) -> dict:
    doc = dict(doc)
    doc.pop("_id", None)
    return doc


async def _get_trip_or_404(trip_id: str) -> dict:
    trip = await db.trips.find_one({"id": trip_id}, {"_id": 0})
    if not trip:
        raise HTTPException(404, "Trip not found")
    return trip


# ---------------------------------------------------------------------------
# Trip CRUD
# ---------------------------------------------------------------------------

@api_router.get("/")
async def root():
    return {"message": "AI Trip Planner API", "status": "ok"}


@api_router.post("/trips", response_model=Trip)
async def create_trip(payload: TripCreate):
    trip = Trip(**payload.dict())
    # ensure at least one member (the owner) exists
    if not trip.members:
        trip.members = [Member(name="You", color="#D47A6A")]
    await db.trips.insert_one(trip.dict())
    return trip


@api_router.get("/trips", response_model=List[Trip])
async def list_trips():
    docs = await db.trips.find({}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return [Trip(**d) for d in docs]


@api_router.get("/trips/{trip_id}", response_model=Trip)
async def get_trip(trip_id: str):
    trip = await _get_trip_or_404(trip_id)
    return Trip(**trip)


@api_router.patch("/trips/{trip_id}", response_model=Trip)
async def update_trip(trip_id: str, patch: Dict[str, Any]):
    await _get_trip_or_404(trip_id)
    patch.pop("id", None)
    patch.pop("_id", None)
    await db.trips.update_one({"id": trip_id}, {"$set": patch})
    trip = await _get_trip_or_404(trip_id)
    return Trip(**trip)


@api_router.delete("/trips/{trip_id}")
async def delete_trip(trip_id: str):
    await db.trips.delete_one({"id": trip_id})
    await db.itinerary.delete_many({"trip_id": trip_id})
    await db.pins.delete_many({"trip_id": trip_id})
    await db.expenses.delete_many({"trip_id": trip_id})
    await db.tickets.delete_many({"trip_id": trip_id})
    return {"ok": True}


# ---------------------------------------------------------------------------
# Members
# ---------------------------------------------------------------------------

@api_router.post("/trips/{trip_id}/members", response_model=Trip)
async def add_member(trip_id: str, member: Member):
    trip = await _get_trip_or_404(trip_id)
    members = trip.get("members", [])
    members.append(member.dict())
    await db.trips.update_one({"id": trip_id}, {"$set": {"members": members}})
    trip = await _get_trip_or_404(trip_id)
    return Trip(**trip)


@api_router.delete("/trips/{trip_id}/members/{member_id}", response_model=Trip)
async def remove_member(trip_id: str, member_id: str):
    trip = await _get_trip_or_404(trip_id)
    members = [m for m in trip.get("members", []) if m["id"] != member_id]
    await db.trips.update_one({"id": trip_id}, {"$set": {"members": members}})
    trip = await _get_trip_or_404(trip_id)
    return Trip(**trip)


# ---------------------------------------------------------------------------
# Itinerary
# ---------------------------------------------------------------------------

@api_router.get("/trips/{trip_id}/itinerary", response_model=List[ItineraryItem])
async def list_itinerary(trip_id: str):
    docs = await db.itinerary.find({"trip_id": trip_id}, {"_id": 0}).sort([("day", 1), ("order", 1)]).to_list(500)
    return [ItineraryItem(**d) for d in docs]


@api_router.post("/trips/{trip_id}/itinerary", response_model=ItineraryItem)
async def add_itinerary(trip_id: str, item: ItineraryItem):
    await _get_trip_or_404(trip_id)
    item.trip_id = trip_id
    await db.itinerary.insert_one(item.dict())
    return item


@api_router.patch("/itinerary/{item_id}", response_model=ItineraryItem)
async def update_itinerary(item_id: str, patch: Dict[str, Any]):
    patch.pop("id", None)
    patch.pop("_id", None)
    await db.itinerary.update_one({"id": item_id}, {"$set": patch})
    doc = await db.itinerary.find_one({"id": item_id}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Itinerary item not found")
    return ItineraryItem(**doc)


@api_router.delete("/itinerary/{item_id}")
async def delete_itinerary(item_id: str):
    await db.itinerary.delete_one({"id": item_id})
    return {"ok": True}


# ---------------------------------------------------------------------------
# Pins
# ---------------------------------------------------------------------------

@api_router.get("/trips/{trip_id}/pins", response_model=List[Pin])
async def list_pins(trip_id: str):
    docs = await db.pins.find({"trip_id": trip_id}, {"_id": 0}).to_list(500)
    return [Pin(**d) for d in docs]


@api_router.post("/trips/{trip_id}/pins", response_model=Pin)
async def add_pin(trip_id: str, pin: Pin):
    await _get_trip_or_404(trip_id)
    pin.trip_id = trip_id
    await db.pins.insert_one(pin.dict())
    return pin


@api_router.delete("/pins/{pin_id}")
async def delete_pin(pin_id: str):
    await db.pins.delete_one({"id": pin_id})
    return {"ok": True}


# ---------------------------------------------------------------------------
# Expenses + Settlement
# ---------------------------------------------------------------------------

@api_router.get("/trips/{trip_id}/expenses", response_model=List[Expense])
async def list_expenses(trip_id: str):
    docs = await db.expenses.find({"trip_id": trip_id}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return [Expense(**d) for d in docs]


@api_router.post("/trips/{trip_id}/expenses", response_model=Expense)
async def add_expense(trip_id: str, payload: ExpenseCreate):
    trip = await _get_trip_or_404(trip_id)
    members = trip.get("members", [])
    if not members:
        raise HTTPException(400, "Trip has no members")

    # if equal split and no splits given, compute
    if payload.split_type == "equal" and not payload.splits:
        share = round(payload.amount / len(members), 2)
        payload.splits = [Split(member_id=m["id"], share=share) for m in members]

    # validate splits sum
    total = round(sum(s.share for s in payload.splits), 2)
    if abs(total - round(payload.amount, 2)) > 0.5:
        raise HTTPException(400, f"Splits sum ({total}) doesn't match amount ({payload.amount})")

    expense = Expense(**payload.dict())
    await db.expenses.insert_one(expense.dict())
    return expense


@api_router.patch("/expenses/{expense_id}", response_model=Expense)
async def update_expense(expense_id: str, patch: Dict[str, Any]):
    patch.pop("id", None)
    patch.pop("_id", None)
    await db.expenses.update_one({"id": expense_id}, {"$set": patch})
    doc = await db.expenses.find_one({"id": expense_id}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Expense not found")
    return Expense(**doc)


@api_router.delete("/expenses/{expense_id}")
async def delete_expense(expense_id: str):
    await db.expenses.delete_one({"id": expense_id})
    return {"ok": True}


def _simplify_debts(net: Dict[str, float]) -> List[Dict[str, Any]]:
    """Given net balances per member (positive = should receive, negative = owes),
    compute the minimum set of transactions to settle everyone.
    Greedy: repeatedly match the biggest creditor with the biggest debtor.
    """
    creditors = sorted(
        [(mid, round(bal, 2)) for mid, bal in net.items() if round(bal, 2) > 0.01],
        key=lambda x: -x[1],
    )
    debtors = sorted(
        [(mid, round(-bal, 2)) for mid, bal in net.items() if round(bal, 2) < -0.01],
        key=lambda x: -x[1],
    )
    transactions: List[Dict[str, Any]] = []
    i = j = 0
    while i < len(debtors) and j < len(creditors):
        d_id, d_amt = debtors[i]
        c_id, c_amt = creditors[j]
        pay = round(min(d_amt, c_amt), 2)
        transactions.append({"from_member": d_id, "to_member": c_id, "amount": pay})
        debtors[i] = (d_id, round(d_amt - pay, 2))
        creditors[j] = (c_id, round(c_amt - pay, 2))
        if debtors[i][1] < 0.01:
            i += 1
        if creditors[j][1] < 0.01:
            j += 1
    return transactions


@api_router.get("/trips/{trip_id}/settlement")
async def settlement(trip_id: str):
    trip = await _get_trip_or_404(trip_id)
    members = trip.get("members", [])
    expenses = await db.expenses.find(
        {"trip_id": trip_id, "disputed": {"$ne": True}}, {"_id": 0}
    ).to_list(500)

    net: Dict[str, float] = {m["id"]: 0.0 for m in members}
    total_spent = 0.0
    for e in expenses:
        total_spent += float(e["amount"])
        payer = e["payer_id"]
        if payer in net:
            net[payer] += float(e["amount"])
        for s in e.get("splits", []):
            mid = s["member_id"]
            if mid in net:
                net[mid] -= float(s["share"])

    transactions = _simplify_debts(net)

    return {
        "trip_id": trip_id,
        "total_spent": round(total_spent, 2),
        "budget": trip.get("budget", 0),
        "remaining": round(float(trip.get("budget", 0)) - total_spent, 2),
        "net_by_member": {k: round(v, 2) for k, v in net.items()},
        "transactions": transactions,
        "members": members,
    }


# ---------------------------------------------------------------------------
# Tickets
# ---------------------------------------------------------------------------

@api_router.get("/trips/{trip_id}/tickets", response_model=List[Ticket])
async def list_tickets(trip_id: str):
    docs = await db.tickets.find({"trip_id": trip_id}, {"_id": 0}).to_list(200)
    return [Ticket(**d) for d in docs]


@api_router.post("/trips/{trip_id}/tickets", response_model=Ticket)
async def add_ticket(trip_id: str, ticket: Ticket):
    await _get_trip_or_404(trip_id)
    ticket.trip_id = trip_id
    await db.tickets.insert_one(ticket.dict())
    return ticket


@api_router.delete("/tickets/{ticket_id}")
async def delete_ticket(ticket_id: str):
    await db.tickets.delete_one({"id": ticket_id})
    return {"ok": True}


# ---------------------------------------------------------------------------
# AI planning
# ---------------------------------------------------------------------------

PLANNER_SYSTEM = """You are a helpful travel planner for the AI Trip Planner app.
When the user gives a natural-language brief, respond ONLY with valid JSON matching this schema:

{
  "trip": {
    "name": "short catchy trip name",
    "destination": "city / region",
    "duration_days": 5,
    "budget": 30000,
    "currency": "INR",
    "party_size": 4,
    "origin": "starting city"
  },
  "summary": "2-3 sentence summary of the plan",
  "budget_breakdown": {
    "transport": 8000,
    "hotel": 10000,
    "food": 6000,
    "activities": 4000,
    "shopping": 2000
  },
  "packing_list": ["sunscreen", "swimwear", "..."],
  "itinerary": [
    {
      "day": 1,
      "title": "Arrival & Beach",
      "items": [
        {"time": "10:00", "title": "Fly to Goa", "category": "transport", "location": "Dabolim Airport", "duration_min": 120, "notes": "Book cab from airport"},
        {"time": "13:00", "title": "Check in to hotel", "category": "hotel", "location": "Baga Beach"},
        {"time": "18:00", "title": "Sunset at Baga", "category": "attraction", "location": "Baga Beach"}
      ]
    }
  ]
}

Rules:
- Estimate INR amounts realistically for the destination
- Categories must be one of: hotel, attraction, restaurant, fuel, medical, shopping, transport, activity
- Keep itinerary practical (3-6 items per day)
- Do NOT invent real hotel/restaurant names with prices; use generic names like "Beachfront hotel" or "Local seafood restaurant"
- Return ONLY the JSON. No prose before or after.
"""


def _clean_json(text: str) -> str:
    """Strip markdown fences if present."""
    text = text.strip()
    if text.startswith("```"):
        # remove first fence
        text = text.split("\n", 1)[1] if "\n" in text else text[3:]
        # remove trailing fence
        if text.rstrip().endswith("```"):
            text = text.rstrip()[:-3]
    return text.strip()


@api_router.post("/ai/plan")
async def ai_plan(req: AIPlanRequest):
    session_id = f"plan-{uuid.uuid4()}"
    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=session_id,
        system_message=PLANNER_SYSTEM,
    ).with_model("gemini", "gemini-3-flash-preview")

    try:
        response = await chat.send_message(UserMessage(text=req.prompt))
    except Exception as e:
        logging.exception("AI plan failed")
        raise HTTPException(500, f"AI planning failed: {e}")

    raw = _clean_json(str(response))
    try:
        data = json.loads(raw)
    except Exception:
        # try to find JSON block
        start = raw.find("{")
        end = raw.rfind("}")
        if start >= 0 and end > start:
            try:
                data = json.loads(raw[start : end + 1])
            except Exception as e:
                logging.error("JSON parse failed: %s", raw[:500])
                raise HTTPException(500, f"AI returned invalid JSON: {e}")
        else:
            raise HTTPException(500, "AI returned invalid JSON")

    return data


class AICommitRequest(BaseModel):
    plan: Dict[str, Any]
    cover_url: Optional[str] = None
    members: List[Member] = []


@api_router.post("/ai/commit", response_model=Trip)
async def ai_commit(payload: AICommitRequest):
    """Persist an AI plan to a new trip + itinerary."""
    plan = payload.plan
    trip_meta = plan.get("trip", {})

    trip = Trip(
        name=trip_meta.get("name", "New Trip"),
        destination=trip_meta.get("destination", ""),
        budget=float(trip_meta.get("budget", 0) or 0),
        currency=trip_meta.get("currency", "INR"),
        cover_url=payload.cover_url,
        members=payload.members
        or [Member(name="You", color="#D47A6A")],
    )
    await db.trips.insert_one(trip.dict())

    # persist itinerary
    for day in plan.get("itinerary", []):
        day_num = int(day.get("day", 1))
        for order, item in enumerate(day.get("items", [])):
            cat = item.get("category", "activity")
            if cat not in {"hotel", "attraction", "restaurant", "fuel", "medical", "shopping", "transport", "activity"}:
                cat = "activity"
            it = ItineraryItem(
                trip_id=trip.id,
                day=day_num,
                time=item.get("time", ""),
                title=item.get("title", "Untitled"),
                category=cat,
                location=item.get("location"),
                duration_min=int(item.get("duration_min", 60) or 60),
                notes=item.get("notes"),
                order=order,
            )
            await db.itinerary.insert_one(it.dict())

    return trip


ASSISTANT_SYSTEM = """You are the in-app AI travel assistant. You have context about the user's current trip.
Be concise, friendly, and specific. When suggesting places, keep in mind the trip's destination and budget.
Never invent exact prices or hours; label estimates as "approx" and remind the user to verify.
Answer in short paragraphs or bullet lists. Reply in the user's language."""


@api_router.post("/ai/assistant")
async def ai_assistant(req: AIAssistantRequest):
    trip = await _get_trip_or_404(req.trip_id)
    ctx = (
        f"Trip context — Destination: {trip.get('destination')}, "
        f"Budget: {trip.get('currency','INR')} {trip.get('budget')}, "
        f"Members: {len(trip.get('members', []))}."
    )
    session_id = f"assist-{req.trip_id}"
    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=session_id,
        system_message=ASSISTANT_SYSTEM + "\n" + ctx,
    ).with_model("gemini", "gemini-3-flash-preview")

    try:
        response = await chat.send_message(UserMessage(text=req.message))
    except Exception as e:
        logging.exception("AI assistant failed")
        raise HTTPException(500, f"AI assistant failed: {e}")

    return {"reply": str(response)}


# ---------------------------------------------------------------------------
# Discover feed (curated, rights-cleared content)
# ---------------------------------------------------------------------------

class DiscoverPlace(BaseModel):
    id: str
    kind: Literal["place", "plan"] = "place"
    category: Literal["famous", "hidden", "nearby", "plans"]
    name: str
    region: str  # e.g., "Goa, India"
    hook: str
    image: str
    distance_km: Optional[float] = None
    best_time: Optional[str] = None
    entry_fee: Optional[str] = None  # human string, may be "Free"
    rating: Optional[float] = None
    tags: List[str] = []
    itinerary: List[Dict[str, Any]] = []  # only for kind=plan


DISCOVER_SEED: List[Dict[str, Any]] = [
    # ---------- Famous ----------
    {
        "id": "famous-baga",
        "kind": "place", "category": "famous",
        "name": "Baga Beach",
        "region": "Goa, India",
        "hook": "Sunset shacks, jet-skis and Goa's most iconic nightlife.",
        "image": "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=940",
        "distance_km": 12.4, "best_time": "Nov – Feb, evenings",
        "entry_fee": "Free", "rating": 4.4,
        "tags": ["beach", "nightlife"],
    },
    {
        "id": "famous-hawa-mahal",
        "kind": "place", "category": "famous",
        "name": "Hawa Mahal",
        "region": "Jaipur, India",
        "hook": "The pink 'Palace of Winds' with 953 latticed windows.",
        "image": "https://images.unsplash.com/photo-1477587458883-47145ed94245?w=940",
        "distance_km": 3.1, "best_time": "Early morning",
        "entry_fee": "₹50", "rating": 4.5,
        "tags": ["culture", "photo"],
    },
    {
        "id": "famous-marine-drive",
        "kind": "place", "category": "famous",
        "name": "Marine Drive",
        "region": "Mumbai, India",
        "hook": "The 'Queen's Necklace' — 3km curved promenade lit at dusk.",
        "image": "https://images.pexels.com/photos/33948766/pexels-photo-33948766.jpeg",
        "distance_km": 5.6, "best_time": "Sunset",
        "entry_fee": "Free", "rating": 4.7,
        "tags": ["walk", "sunset"],
    },
    {
        "id": "famous-rohtang",
        "kind": "place", "category": "famous",
        "name": "Rohtang Pass",
        "region": "Manali, India",
        "hook": "Snow-clad Himalayan pass at 3,978m — permit required.",
        "image": "https://images.pexels.com/photos/32109154/pexels-photo-32109154.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
        "distance_km": 51.0, "best_time": "May – Oct",
        "entry_fee": "Permit ₹550", "rating": 4.6,
        "tags": ["mountain", "adventure"],
    },
    # ---------- Hidden gems ----------
    {
        "id": "hidden-cabo",
        "kind": "place", "category": "hidden",
        "name": "Cabo de Rama Fort",
        "region": "South Goa, India",
        "hook": "Cliff-side ruined fort with no crowds and Arabian Sea views.",
        "image": "https://images.unsplash.com/photo-1587974928400-2ad2b4d09b5e?w=940",
        "distance_km": 62.0, "best_time": "Late afternoon",
        "entry_fee": "Free", "rating": 4.6,
        "tags": ["offbeat", "history"],
    },
    {
        "id": "hidden-bhangarh",
        "kind": "place", "category": "hidden",
        "name": "Bhangarh Ruins",
        "region": "Rajasthan, India",
        "hook": "India's 'most haunted' 17th-century abandoned town — day visits only.",
        "image": "https://images.unsplash.com/photo-1590766940554-153ea28b135c?w=940",
        "distance_km": 84.0, "best_time": "Morning (closes at sunset)",
        "entry_fee": "₹25", "rating": 4.3,
        "tags": ["offbeat", "history"],
    },
    {
        "id": "hidden-kasol-side",
        "kind": "place", "category": "hidden",
        "name": "Rasol Village Trail",
        "region": "Parvati Valley, Himachal",
        "hook": "3-hour hike above Kasol to a car-less hamlet in pine forest.",
        "image": "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=940",
        "distance_km": 4.5, "best_time": "Apr – Jun, Sep – Oct",
        "entry_fee": "Free", "rating": 4.7,
        "tags": ["trek", "village"],
    },
    {
        "id": "hidden-neer",
        "kind": "place", "category": "hidden",
        "name": "Neer Garh Falls",
        "region": "Rishikesh, India",
        "hook": "Layered forest waterfall — 20-min walk from the highway.",
        "image": "https://images.unsplash.com/photo-1546484475-7f7bd55792da?w=940",
        "distance_km": 7.0, "best_time": "Post-monsoon",
        "entry_fee": "₹30", "rating": 4.4,
        "tags": ["nature", "waterfall"],
    },
    # ---------- Nearby ----------
    {
        "id": "nearby-cafe",
        "kind": "place", "category": "nearby",
        "name": "Blue Tokai Roasters",
        "region": "Near you",
        "hook": "Specialty single-origin coffee, laptop-friendly.",
        "image": "https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=940",
        "distance_km": 1.2, "best_time": "8am – 6pm",
        "entry_fee": "₹250 avg", "rating": 4.5,
        "tags": ["cafe", "wifi"],
    },
    {
        "id": "nearby-park",
        "kind": "place", "category": "nearby",
        "name": "Lodhi Gardens",
        "region": "Near you",
        "hook": "90-acre landscaped park around 15th-century tombs.",
        "image": "https://images.unsplash.com/photo-1547591891-0e88bab6a48a?w=940",
        "distance_km": 2.3, "best_time": "6am – 8am",
        "entry_fee": "Free", "rating": 4.6,
        "tags": ["park", "walk"],
    },
    {
        "id": "nearby-market",
        "kind": "place", "category": "nearby",
        "name": "Old Delhi Street Food Walk",
        "region": "Near you",
        "hook": "Chandni Chowk parathas, jalebis, kebabs — with a local guide.",
        "image": "https://images.unsplash.com/photo-1516684732162-798a0062be99?w=940",
        "distance_km": 6.8, "best_time": "Evening",
        "entry_fee": "₹800 tour", "rating": 4.8,
        "tags": ["food", "walk"],
    },
    # ---------- Themed plans (fully editable when saved) ----------
    {
        "id": "plan-goa-48h",
        "kind": "plan", "category": "plans",
        "name": "48 Hours in Goa",
        "region": "Goa, India",
        "hook": "Beaches, sunset shack + one hidden fort. Ideal for 2 friends.",
        "image": "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=940",
        "best_time": "Nov – Feb",
        "rating": 4.6,
        "tags": ["weekend", "beach"],
        "itinerary": [
            {"day": 1, "title": "North Goa Vibes", "items": [
                {"time": "10:00", "title": "Check in at Anjuna hostel", "category": "hotel", "location": "Anjuna", "duration_min": 60},
                {"time": "13:00", "title": "Fish thali at Vagator", "category": "restaurant", "location": "Vagator Beach", "duration_min": 60},
                {"time": "17:00", "title": "Sunset at Chapora Fort", "category": "attraction", "location": "Chapora Fort", "duration_min": 90},
                {"time": "21:00", "title": "Baga Beach nightlife", "category": "activity", "location": "Baga Beach", "duration_min": 180},
            ]},
            {"day": 2, "title": "South Goa Offbeat", "items": [
                {"time": "09:00", "title": "Drive to Cabo de Rama", "category": "transport", "location": "South Goa", "duration_min": 120},
                {"time": "11:30", "title": "Cabo de Rama fort walk", "category": "attraction", "location": "Cabo de Rama", "duration_min": 90},
                {"time": "14:00", "title": "Lunch at Palolem shack", "category": "restaurant", "location": "Palolem Beach", "duration_min": 90},
                {"time": "18:00", "title": "Drive back", "category": "transport", "duration_min": 120},
            ]},
        ],
    },
    {
        "id": "plan-chennai-food",
        "kind": "plan", "category": "plans",
        "name": "Chennai Street-Food Crawl",
        "region": "Chennai, India",
        "hook": "One evening, six stalls: idli, filter kaapi, sundal, kothu parotta.",
        "image": "https://images.unsplash.com/photo-1567337710282-00832b415979?w=940",
        "best_time": "Any evening",
        "rating": 4.8,
        "tags": ["food", "walk"],
        "itinerary": [
            {"day": 1, "title": "Mylapore to Marina", "items": [
                {"time": "17:00", "title": "Filter coffee at Mylapore", "category": "restaurant", "location": "Kapaleeshwarar Temple area", "duration_min": 30},
                {"time": "17:45", "title": "Idli-vada at Rayar's Mess", "category": "restaurant", "location": "Mylapore", "duration_min": 30},
                {"time": "18:45", "title": "Sundal on Marina Beach", "category": "restaurant", "location": "Marina Beach", "duration_min": 45},
                {"time": "20:00", "title": "Kothu parotta at Anna Nagar", "category": "restaurant", "location": "Anna Nagar", "duration_min": 45},
                {"time": "21:30", "title": "Jigarthanda dessert", "category": "restaurant", "location": "T. Nagar", "duration_min": 30},
            ]},
        ],
    },
    {
        "id": "plan-rishikesh-weekend",
        "kind": "plan", "category": "plans",
        "name": "Rishikesh Weekend Reset",
        "region": "Rishikesh, India",
        "hook": "Rafting, riverside yoga and a hidden waterfall — 3 days.",
        "image": "https://images.unsplash.com/photo-1546484475-7f7bd55792da?w=940",
        "best_time": "Feb – Apr, Sep – Nov",
        "rating": 4.7,
        "tags": ["adventure", "wellness"],
        "itinerary": [
            {"day": 1, "title": "Arrive & Laxman Jhula", "items": [
                {"time": "12:00", "title": "Check in near Tapovan", "category": "hotel", "duration_min": 60},
                {"time": "16:00", "title": "Walk Laxman & Ram Jhula", "category": "attraction", "duration_min": 120},
                {"time": "18:30", "title": "Ganga Aarti at Parmarth Niketan", "category": "activity", "duration_min": 60},
            ]},
            {"day": 2, "title": "Rafting + Falls", "items": [
                {"time": "09:00", "title": "White-water rafting Shivpuri", "category": "activity", "duration_min": 180},
                {"time": "14:00", "title": "Lunch riverside cafe", "category": "restaurant", "duration_min": 60},
                {"time": "16:00", "title": "Neer Garh Falls hike", "category": "attraction", "duration_min": 120},
            ]},
            {"day": 3, "title": "Yoga & Depart", "items": [
                {"time": "07:00", "title": "Riverside yoga session", "category": "activity", "duration_min": 90},
                {"time": "11:00", "title": "Cafe brunch at Little Buddha", "category": "restaurant", "duration_min": 90},
                {"time": "13:00", "title": "Depart for Delhi", "category": "transport", "duration_min": 300},
            ]},
        ],
    },
]


@api_router.get("/discover")
async def list_discover(category: Optional[str] = None):
    items = DISCOVER_SEED
    if category and category != "all":
        items = [i for i in items if i["category"] == category]
    return {"items": items, "count": len(items)}


@api_router.get("/discover/{place_id}")
async def get_discover(place_id: str):
    for i in DISCOVER_SEED:
        if i["id"] == place_id:
            return i
    raise HTTPException(404, "Place not found")


class SaveToTripRequest(BaseModel):
    place_id: str
    trip_id: Optional[str] = None  # if None, create a new trip
    day: int = 1


@api_router.post("/discover/save")
async def save_discover_to_trip(payload: SaveToTripRequest):
    place = next((i for i in DISCOVER_SEED if i["id"] == payload.place_id), None)
    if not place:
        raise HTTPException(404, "Place not found")

    # Themed plan → convert to a full trip (like ai/commit)
    if place["kind"] == "plan":
        trip = Trip(
            name=place["name"],
            destination=place["region"],
            currency="INR",
            budget=0,
            cover_url=place["image"],
            members=[Member(name="You", color="#D47A6A")],
        )
        await db.trips.insert_one(trip.dict())
        for day in place.get("itinerary", []):
            day_num = int(day.get("day", 1))
            for order, item in enumerate(day.get("items", [])):
                cat = item.get("category", "activity")
                if cat not in {"hotel", "attraction", "restaurant", "fuel", "medical", "shopping", "transport", "activity"}:
                    cat = "activity"
                it = ItineraryItem(
                    trip_id=trip.id,
                    day=day_num,
                    time=item.get("time", ""),
                    title=item.get("title", "Untitled"),
                    category=cat,
                    location=item.get("location"),
                    duration_min=int(item.get("duration_min", 60) or 60),
                    order=order,
                )
                await db.itinerary.insert_one(it.dict())
        return {"trip_id": trip.id, "created": True}

    # Regular place → append to trip (or create a new trip)
    trip_id = payload.trip_id
    if not trip_id:
        trip = Trip(
            name=place["name"],
            destination=place["region"],
            currency="INR",
            budget=0,
            cover_url=place["image"],
            members=[Member(name="You", color="#D47A6A")],
        )
        await db.trips.insert_one(trip.dict())
        trip_id = trip.id
        created = True
    else:
        existing = await db.trips.find_one({"id": trip_id}, {"_id": 0})
        if not existing:
            raise HTTPException(404, "Trip not found")
        created = False

    # find max order for the day
    same_day = await db.itinerary.find({"trip_id": trip_id, "day": payload.day}, {"_id": 0}).to_list(500)
    max_order = max([i.get("order", 0) for i in same_day], default=-1)

    cat = "activity"
    if "beach" in place.get("tags", []) or "sunset" in place.get("tags", []):
        cat = "attraction"
    elif "food" in place.get("tags", []) or "cafe" in place.get("tags", []):
        cat = "restaurant"
    elif "history" in place.get("tags", []) or "culture" in place.get("tags", []) or "photo" in place.get("tags", []):
        cat = "attraction"

    it = ItineraryItem(
        trip_id=trip_id,
        day=payload.day,
        title=place["name"],
        category=cat,
        location=place["region"],
        duration_min=120,
        notes=place["hook"],
        order=max_order + 1,
    )
    await db.itinerary.insert_one(it.dict())
    return {"trip_id": trip_id, "created": created, "item_id": it.id}


# ---------------------------------------------------------------------------
# App bootstrap
# ---------------------------------------------------------------------------

app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger(__name__)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
