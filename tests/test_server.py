import base64
import io
import json

import pytest
from fastapi.testclient import TestClient
from PIL import Image

import server


@pytest.fixture
def client(tmp_path, monkeypatch):
    data_dir = tmp_path / "jarvis-data"
    monkeypatch.setattr(server, "DATA_DIR", data_dir)
    monkeypatch.setattr(server, "UPLOAD_DIR", data_dir / "media")
    monkeypatch.setattr(server, "DATABASE_PATH", data_dir / "jarvis.sqlite3")
    server.init_db()
    with TestClient(server.fastapi_app) as test_client:
        yield test_client


def register(client, email="style@example.com"):
    response = client.post(
        "/api/auth/register",
        json={"email": email, "password": "secure-style-password"},
    )
    assert response.status_code == 201
    return response.json()["access_token"]


def auth(token):
    return {"Authorization": f"Bearer {token}"}


def test_email_registration_and_login_are_normalized(client):
    registered = client.post(
        "/api/auth/register",
        json={"email": "  WOMEN.Style@Example.com  ", "password": "secure-style-password"},
    )
    assert registered.status_code == 201

    login = client.post(
        "/api/auth/login",
        json={"email": "women.style@example.com", "password": "secure-style-password"},
    )
    assert login.status_code == 200
    assert login.json()["access_token"]


def test_email_registration_rejects_duplicate_and_short_password(client):
    first = client.post(
        "/api/auth/register",
        json={"email": "duplicate@example.com", "password": "secure-style-password"},
    )
    duplicate = client.post(
        "/api/auth/register",
        json={"email": "DUPLICATE@example.com", "password": "another-secure-password"},
    )
    short = client.post(
        "/api/auth/register",
        json={"email": "short@example.com", "password": "short"},
    )

    assert first.status_code == 201
    assert duplicate.status_code == 409
    assert short.status_code == 422


def test_google_authorization_login_redirect_contains_state(client, monkeypatch):
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "google-client-id")
    monkeypatch.setenv("BACKEND_URL", "https://jarvis-api.luxera.digital")

    response = client.get("/api/auth/google/login", follow_redirects=False)

    assert response.status_code == 302
    assert response.headers["location"].startswith("https://accounts.google.com/o/oauth2/v2/auth?")
    assert "redirect_uri=https%3A%2F%2Fjarvis-api.luxera.digital%2Fapi%2Fauth%2Fgoogle%2Fcallback" in response.headers["location"]
    assert "google_oauth_state" in response.cookies


def test_google_authorization_callback_rejects_invalid_state(client, monkeypatch):
    monkeypatch.setenv("FRONTEND_URL", "https://jarvis.luxera.digital")

    response = client.get(
        "/api/auth/google/callback?code=test-code&state=wrong-state",
        cookies={"google_oauth_state": "correct-state"},
        follow_redirects=False,
    )

    assert response.status_code == 302
    assert response.headers["location"].startswith("https://jarvis.luxera.digital/?error=")


def test_google_login_creates_account_and_reuses_it(client, monkeypatch):
    monkeypatch.setattr(
        server,
        "verify_google_id_token",
        lambda _credential: ("google-user@example.com", "google-subject-123"),
    )

    first = client.post("/api/auth/google", json={"credential": "verified-google-token"})
    second = client.post("/api/auth/google", json={"credential": "verified-google-token"})

    assert first.status_code == 200
    assert second.status_code == 200
    assert first.json()["access_token"]
    assert first.json()["user"]["email"] == "google-user@example.com"
    assert first.json()["user"]["id"] == second.json()["user"]["id"]


def test_google_login_links_existing_email_account(client, monkeypatch):
    local_token = register(client, "linked-google@example.com")
    monkeypatch.setattr(
        server,
        "verify_google_id_token",
        lambda _credential: ("linked-google@example.com", "google-subject-linked"),
    )

    google = client.post("/api/auth/google", json={"credential": "verified-google-token"})

    assert google.status_code == 200
    profile = client.get("/api/profile", headers=auth(local_token))
    assert profile.status_code == 200
    google_profile = client.get("/api/profile", headers=auth(google.json()["access_token"]))
    assert google_profile.status_code == 200
    assert google_profile.json()["city"] == profile.json()["city"]


