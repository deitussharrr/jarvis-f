import os
from functools import lru_cache

from dotenv import load_dotenv
from elevenlabs.client import ElevenLabs
from google import genai
from google.genai import types


load_dotenv()

GEMINI_TIMEOUT_MS = 40_000


@lru_cache(maxsize=1)
def get_gemini_client():
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is not configured in the environment.")
    return genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(
            timeout=GEMINI_TIMEOUT_MS,
            retry_options=types.HttpRetryOptions(attempts=1),
        ),
    )


@lru_cache(maxsize=1)
def get_elevenlabs_client():
    api_key = os.getenv("ELEVENLABS_API_KEY")
    if not api_key:
        raise RuntimeError("ELEVENLABS_API_KEY is not configured in the environment.")
    return ElevenLabs(api_key=api_key)


def generate_text(contents, system_instruction, temperature=0.7, response_mime_type=None):
    client = get_gemini_client()
    last_error = None
    for model_name in ("gemini-3.8-flash", "gemini-3.5-flash-lite"):
        try:
            config = {
                "system_instruction": system_instruction,
                "temperature": temperature,
            }
            if response_mime_type:
                config["response_mime_type"] = response_mime_type
            response = client.models.generate_content(
                model=model_name,
                contents=contents,
                config=types.GenerateContentConfig(**config),
            )
            if not response.text:
                raise RuntimeError("Gemini returned an empty response.")
            return response.text
        except Exception as error:
            last_error = error
    raise RuntimeError(f"Gemini could not complete the request: {last_error}") from last_error


def generate_jessica_audio(text):
    voice_id = os.getenv("JESSICA_VOICE_ID")
    if not voice_id:
        raise RuntimeError("JESSICA_VOICE_ID is not configured in the environment.")
    audio_stream = get_elevenlabs_client().text_to_speech.convert(
        voice_id=voice_id,
        model_id="eleven_flash_v2_5",
        text=text,
        output_format="mp3_44100_128",
    )
    return b"".join(audio_stream)
