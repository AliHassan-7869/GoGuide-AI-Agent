from unittest.mock import Mock

from conftest import USER_HEADERS


def test_places_autocomplete_short_query_returns_empty(client):
    resp = client.get("/places/autocomplete?q=a", headers=USER_HEADERS)
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "success"
    assert data["suggestions"] == []


def test_places_autocomplete_nominatim_fallback_when_no_google_key(client, app, monkeypatch):
    monkeypatch.delenv("GOOGLE_PLACES_API_KEY", raising=False)
    monkeypatch.setattr(app, "_redis_cache_get", lambda _k: None)
    monkeypatch.setattr(app, "_redis_cache_set", lambda _k, _v, ttl=86400: None)

    mock_resp = Mock()
    mock_resp.raise_for_status = Mock()
    mock_resp.json.return_value = [
        {
            "place_id": 101,
            "name": "Lahore",
            "display_name": "Lahore, Punjab, Pakistan",
            "lat": "31.5204",
            "lon": "74.3587",
            "address": {"city": "Lahore", "state": "Punjab", "country": "Pakistan"},
        }
    ]
    monkeypatch.setattr(app.requests, "get", lambda *args, **kwargs: mock_resp)

    resp = client.get("/places/autocomplete?q=Lah", headers=USER_HEADERS)
    assert resp.status_code == 200
    data = resp.json()
    assert data["source"] == "nominatim"
    assert len(data["suggestions"]) == 1
    assert data["suggestions"][0]["city"] == "Lahore"
    assert data["suggestions"][0]["subtitle"] == "Punjab, Pakistan"


def test_places_autocomplete_google_places_with_session_token(client, app, monkeypatch):
    monkeypatch.setenv("GOOGLE_PLACES_API_KEY", "test-google-key")
    monkeypatch.setattr(app, "_redis_cache_get", lambda _k: None)
    monkeypatch.setattr(app, "_redis_cache_set", lambda _k, _v, ttl=86400: None)

    captured_params = {}

    def fake_get(url, params=None, **kwargs):
        captured_params["url"] = url
        captured_params["params"] = params or {}
        m = Mock()
        m.raise_for_status = Mock()
        m.json.return_value = {
            "status": "OK",
            "predictions": [
                {
                    "place_id": "ChIJTlP",
                    "description": "Tokyo, Japan",
                    "structured_formatting": {
                        "main_text": "Tokyo",
                        "secondary_text": "Japan",
                    },
                }
            ],
        }
        return m

    monkeypatch.setattr(app.requests, "get", fake_get)

    resp = client.get("/places/autocomplete?q=Tok&session_token=tok-123", headers=USER_HEADERS)
    assert resp.status_code == 200
    data = resp.json()
    assert data["source"] == "google_places"
    assert captured_params["params"]["sessiontoken"] == "tok-123"
    assert captured_params["params"]["types"] == "(cities)"
    assert data["suggestions"][0]["city"] == "Tokyo"
    assert data["suggestions"][0]["subtitle"] == "Japan"