def make_looks(prices=(500, 700, 900)):
    return {
        "looks": [
            {
                "id": f"look-{index}",
                "name": f"Look {index}",
                "aesthetic": "Soft tailoring",
                "items": [
                    {
                        "name": f"Piece {index}",
                        "category": "Top",
                        "price_inr": price,
                        "search_term": f"piece {index}",
                    }
                ],
                "styling_notes": ["Keep the silhouette balanced."],
            }
            for index, price in enumerate(prices, start=1)
        ]
    }


def test_style_me_returns_three_budgeted_shoppable_looks(client, monkeypatch):
    monkeypatch.setattr(server, "generate_text", lambda *_args, **_kwargs: json.dumps(make_looks()))
    inspiration = [
        {
            "title": f"Popular look {index}",
            "image_url": f"https://i.pinimg.com/736x/12/ab/34/pin-{index}.jpg",
            "source_url": f"https://www.pinterest.com/pin/{index}",
            "provider": "Pinterest",
            "popularity_count": 2500 - index,
        }
        for index in range(2)
    ]
    monkeypatch.setattr(server, "fetch_outfit_inspiration", lambda _query: inspiration)
    token = register(client)
    response = client.post(
        "/api/style-me",
        headers=auth(token),
        json={
            "occasion": "Casual Hangout",
            "aesthetic": "Soft tailoring",
            "budget_inr": 2500,
            "city": "Chennai, IN",
            "weather": "Hot & humid",
        },
    )

    assert response.status_code == 200
    result = response.json()
    assert len(result["looks"]) == 3
    assert all(look["total_price_inr"] <= 2500 for look in result["looks"])
    assert all(look["inspirations"] == inspiration for look in result["looks"])
    assert all("pinterest.com/search/pins" in look["pinterest_search_url"] for look in result["looks"])
    assert set(result["looks"][0]["items"][0]["shopping_links"]) == set(server.SHOP_SEARCH_URLS)
    links = result["looks"][0]["items"][0]["shopping_links"]
    assert links["Myntra"] == "https://www.myntra.com/piece-1?rawQuery=piece%201"
    assert links["Savana"] == "https://www.savana.com/search/result/piece%201?source=1"


def test_style_me_rejects_ai_looks_that_break_budget(client, monkeypatch):
    monkeypatch.setattr(server, "generate_text", lambda *_args, **_kwargs: json.dumps(make_looks((2600, 700, 900))))
    token = register(client)
    response = client.post(
        "/api/style-me",
        headers=auth(token),
        json={"occasion": "Dinner", "aesthetic": "Minimalist", "budget_inr": 2500},
    )

    assert response.status_code == 502
    assert "exceeds" in response.json()["detail"]


def test_cors_headers_cover_unhandled_api_errors(client, monkeypatch):
    token = register(client, "cors-error@example.com")

    def fail_generation(*_args, **_kwargs):
        raise ValueError("simulated unhandled provider failure")

    monkeypatch.setattr(server, "generate_text", fail_generation)
    response = TestClient(server.app, raise_server_exceptions=False).post(
        "/api/style-me",
        headers={**auth(token), "Origin": "https://jarvis.luxera.digital"},
        json={"occasion": "Dinner", "aesthetic": "Minimalist", "budget_inr": 2500},
    )

    assert response.status_code == 500
    assert response.headers["access-control-allow-origin"] == "https://jarvis.luxera.digital"


def test_inspiration_search_returns_real_image_and_source_links(client, monkeypatch):
    results = [{
        "title": "Burgundy linen dinner outfit",
        "image_url": "https://images.example.com/editorial.jpg",
        "source_url": "https://www.pinterest.com/pin/456",
        "provider": "Pinterest",
    }]
    monkeypatch.setattr(server, "fetch_outfit_inspiration", lambda _query: results)
    token = register(client, "inspiration-search@example.com")

    response = client.get("/api/inspiration/search?q=burgundy%20linen", headers=auth(token))

    assert response.status_code == 200
    assert response.json()["results"][0]["image_url"] == results[0]["image_url"]
    assert response.json()["results"][0]["source_url"] == results[0]["source_url"]
    assert response.json()["search_url"].startswith("https://www.pinterest.com/search/pins/")


