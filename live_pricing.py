"""
Optional Live Pricing Grounding (SerpApi Google Hotels & Google Flights)
========================================================================
Fetches real date-based hotel nightly rates and round-trip flight fares when
`SERPAPI_API_KEY` is configured on the server (Render). Results are cached for
24 hours in Upstash Redis (falling back to bounded in-memory RAM) so repeated
searches for the same destination/route cost 0 extra API calls.

Design invariants:
- Zero overhead and zero behavior change when `SERPAPI_API_KEY` is unset.
- Never raises: network errors, timeouts, or quota exhaustion (`429`) return None
  so `/plan` and `/plan-deep` keep working seamlessly with estimated pricing.
- Never invents prices: only marks `isEstimate: False` when real provider data
  is actually returned.
"""

from __future__ import annotations

import hashlib
import json
import logging
import os
import threading
import time
from datetime import datetime, timedelta
from typing import Any, Optional

import requests

logger = logging.getLogger("goguide.live_pricing")

SERPAPI_URL = "https://serpapi.com/search.json"
LIVE_PRICE_TIMEOUT = (3, 5)  # (connect, read) seconds
LIVE_CACHE_TTL_SECONDS = 24 * 60 * 60  # 24 hours
_MEMORY_CACHE_MAX = 200

_MEMORY_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}
_CACHE_LOCK = threading.Lock()

# Small city/country -> primary IATA directory for real flight offer queries
_CITY_TO_IATA: dict[str, str] = {
    "lahore": "LHE",
    "karachi": "KHI",
    "islamabad": "ISB",
    "pakistan": "ISB",
    "delhi": "DEL",
    "new delhi": "DEL",
    "mumbai": "BOM",
    "india": "DEL",
    "dubai": "DXB",
    "uae": "DXB",
    "united arab emirates": "DXB",
    "abu dhabi": "AUH",
    "doha": "DOH",
    "qatar": "DOH",
    "jeddah": "JED",
    "riyadh": "RUH",
    "saudi arabia": "JED",
    "istanbul": "IST",
    "turkey": "IST",
    "turkiye": "IST",
    "cairo": "CAI",
    "london": "LHR",
    "uk": "LHR",
    "united kingdom": "LHR",
    "manchester": "MAN",
    "edinburgh": "EDI",
    "paris": "CDG",
    "france": "CDG",
    "rome": "FCO",
    "italy": "FCO",
    "milan": "MXP",
    "venice": "VCE",
    "zurich": "ZRH",
    "switzerland": "ZRH",
    "geneva": "GVA",
    "frankfurt": "FRA",
    "berlin": "BER",
    "munich": "MUC",
    "germany": "FRA",
    "amsterdam": "AMS",
    "madrid": "MAD",
    "barcelona": "BCN",
    "spain": "MAD",
    "athens": "ATH",
    "santorini": "JTR",
    "greece": "ATH",
    "tokyo": "HND",
    "japan": "HND",
    "kyoto": "KIX",
    "osaka": "KIX",
    "bali": "DPS",
    "indonesia": "DPS",
    "bangkok": "BKK",
    "thailand": "BKK",
    "singapore": "SIN",
    "kuala lumpur": "KUL",
    "malaysia": "KUL",
    "seoul": "ICN",
    "south korea": "ICN",
    "male": "MLE",
    "maldives": "MLE",
    "new york": "JFK",
    "nyc": "JFK",
    "usa": "JFK",
    "united states": "JFK",
    "los angeles": "LAX",
    "toronto": "YYZ",
    "canada": "YYZ",
    "sydney": "SYD",
    "australia": "SYD",
}

_SKIP_ORIGINS = {"", "current location", "home airport", "unknown", "none"}


def is_live_pricing_configured() -> bool:
    return bool(os.getenv("SERPAPI_API_KEY", "").strip())


def resolve_iata(place: Optional[str]) -> Optional[str]:
    """Return a known 3-letter IATA airport code, or None if unknown (never guesses)."""
    raw = str(place or "").strip()
    if not raw:
        return None
    lower = raw.lower()
    if lower in _SKIP_ORIGINS:
        return None
    # Direct 3-letter code already passed
    if len(raw) == 3 and raw.isalpha():
        return raw.upper()
    primary = lower.split(",")[0].strip()
    if primary in _CITY_TO_IATA:
        return _CITY_TO_IATA[primary]
    for key, code in _CITY_TO_IATA.items():
        if key in lower:
            return code
    return None


