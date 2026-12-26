# GoGuide AI — Future Plan & Post-Launch Roadmap (v1.1 – v2.0)

> **Launch Strategy (v1.0):** Keep the current AI pipeline (`app.py`, `orchestrator.py`, `curated_destinations.py`, `ai_safety.validate_plan`) as-is for v1 launch. It is fast, tested, and avoids external API failure points. Do **not** add extra LLM agents — invest in **deterministic verification and real data grounding** instead.

---

## v1.1 — Deterministic Geo/Fact Verifier (Phase 1: Pure Python, $0 Cost)

Add a lightweight, deterministic Python verifier node after itinerary generation (`orchestrator.py` / `ai_safety.py`) with **zero external API dependencies**:

- **Haversine Distance Check:** Compute exact km distances between Morning → Afternoon → Evening stops within each day.
- **Anti-Zig-Zag Auto-Reordering:** Run nearest-neighbor reordering on each day's stops so routes flow geographically (`A → B → C`) without extra LLM calls.
- **Outlier Coordinate Filter:** Flag or drop stops whose coordinates fall > 50 km outside the destination city center (unless explicitly marked as a Day Trip).
- **My Bookings Digital Pass, QR & Real Ticket Wallet (`my-bookings.jsx`):**
  - Replace the placeholder `GOGUIDE_<ref>` QR string with a **scannable Google Maps location URL** or **shareable GoGuide trip link** so scanning the QR opens something genuinely useful on another device.
  - Allow users to attach their **real PNR / hotel confirmation number** and upload/view their **PDF ticket or QR boarding pass offline** (after booking externally on Booking.com / Skyscanner / airlines) to turn My Bookings into a real personal travel wallet (with optional confirmation email forwarding/auto-import later).
- **Location Search Autocomplete Upgrade (`search-place.jsx`):**
  - Replace raw OpenStreetMap Nominatim autocomplete with cleaner, typo-tolerant `City, Country` search using either **Geoapify** (3,000 free req/day, no credit card) / **Photon**, or **backend-proxied Google Places Autocomplete** (400ms debounce, backend caching, hard daily quota cap within the free tier, and automatic OpenStreetMap fallback).
  - Keep turn-by-turn navigation on **free Google Maps deep links** (`$0`, unlimited, no API key required).

---

## v1.1b — AI Cost Optimization & Quality Evals (High-ROI, Low Complexity)

Reduce LLM API spend by 40–60% once real user traffic grows, without over-engineering:

- **Task-Based Model Routing (`app.py`):**
  - Route lightweight tasks (short AI Copilot Q&A, `/destination/interests`, `/destination/essentials`, simple 3-day free trips) to **`gemini-3.5-flash-lite`** (fastest & cheapest).
  - Keep **`gemini-3.5-flash`** for Deep Plans, 7–30 day Pro trips, and multi-city itineraries.
- **Persistent Plan Cache on Upstash Redis:**
  - Move `_PLAN_CACHE` (currently in-memory RAM) to the existing `UPSTASH_REDIS_REST_URL` so 24-hour cached itineraries survive Render restarts (`0 tokens` on cache hits).
- **Copilot Context Trimming:**
  - Cap `/chat` conversation history to the last **6–8 messages** (sliding window) to prevent input token bloat in long sessions.
- **Lightweight Before/After Evals Script:**
  - Run a small 10–15 prompt eval suite (e.g. Tokyo 5d, Istanbul Halal 3d, Europe multi-city 10d) through `ai_safety.validate_plan()` before and after any prompt or model change to track JSON validity, duplicate rate, latency, and token cost.
- **Explicitly Deferred (Not Needed Before 10k+ Daily Users):**
  - Explicit Prompt Caching (current system prompt is only ~150 tokens; threshold for savings is >1,024–2,048 tokens).
  - Semantic Vector Cache & Rerankers (extra embedding/vector DB cost outweighs Flash-Lite savings at early scale).
  - Offline Batch API (only useful later if pre-generating 100+ cities offline for `curated_destinations.py`).

---

## v1.2 — Place Geocoding + Upstash Redis Cache (Phase 2: Free / Low Cost)

Eliminate hallucinated restaurant/attraction names and inaccurate map pins:

- **Real Coordinate Verification:** Verify each generated `placeName + city` via a free geocoding endpoint (e.g., OpenStreetMap Photon / Nominatim with respectful rate limits) and overwrite AI-guessed `lat`/`lng`.
- **Upstash Redis Caching:** Cache verified place results (`{lat, lng, address, verified: true}`) for 30 days using the existing `UPSTASH_REDIS_REST_URL` integration in `app.py` (`< 5 ms` cache hits, `$0` repeat cost).

---

## v2.0 — Pro-Tier Grounding & Part 4 Competitive Features

Unlock once Pro subscriptions cover external API costs:

1. **Google Places API Integration (Backend-Proxied):**
   - Verified star ratings, real addresses, exact autocomplete, and high-res photos (with strict daily quota caps and Redis caching).
   - **Closing-Day Auto-Swap:** Compare each stop's opening hours against the trip's canonical `departureDate` weekday (e.g., if a museum is closed on Tuesday, automatically swap Day 2 and Day 3 in Python).
2. **Live Flight & Hotel Pricing + Affiliate Revenue:**
   - Replace tier estimates (`$280 / $650 / $1450` in `orchestrator.py`) with real-time fare & availability APIs (**Amadeus**, **Duffel**, **LiteAPI**, or **SerpApi** for Google Flights & Hotels), cached 6–12 hours by `(origin, destination, date)` and gated for Pro users.
   - Connect Booking.com / Trip.com / Skyscanner affiliate links so completed user bookings generate commission revenue to offset API costs.
3. **Direct In-App Booking & Automatic Confirmation Sync:**
   - Integrate in-app hotel checkout (**LiteAPI / Duffel Stays / Expedia Rapid**) and flight ticketing (**Duffel Flights**) with Stripe so real hotel vouchers and airline PNRs automatically sync into **My Bookings** (paired with an airline online check-in shortcut for 24-hour boarding passes).
4. **Tiered AI Model Routing:**
   - Keep Gemini Flash for Free-tier speed; route Pro-tier users to a higher-reasoning model (e.g., Gemini Pro) for complex multi-city trips.
5. **Custom Domain & Branded Auth Emails:**
   - Configure a custom domain (e.g., `goguide.ai`), enable Custom SMTP (Resend / Brevo) in Firebase Auth for `noreply@goguide.ai`, and connect a branded Firebase Auth Action URL (`auth.goguide.ai`).
6. **Emergency SOS (Real-Time Location Alert to Emergency Contacts):**
   - Optional 1-tap SOS trigger that shares the traveler's live GPS coordinates with their saved Emergency Contacts via SMS or backend alert (requires dedicated SMS/location permissions, explicit opt-in consent, and Play Store policy review — intentionally deferred from v1.0).