def test_unillustrated_user_pins_receive_portrait_fallback_and_source(client):
    token = register(client, "pin-fallback@example.com")
    saved = client.post(
        "/api/inspiration-pins",
        headers=auth(token),
        data={"title": "Monsoon linen edit"},
    )
    assert saved.status_code == 201

    pins = client.get("/api/inspiration-pins", headers=auth(token)).json()["pins"]

    assert pins[0]["image_url"] == ""
    assert "pinterest.com/search/pins" in pins[0]["source_url"]


def test_legacy_saved_looks_are_enriched_with_fetched_images(client, monkeypatch):
    token = register(client, "legacy-look@example.com")
    image = {
        "title": "A tailored dinner look",
        "image_url": "https://images.example.com/legacy.jpg",
        "source_url": "https://www.pinterest.com/pin/101",
        "provider": "Pinterest",
    }
    fetches = []

    def fake_fetch(query):
        fetches.append(query)
        return [image]

    monkeypatch.setattr(server, "fetch_outfit_inspiration", fake_fetch)
    client.post(
        "/api/saved-looks",
        headers=auth(token),
        json={"title": "Dinner tailoring", "look": {"name": "Dinner tailoring"}},
    )

    result = client.get("/api/saved-looks", headers=auth(token)).json()["looks"][0]["look"]
    client.get("/api/saved-looks", headers=auth(token))

    assert result["image_url"] == image["image_url"]
    assert len(fetches) == 1


def test_saved_looks_refresh_retailer_search_links(client):
    token = register(client, "saved-search-links@example.com")
    client.post(
        "/api/saved-looks",
        headers=auth(token),
        json={
            "title": "Linen edit",
            "look": {
                "name": "Linen edit",
                "image_url": "https://i.pinimg.com/736x/12/ab/34/pin.jpg",
                "items": [{
                    "name": "White linen shirt",
                    "search_term": "white linen shirt women",
                    "shopping_links": {
                        "Myntra": "https://www.myntra.com/search?q=old",
                        "Savana": "https://www.savana.com/search?q=old",
                    },
                }],
            },
        },
    )

    saved = client.get("/api/saved-looks", headers=auth(token)).json()["looks"][0]["look"]
    links = saved["items"][0]["shopping_links"]

    assert links["Myntra"] == "https://www.myntra.com/white-linen-shirt-women?rawQuery=white%20linen%20shirt%20women"
    assert links["Savana"] == "https://www.savana.com/search/result/white%20linen%20shirt%20women?source=1"


def test_fetch_outfit_inspiration_uses_serper_and_keeps_only_pinterest(monkeypatch):
    monkeypatch.setenv("SERPER_API_KEY", "test-serper-key")
    requests = []

    class FakeResponse:
        def raise_for_status(self):
            return None

        def json(self):
            return {"images": [
                {
                    "title": "First Pinterest look",
                    "imageUrl": "https://i.pinimg.com/736x/12/ab/34/first.jpg",
                    "link": "https://www.pinterest.com/pin/789",
                },
                {
                    "title": "Non-Pinterest result",
                    "imageUrl": "https://images.example.com/outfit.jpg",
                    "link": "https://example.com/outfit",
                },
            ]}

    def fake_post(url, json, headers, **_kwargs):
        requests.append((url, json, headers))
        return FakeResponse()

    monkeypatch.setattr(server.httpx, "post", fake_post)

    results = server.fetch_outfit_inspiration("editorial linen outfit")

    assert len(requests) == 1
    assert requests[0][0] == "https://google.serper.dev/images"
    assert "Pinterest" in requests[0][1]["q"]
    assert requests[0][2]["X-API-KEY"] == "test-serper-key"
    assert len(results) == 1
    assert results[0]["provider"] == "Pinterest"
    assert results[0]["title"] == "First Pinterest look"