def _default_dates(days: int) -> tuple[str, str]:
    """Use near-future travel dates (14 days out) when the caller doesn't pass specific dates."""
    start = datetime.utcnow().date() + timedelta(days=14)
    end = start + timedelta(days=max(1, int(days)))
    return start.isoformat(), end.isoformat()


def _cache_key(prefix: str, *parts: str) -> str:
    raw = "|".join(str(p or "").strip().lower() for p in parts)
    digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()[:16]
    return f"goguide:liveprice:{prefix}:{digest}"


def _redis_config() -> tuple[str, str]:
    url = os.getenv("UPSTASH_REDIS_REST_URL", "").rstrip("/")
    token = os.getenv("UPSTASH_REDIS_REST_TOKEN", "")
    return url, token


def _cache_get(key: str) -> Optional[dict[str, Any]]:
    now = time.time()
    with _CACHE_LOCK:
        entry = _MEMORY_CACHE.get(key)
        if entry and now - entry[0] < LIVE_CACHE_TTL_SECONDS:
            return entry[1]
        if entry:
            _MEMORY_CACHE.pop(key, None)

    redis_url, redis_token = _redis_config()
    if not (redis_url and redis_token):
        return None
    try:
        resp = requests.get(
            f"{redis_url}/get/{key}",
            headers={"Authorization": f"Bearer {redis_token}"},
            timeout=(2, 3),
        )
        if resp.status_code != 200:
            return None
        result = resp.json().get("result")
        if not result:
            return None
        data = json.loads(result)
        if isinstance(data, dict):
            with _CACHE_LOCK:
                _MEMORY_CACHE[key] = (now, data)
            return data
    except Exception as e:
        logger.debug("Live price Redis GET skipped: %s", e)
    return None


def _cache_set(key: str, value: dict[str, Any]) -> None:
    now = time.time()
    with _CACHE_LOCK:
        if len(_MEMORY_CACHE) >= _MEMORY_CACHE_MAX:
            expired = [k for k, (ts, _) in _MEMORY_CACHE.items() if now - ts >= LIVE_CACHE_TTL_SECONDS]
            for k in expired:
                _MEMORY_CACHE.pop(k, None)
            while len(_MEMORY_CACHE) >= _MEMORY_CACHE_MAX:
                oldest = min(_MEMORY_CACHE, key=lambda k: _MEMORY_CACHE[k][0])
                _MEMORY_CACHE.pop(oldest, None)
        _MEMORY_CACHE[key] = (now, value)

    redis_url, redis_token = _redis_config()
    if not (redis_url and redis_token):
        return
    try:
        serialized = json.dumps(value, ensure_ascii=False)
        requests.post(
            f"{redis_url}/setex/{key}/{LIVE_CACHE_TTL_SECONDS}",
            headers={"Authorization": f"Bearer {redis_token}"},
            data=serialized.encode("utf-8"),
            timeout=(2, 3),
        )
    except Exception as e:
        logger.debug("Live price Redis SETEX skipped: %s", e)


def _budget_class(budget: str) -> str:
    b = str(budget or "moderate").lower()
    if any(w in b for w in ("economical", "cheap", "budget")):
        return "economical"
    if any(w in b for w in ("luxury", "premium", "upscale")):
        return "luxury"
    return "moderate"


def _extract_nightly_usd(prop: dict[str, Any]) -> Optional[int]:
    rate = prop.get("rate_per_night") or {}
    val = rate.get("extracted_lowest")
    if isinstance(val, (int, float)) and val > 0:
        return int(round(val))
    total = (prop.get("total_rate") or {}).get("extracted_lowest")
    if isinstance(total, (int, float)) and total > 0:
        return int(round(total))
    return None


