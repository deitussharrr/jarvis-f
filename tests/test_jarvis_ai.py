from types import SimpleNamespace

import jarvis_ai


def test_gemini_client_bounds_requests(monkeypatch):
    options = {}

    def fake_client(**kwargs):
        options.update(kwargs)
        return object()

    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setattr(jarvis_ai.genai, "Client", fake_client)
    jarvis_ai.get_gemini_client.cache_clear()
    try:
        jarvis_ai.get_gemini_client()
    finally:
        jarvis_ai.get_gemini_client.cache_clear()

    http_options = options["http_options"]
    assert http_options.timeout == 40_000
    assert http_options.retry_options.attempts == 1


def test_generate_text_keeps_json_mode_when_falling_back(monkeypatch):
    calls = []

    class Models:
        def generate_content(self, model, contents, config):
            calls.append((model, config.response_mime_type))
            if len(calls) == 1:
                raise RuntimeError("primary model unavailable")
            return SimpleNamespace(text='{"reply_text":"Ready."}')

    monkeypatch.setattr(jarvis_ai, "get_gemini_client", lambda: SimpleNamespace(models=Models()))

    result = jarvis_ai.generate_text(
        ["prompt"],
        "Return JSON.",
        response_mime_type="application/json",
    )

    assert result == '{"reply_text":"Ready."}'
    assert calls == [
        ("gemini-3.8-flash", "application/json"),
        ("gemini-3.5-flash-lite", "application/json"),
    ]