def test_pinterest_search_does_not_fetch_unranked_public_html(monkeypatch):
    monkeypatch.delenv("SERPER_API_KEY", raising=False)

    def unexpected_request(*_args, **_kwargs):
        raise AssertionError("search provider must not be called without its key")

    monkeypatch.setattr(server.httpx, "post", unexpected_request)

    assert server.fetch_outfit_inspiration("women linen outfit") == []


def test_pinterest_results_reject_non_pinterest_image_and_source():
    assert server._inspiration_result(
        "Look",
        "https://images.example.com/look.jpg",
        "https://www.pinterest.com/pin/123",
        "Pinterest",
    ) is None
    assert server._inspiration_result(
        "Look",
        "https://i.pinimg.com/736x/12/ab/34/pin.jpg",
        "https://example.com/look",
        "Pinterest",
    ) is None


def test_fetch_outfit_inspiration_returns_empty_when_serper_has_no_results(monkeypatch):
    monkeypatch.setenv("SERPER_API_KEY", "test-serper-key")

    class EmptyResponse:
        def raise_for_status(self):
            return None

        def json(self):
            return {"images": []}

    monkeypatch.setattr(server.httpx, "post", lambda *_args, **_kwargs: EmptyResponse())

    results = server.fetch_outfit_inspiration("editorial linen outfit")

    assert results == []


def test_fetch_outfit_inspiration_uses_only_pinterest(monkeypatch):
    monkeypatch.setenv("SERPER_API_KEY", "test-serper-key")

    def unavailable(*_args, **_kwargs):
        raise server.httpx.ConnectError("network unavailable")

    monkeypatch.setattr(server.httpx, "post", unavailable)

    results = server.fetch_outfit_inspiration("soft tailoring")

    assert results == []


def test_private_records_cannot_be_deleted_by_another_user(client):
    owner_token = register(client, "owner@example.com")
    other_token = register(client, "other@example.com")
    saved = client.post(
        "/api/saved-looks",
        headers=auth(owner_token),
        json={"title": "Reception edit", "look": {"name": "Reception edit"}},
    )
    assert saved.status_code == 201
    update = client.patch(
        f"/api/saved-looks/{saved.json()['id']}",
        headers=auth(owner_token),
        json={"title": "Evening edit", "look": {"name": "Evening edit"}},
    )
    assert update.status_code == 200
    assert update.json()["look"]["name"] == "Evening edit"

    response = client.delete(f"/api/saved-looks/{saved.json()['id']}", headers=auth(other_token))

    assert response.status_code == 404
    invalid_pin = client.post(
        "/api/inspiration-pins",
        headers=auth(owner_token),
        data={"title": "Unsafe link", "source_url": "javascript:alert(1)"},
    )
    assert invalid_pin.status_code == 422


def test_profile_wardrobe_and_inspiration_are_user_scoped(client):
    owner_token = register(client, "archive-owner@example.com")
    other_token = register(client, "archive-other@example.com")

    profile = client.put(
        "/api/profile",
        headers=auth(owner_token),
        json={"city": "Mumbai, IN", "fit_preferences": "Relaxed linen"},
    )
    assert profile.status_code == 200
    assert client.get("/api/profile", headers=auth(owner_token)).json()["city"] == "Mumbai, IN"

    wardrobe = client.post(
        "/api/wardrobe",
        headers=auth(owner_token),
        data={"name": "Linen trousers", "category": "Bottoms", "color": "Ecru"},
    )
    pin = client.post(
        "/api/inspiration-pins",
        headers=auth(owner_token),
        data={"title": "Soft tailoring", "source_url": "https://example.com/pin"},
    )
    assert wardrobe.status_code == 201
    assert pin.status_code == 201
    assert len(client.get("/api/wardrobe", headers=auth(owner_token)).json()["items"]) == 1
    assert len(client.get("/api/inspiration-pins", headers=auth(owner_token)).json()["pins"]) == 1
    assert client.get("/api/wardrobe", headers=auth(other_token)).json()["items"] == []
    assert client.get("/api/inspiration-pins", headers=auth(other_token)).json()["pins"] == []


