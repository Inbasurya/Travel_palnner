# AI Trip Planner — PRD (v1 MVP)

## One-liner
An AI travel operating system that combines planning, navigation, group expense splitting, tickets, and memories into a single companion. Replaces Splitwise + Wanderlog + Google Maps + a group chat.

## Target users
- Group trip organizers
- Solo / couple travelers
- Budget-conscious students
- International travelers (India-first, INR default)

## v1 (this build) — Killer subset

**What ships:**
1. **Trip creation via AI** — Natural-language prompt ("4 friends, Goa, 5 days, ₹30,000 from Chennai") → structured trip + day-by-day itinerary + budget breakdown + packing list. Gemini 3 Flash.
2. **Trips list** — Hero cards with cover image, destination, member count, budget.
3. **Trip dashboard** — Overview with hero, quick actions, budget progress, day-1 preview, travelers.
4. **Itinerary builder** — Day-chip filter row, timeline cards with category icon + color, delete items.
5. **Interactive Map (list-based)** — Categorized pins per PRD (hotel/attraction/restaurant/fuel/medical/shopping) with distinct glyph+color, legend, filter chips, place list.
6. **Budget wallet + Expense tracker** — Per-trip and global. Equal-split expense creation with category + payer selection.
7. **Auto-settlement** — Debt-simplification algorithm (min transactions). Sticky "Your net balance" card.
8. **AI travel assistant** — Grounded chat per trip with suggestion chips.

## Stack
- **Frontend:** Expo Router (SDK 54), React Native, `expo-image`, `expo-linear-gradient`, Ionicons, `react-native-safe-area-context`, `@gorhom/bottom-sheet` (installed for future use).
- **Backend:** FastAPI + Motor (MongoDB) + `emergentintegrations` for Gemini 3 Flash.
- **Design:** Terracotta (`#D47A6A`) + Sage Green (`#7C9082`) on warm sand (`#F9F8F6`). System font (Plus Jakarta Sans not loaded to keep bundle simple).

## Backend endpoints (`/api`)
- `POST/GET /trips`, `GET/PATCH/DELETE /trips/{id}`
- `POST/DELETE /trips/{id}/members`
- `GET/POST /trips/{id}/itinerary`, `PATCH/DELETE /itinerary/{id}`
- `GET/POST /trips/{id}/pins`, `DELETE /pins/{id}`
- `GET/POST /trips/{id}/expenses`, `PATCH/DELETE /expenses/{id}`
- `GET /trips/{id}/settlement` — returns net balances + minimum transaction list
- `GET/POST /trips/{id}/tickets`, `DELETE /tickets/{id}`
- `POST /ai/plan` — Gemini structured itinerary
- `POST /ai/commit` — persists plan to trip + itinerary rows
- `POST /ai/assistant` — grounded assistant chat

## Data model
- MongoDB collections: `trips`, `itinerary`, `pins`, `expenses`, `tickets`
- All IDs are UUIDs (strings); `_id` never returned in API responses.
- Expenses use an equal/custom/percentage split with per-member `share` amounts.

## Auth
Guest device account only (no login for v1). Emergent Google Auth deferred to v2.

## Not in v1 (deferred)
- Chat + polls, ticket vault UI (endpoints exist), UPI QR scan, offline sync, real Places API integration, weather intelligence, translator, memories, gamification, AR mode, sustainability.

## Business enhancement (v2 candidate)
**Group referral loop** — When a trip organizer invites 3 members, everyone gets +5 free AI plans. This drives the network effect described in §8 of the original PRD (whole group joins) at zero paid-ad cost.
