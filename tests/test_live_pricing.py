import sys
from pathlib import Path
from unittest.mock import MagicMock, patch

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import live_pricing  # noqa: E402


def setup_function():
    live_pricing._MEMORY_CACHE.clear()


def test_resolve_iata_known_and_unknown():
    assert live_pricing.resolve_iata("Lahore, Pakistan") == "LHE"
    assert live_pricing.resolve_iata("Dubai") == "DXB"
    assert live_pricing.resolve_iata("IST") == "IST"
    assert live_pricing.resolve_iata("Current Location") is None
    assert live_pricing.resolve_iata("Home Airport") is None
    assert live_pricing.resolve_iata("TinyUnknownVillage") is None


def test_no_key_returns_none_without_http(monkeypatch):
    monkeypatch.delenv("SERPAPI_API_KEY", raising=False)
    with patch("live_pricing.requests.get") as mock_get:
        assert live_pricing.fetch_live_prices("Dubai, UAE", 4, "moderate", "Lahore") is None
        mock_get.assert_not_called()


def test_fetch_live_hotels_parses_and_caches(monkeypatch):
    monkeypatch.setenv("SERPAPI_API_KEY", "test-key")
    monkeypatch.delenv("UPSTASH_REDIS_REST_URL", raising=False)

    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.json.return_value = {
        "properties": [
            {
                "name": "Budget Inn Dubai",
                "rate_per_night": {"extracted_lowest": 55},
                "overall_rating": 4.2,
                "gps_coordinates": {"latitude": 25.25, "longitude": 55.31},
                "nearby_places": [{"name": "Deira"}],
            },
            {
                "name": "Midtown Suites",
                "rate_per_night": {"extracted_lowest": 140},
                "overall_rating": 4.6,
                "gps_coordinates": {"latitude": 25.20, "longitude": 55.27},
                "nearby_places": [{"name": "Downtown"}],
            },
            {
                "name": "Grand Palace",
                "rate_per_night": {"extracted_lowest": 420},
                "overall_rating": 4.9,
                "gps_coordinates": {"latitude": 25.19, "longitude": 55.28},
                "nearby_places": [{"name": "Burj Khalifa"}],
            },
        ]
    }

    with patch("live_pricing.requests.get", return_value=mock_resp) as mock_get:
        eco = live_pricing.fetch_live_hotels("Dubai, UAE", 4, "economical")
        assert len(eco) == 3
        assert eco[0]["name"] == "Budget Inn Dubai"
        assert eco[0]["price"] == "$55 per night"
        assert eco[0]["isEstimate"] is False
        assert eco[0]["priceSource"] == "live_google_hotels"

        # Second call hits memory cache (0 extra HTTP calls)
        eco_cached = live_pricing.fetch_live_hotels("Dubai, UAE", 4, "economical")
        assert eco_cached == eco
        assert mock_get.call_count == 1

        lux = live_pricing.fetch_live_hotels("Dubai, UAE", 4, "luxury")
        assert lux[0]["name"] == "Grand Palace"


def test_fetch_live_flights_parses_real_offer(monkeypatch):
    monkeypatch.setenv("SERPAPI_API_KEY", "test-key")
    monkeypatch.delenv("UPSTASH_REDIS_REST_URL", raising=False)

    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.json.return_value = {
        "best_flights": [
            {
                "price": 312,
                "total_duration": 225,
                "flights": [{"airline": "Emirates"}],
            }
        ]
    }

    with patch("live_pricing.requests.get", return_value=mock_resp):
        flight = live_pricing.fetch_live_flights("Lahore, Pakistan", "Dubai, UAE", 4)
        assert flight is not None
        assert flight["originIata"] == "LHE"
        assert flight["destIata"] == "DXB"
        assert flight["price"] == "$312"
        assert flight["priceValue"] == 312
        assert flight["airline"] == "Emirates"
        assert flight["duration"] == "3h 45m"
        assert flight["stops"] == "Non-stop"
        assert flight["isEstimate"] is False


def test_network_error_fails_gracefully(monkeypatch):
    monkeypatch.setenv("SERPAPI_API_KEY", "test-key")
    monkeypatch.delenv("UPSTASH_REDIS_REST_URL", raising=False)

    with patch("live_pricing.requests.get", side_effect=RuntimeError("timeout")):
        assert live_pricing.fetch_live_hotels("Paris, France", 3, "moderate") == []
        assert live_pricing.fetch_live_flights("London, UK", "Paris, France", 3) is None


def test_apply_and_format_live_prices():
    plan = {"trip": {"destination": "Dubai", "budget": "Moderate", "hotels": [{"name": "Old"}]}}
    live = {
        "hotels": [
            {
                "name": "Real Hotel",
                "address": "Downtown",
                "price": "$150 per night",
                "nightlyRate": 150,
                "rating": "4.7",
                "coordinates": {"lat": 25.2, "lng": 55.27},
                "isEstimate": False,
                "priceSource": "live_google_hotels",
            }
        ],
        "flight": {
            "originIata": "LHE",
            "destIata": "DXB",
            "price": "$312",
            "priceValue": 312,
            "airline": "Emirates",
            "duration": "3h 45m",
            "stops": "Non-stop",
            "isEstimate": False,
            "priceSource": "live_google_flights",
        },
    }

    prompt_note = live_pricing.format_live_prices_for_prompt(live)
    assert "Real Hotel ($150 per night" in prompt_note
    assert "$312 on Emirates" in prompt_note

    updated = live_pricing.apply_live_prices_to_plan(plan, live)
    assert updated["trip"]["hotels"][0]["name"] == "Real Hotel"
    assert updated["trip"]["hotelsPriceSource"] == "live_google_hotels"
    assert updated["trip"]["flights"]["price"] == "$312"
    assert updated["trip"]["flights"]["isEstimate"] is False
    assert updated["trip"]["budget"] == "Moderate"