def test_outfit_check_returns_structured_critique_and_protected_audio(client, monkeypatch):
    critique = {
        "verdict": "A strong start",
        "summary": "The proportions feel easy and intentional.",
        "score": 8,
        "critique": [
            {"category": category, "observation": "The details work together.", "suggestion": "Keep this element."}
            for category in ("Fit", "Color", "Proportion", "Occasion", "Weather")
        ],
        "voice_script": "The proportions feel easy and intentional.",
    }
    monkeypatch.setattr(server, "generate_text", lambda *_args, **_kwargs: json.dumps(critique))
    monkeypatch.setattr(server, "generate_jessica_audio", lambda _text: b"mock-mp3-audio")
    owner_token = register(client, "outfit-owner@example.com")
    other_token = register(client, "outfit-other@example.com")
    image = io.BytesIO()
    Image.new("RGB", (8, 8), "white").save(image, format="PNG")

    response = client.post(
        "/api/outfit-check",
        headers=auth(owner_token),
        data={"mode": "Bestie"},
        files={"image": ("look.png", image.getvalue(), "image/png")},
    )

    assert response.status_code == 200
    body = response.json()
    assert len(body["critique"]) == 5
    audio_path = body["audio_url"]
    assert client.get(audio_path, headers=auth(owner_token)).content == b"mock-mp3-audio"
    assert client.get(audio_path, headers=auth(other_token)).status_code == 404


def test_assistant_chat_returns_short_voice_reply_action_and_quick_replies(client, monkeypatch):
    image = io.BytesIO()
    Image.new("RGB", (8, 8), "white").save(image, format="PNG")
    image_data = "data:image/png;base64," + base64.b64encode(image.getvalue()).decode("ascii")
    generated = {}
    response_payload = {
        "reply_text": " ".join(f"word{index}" for index in range(90)),
        "ui_action": {
            "type": "AUTO_STYLE_ME",
            "target_tab": "style",
            "params": {"occasion": "Dinner", "aesthetic": "Quiet luxury", "budget": 4500, "location": "Chennai, IN"},
        },
        "quick_replies": ["Make it more relaxed", "Show me date-night options"],
    }

    def fake_generate(contents, _system_instruction, **kwargs):
        generated["contents"] = contents
        generated["options"] = kwargs
        return json.dumps(response_payload)

    monkeypatch.setattr(server, "generate_text", fake_generate)
    monkeypatch.setattr(server, "generate_jessica_audio", lambda _text: b"mock-mp3-audio")
    token = register(client, "concierge@example.com")
    response = client.post(
        "/api/assistant/chat",
        headers=auth(token),
        json={
            "message": "Put together a dinner outfit for me.",
            "current_tab": "home",
            "user_profile": {"city": "Chennai, IN", "budget_inr": 4500},
            "chat_history": [{"role": "user", "content": "I like quiet luxury."}],
            "image_base64": image_data,
        },
    )

    assert response.status_code == 200
    result = response.json()
    assert len(result["reply_text"].split()) < 75
    assert result["ui_action"]["type"] == "AUTO_STYLE_ME"
    assert result["ui_action"]["params"]["budget"] == 4500
    assert len(result["quick_replies"]) == 2
    assert isinstance(generated["contents"][1], Image.Image)
    assert generated["options"]["response_mime_type"] == "application/json"
    assert client.get(result["audio_url"], headers=auth(token)).content == b"mock-mp3-audio"


def test_assistant_narration_mode_never_emits_an_ui_action(client, monkeypatch):
    monkeypatch.setattr(
        server,
        "generate_text",
        lambda *_args, **_kwargs: json.dumps({
            "reply_text": "Your three looks are ready.",
            "ui_action": {"type": "AUTO_STYLE_ME", "target_tab": "style", "params": {}},
            "quick_replies": ["Try a new look", "Change my budget"],
        }),
    )
    monkeypatch.setattr(server, "generate_jessica_audio", lambda _text: b"mock-mp3-audio")
    token = register(client, "narration@example.com")
    response = client.post(
        "/api/assistant/chat",
        headers=auth(token),
        json={
            "message": "Narrate the results.",
            "current_tab": "style",
            "user_profile": {},
            "chat_history": [],
            "narrate_only": True,
            "result_context": {"looks": [{"name": "Evening edit"}]},
        },
    )

    assert response.status_code == 200
    assert response.json()["ui_action"]["type"] == "NONE"