def _select_hotels_for_tier(hotels: list[dict[str, Any]], tier: str, limit: int = 4) -> list[dict[str, Any]]:
    priced = [h for h in hotels if isinstance(h.get("nightlyRate"), int)]
    if not priced:
        return hotels[:limit]
    sorted_asc = sorted(priced, key=lambda h: h["nightlyRate"])
    if tier == "economical":
        return sorted_asc[:limit]
    if tier == "luxury":
        return list(reversed(sorted_asc[-limit:]))
    # moderate: pick middle slice
    mid_start = max(0, (len(sorted_asc) - limit) // 2)
    return sorted_asc[mid_start : mid_start + limit]


def fetch_live_hotels(destination: str, days: int, budget: str = "moderate", api_key: Optional[str] = None) -> list[dict[str, Any]]:
    """Fetch real hotel nightly rates from SerpApi Google Hotels. Returns [] on unavailable/error."""
    key = (api_key if api_key is not None else os.getenv("SERPAPI_API_KEY", "")).strip()
    if not key or not destination:
        return []
    tier = _budget_class(budget)
    check_in, check_out = _default_dates(days)
    ck = _cache_key("hotels", destination, tier, check_in, check_out)
    cached = _cache_get(ck)
    if cached and isinstance(cached.get("hotels"), list):
        return cached["hotels"]

    city = str(destination).split(",")[0].strip()
    try:
        resp = requests.get(
            SERPAPI_URL,
            params={
                "engine": "google_hotels",
                "q": f"hotels in {city}",
                "check_in_date": check_in,
                "check_out_date": check_out,
                "currency": "USD",
                "hl": "en",
                "api_key": key,
            },
            timeout=LIVE_PRICE_TIMEOUT,
        )
        if resp.status_code != 200:
            logger.warning("SerpApi hotels returned HTTP %s", resp.status_code)
            return []
        props = resp.json().get("properties") or []
    except Exception as e:
        logger.warning("SerpApi hotels request failed: %s", type(e).__name__)
        return []

    parsed: list[dict[str, Any]] = []
    for p in props:
        if not isinstance(p, dict) or not p.get("name"):
            continue
        nightly = _extract_nightly_usd(p)
        if nightly is None:
            continue
        gps = p.get("gps_coordinates") or {}
        lat = gps.get("latitude")
        lng = gps.get("longitude")
        rating = p.get("overall_rating")
        parsed.append(
            {
                "name": str(p["name"]).strip()[:100],
                "address": str(p.get("nearby_places", [{}])[0].get("name") or city).strip()[:120]
                if isinstance(p.get("nearby_places"), list) and p.get("nearby_places")
                else city,
                "price": f"${nightly} per night",
                "nightlyRate": nightly,
                "rating": f"{float(rating):.1f}" if isinstance(rating, (int, float)) else "4.5",
                "coordinates": {
                    "lat": float(lat) if isinstance(lat, (int, float)) else 0.0,
                    "lng": float(lng) if isinstance(lng, (int, float)) else 0.0,
                },
                "isEstimate": False,
                "priceSource": "live_google_hotels",
            }
        )

    selected = _select_hotels_for_tier(parsed, tier, limit=4)
    if selected:
        _cache_set(ck, {"hotels": selected, "fetchedAt": check_in})
    return selected


def fetch_live_flights(origin: Optional[str], destination: str, days: int, api_key: Optional[str] = None) -> Optional[dict[str, Any]]:
    """Fetch lowest real round-trip flight fare from SerpApi Google Flights. Returns None on unavailable/error."""
    key = (api_key if api_key is not None else os.getenv("SERPAPI_API_KEY", "")).strip()
    if not key:
        return None
    orig_iata = resolve_iata(origin)
    dest_iata = resolve_iata(destination)
    if not orig_iata or not dest_iata or orig_iata == dest_iata:
        return None

    dep_date, ret_date = _default_dates(days)
    ck = _cache_key("flights", orig_iata, dest_iata, dep_date, ret_date)
    cached = _cache_get(ck)
    if cached and isinstance(cached.get("flight"), dict):
        return cached["flight"]

    try:
        resp = requests.get(
            SERPAPI_URL,
            params={
                "engine": "google_flights",
                "departure_id": orig_iata,
                "arrival_id": dest_iata,
                "outbound_date": dep_date,
                "return_date": ret_date,
                "currency": "USD",
                "hl": "en",
                "api_key": key,
            },
            timeout=LIVE_PRICE_TIMEOUT,
        )
        if resp.status_code != 200:
            logger.warning("SerpApi flights returned HTTP %s", resp.status_code)
            return None
        data = resp.json()
        options = data.get("best_flights") or data.get("other_flights") or []
    except Exception as e:
        logger.warning("SerpApi flights request failed: %s", type(e).__name__)
        return None

    if not isinstance(options, list) or not options:
        return None

    best = options[0] if isinstance(options[0], dict) else None
    if not best:
        return None
    price = best.get("price")
    if not isinstance(price, (int, float)) or price <= 0:
        return None
    legs = best.get("flights") or []
    first_leg = legs[0] if isinstance(legs, list) and legs and isinstance(legs[0], dict) else {}
    airline = str(first_leg.get("airline") or "").strip()
    total_mins = best.get("total_duration")
    duration = f"{int(total_mins) // 60}h {int(total_mins) % 60}m" if isinstance(total_mins, (int, float)) and total_mins > 0 else ""
    stops_count = max(0, len(legs) - 1) if isinstance(legs, list) and legs else 0
    stops = "Non-stop" if stops_count == 0 else f"{stops_count} Stop" if stops_count == 1 else f"{stops_count} Stops"

    flight = {
        "originIata": orig_iata,
        "destIata": dest_iata,
        "price": f"${int(round(price))}",
        "priceValue": int(round(price)),
        "airline": airline or None,
        "duration": duration or None,
        "stops": stops,
        "isEstimate": False,
        "priceSource": "live_google_flights",
        "sampleDates": f"{dep_date} to {ret_date}",
    }
    _cache_set(ck, {"flight": flight})
    return flight


def fetch_live_prices(destination: str, days: int, budget: str = "moderate", origin: Optional[str] = None) -> Optional[dict[str, Any]]:
    """Fetch both live hotel and flight pricing when `SERPAPI_API_KEY` is configured. Never raises."""
    if not is_live_pricing_configured():
        return None
    hotels = fetch_live_hotels(destination, days, budget)
    flight = fetch_live_flights(origin, destination, days)
    if not hotels and not flight:
        return None
    return {"hotels": hotels, "flight": flight}


def format_live_prices_for_prompt(live: Optional[dict[str, Any]]) -> str:
    """Render verified hotel/flight pricing as a short grounding block for the AI prompt."""
    if not live:
        return ""
    lines = ["Verified live pricing (prefer these real hotels and prices instead of guessing):"]
    for h in live.get("hotels") or []:
        lines.append(f"- Hotel: {h['name']} ({h['price']}, rating {h.get('rating', '4.5')})")
    flight = live.get("flight")
    if flight:
        airline_part = f" on {flight['airline']}" if flight.get("airline") else ""
        lines.append(
            f"- Sample round-trip flight ({flight['originIata']} to {flight['destIata']}): {flight['price']}{airline_part} ({flight['stops']})"
        )
    return "\n" + "\n".join(lines) + "\n"


def apply_live_prices_to_plan(plan_data: Optional[dict[str, Any]], live: Optional[dict[str, Any]]) -> Optional[dict[str, Any]]:
    """Overlay verified live hotels/flight pricing onto a validated plan dict without removing existing fields."""
    if not isinstance(plan_data, dict) or not live:
        return plan_data
    trip = plan_data.get("trip") if isinstance(plan_data.get("trip"), dict) else plan_data
    if not isinstance(trip, dict):
        return plan_data

    live_hotels = live.get("hotels") or []
    if live_hotels:
        trip["hotels"] = live_hotels
        trip["hotelsPriceSource"] = "live_google_hotels"

    live_flight = live.get("flight")
    if live_flight:
        existing_flights = trip.get("flights") if isinstance(trip.get("flights"), dict) else {}
        merged = {**existing_flights}
        merged["price"] = live_flight["price"]
        merged["priceValue"] = live_flight["priceValue"]
        merged["originIata"] = live_flight["originIata"]
        merged["destIata"] = live_flight["destIata"]
        if live_flight.get("airline"):
            merged["airline"] = live_flight["airline"]
        if live_flight.get("duration"):
            merged["duration"] = live_flight["duration"]
        merged["stops"] = live_flight["stops"]
        merged["isEstimate"] = False
        merged["priceSource"] = "live_google_flights"
        trip["flights"] = merged

    return plan_data
