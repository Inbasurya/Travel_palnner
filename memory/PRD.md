# AI Trip Planner — PRD (v1 MVP)

## One-liner
An AI travel operating system that combines planning, group expense splitting, and a proactive companion. Replaces Splitwise + Wanderlog + Google Maps + group chat.

## v1 (this build)

### Screens
- **Discover** (default tab) — vertical feed of famous, hidden-gem, nearby, and plan cards with scrim + meta row (distance/best time/price) and rating badge. Filter chips: For you / Famous / Hidden gems / Nearby / Plans. Loading skeletons + error retry.
- **Trips** (home) — active-trip hero + secondary widget stack (budget progress ring, next-up itinerary item, trip window). Single terracotta "Plan with AI" FAB. Empty state.
- **Wallet** (global) — light hero with ₹ amount, quiet Budget/Remaining/Trips stats. Per-trip progress rows.
- **You** — Plans library (`All / By duration / By vibe`, 12 curated templates) + settings.

### Signature features
- **AI Copilot** (context-aware, capped at 3 dismissible cards/day, real-signal-only):
  - `budget_overspend` — fires only when projected spend > budget × 1.05. Advisory; never blocks spending.
  - `meal_gap:lunch|dinner` — fires when no restaurant item covers the meal window.
  - Rain / traffic signals are on the roadmap until weather + maps integrations are wired — we refuse to fabricate them.
  - Dismissed suggestions are persisted per-trip and never resurface.
- **Templates library** — 12 AI-authored plans across durations (1/2/3 day, weekend) and vibes (beach, nightlife, hike, climb, surf, boat, food, resort, romantic). Surfaced in Discover, Profile, and Create-trip. All original content; photos from rights-cleared sources (Unsplash/Pexels). Every place is a real, verifiable location.
- **Auto-settlement** with debt-simplification (min transactions) + **UPI deep-link** — `upi://pay?pa=...&pn=...&am=X.XX&cu=INR&tn=...`. The app opens the user's own UPI app; it **never moves money**.
- **Receipt scan** — Gemini vision extracts merchant, amount, category → user confirms before saving. Manual fallback on any failure.
- **AI planning + assistant** — Gemini 3 Flash. Prompt → structured itinerary + budget breakdown + packing list.

### Architecture (non-negotiable)
- All arithmetic (budget, splits, settle-up, projections) is deterministic Python. LLM handles only language/phrasing.
- No auth (guest device account). Emergent Google Auth deferred.
- FastAPI + Motor (MongoDB). Expo Router (SDK 54).

## Not in v1 (roadmap)
- Rain / traffic Copilot signals (needs weather + maps integration).
- Chat, polls, ticket vault UI (endpoints exist), offline sync.
- Drag-and-drop itinerary reorder (current: edit + delete items).
- Live location share, translator, memories, gamification, AR.

## Business enhancement (candidate for v2)
Group referral: when a trip organizer invites 3 members, everyone gets +5 free AI plans. Zero-CAC network effect described in the original PRD.
