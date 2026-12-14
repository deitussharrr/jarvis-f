# JARVIS — Your Personal Stylist

JARVIS pairs the existing Streamlit styling demo with a FastAPI service and a React editorial app. Gemini powers outfit suggestions and image critiques; ElevenLabs generates Jessica's spoken critique. User accounts and their profile, wardrobe, inspiration pins, saved looks, and generated audio are stored locally in SQLite and the `data/` folder.

## Configuration

JARVIS is a women-only personal styling app. The backend reads `GEMINI_API_KEY`, `ELEVENLABS_API_KEY`, and `JESSICA_VOICE_ID` from `.env`. For Google login, set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `BACKEND_URL`, and `FRONTEND_URL`. Pinterest inspiration requires `SERPER_API_KEY`; results are restricted to Pinterest pin pages and Pinterest-hosted images. Without it, the app links to Pinterest search but cannot show pin results. Keep `.env` private and never expose provider secrets.

## Run locally

1. Install Python dependencies: `python -m pip install -r requirements.txt`
2. Start the API from the workspace root: `python -m uvicorn server:app --reload --port 8001`
3. In `frontend/`, install dependencies with `npm install`, then start Vite with `npm run dev`.
4. Open the Vite URL (normally `http://localhost:5173`) and create an account.

The frontend calls the API at `http://localhost:8001` by default; override it with `VITE_API_URL` if needed. FastAPI CORS is limited to the local Vite origins.

### Cloudflare Tunnel

Set `JARVIS_ALLOWED_ORIGINS` on the backend to the exact public HTTPS frontend origin(s), for example `https://jarvis.example.com`. Set `VITE_API_URL` in `frontend/.env` to the public API origin, for example `https://api.example.com`, or omit it only when the frontend and API share the same public origin and `/api` is routed to FastAPI.

Add the public frontend HTTPS origin to the Google OAuth Web client as an authorized JavaScript origin. Also use the public origin for `VITE_GOOGLE_CLIENT_ID`; `GOOGLE_CLIENT_ID` remains the matching backend client ID.

## API surface

- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/google`, and `POST /api/auth/logout` manage local and Google accounts and bearer sessions.
- `POST /api/style-me` generates three budget-validated looks with itemized estimates and retailer search links.
- `GET /api/inspiration/search?q=...` finds Pinterest image-search results and source links for the Pinterest Inspo board; it requires `SERPER_API_KEY`.
- `POST /api/outfit-check` accepts an image and stylist mode, then returns critique data and Jessica's protected MP3 URL.
- `POST /api/assistant/chat` powers Jessica's voice concierge, guided walkthroughs, quick replies, and validated UI actions.
- Authenticated profile, wardrobe, inspiration-pin, and saved-look routes provide user-scoped persistent storage.
- `GET /api/health` is public. All other user data and media routes require `Authorization: Bearer <token>`.

## Existing Streamlit app

The existing UI remains available with `streamlit run app.py`; both interfaces use the shared Gemini and ElevenLabs helpers in `jarvis_ai.py`.

## Visual assets and AI integrations

The campaign hero uses CSS-created editorial/chrome artwork as an explicitly illustrative visual placeholder, not a real garment or generated shopping result. Outfit suggestions and critiques are women-only and generated through Gemini; inspiration is sourced only from Pinterest; retailer links are live search URLs; and Jessica audio is generated through ElevenLabs. Live Call explicitly requests browser microphone permission and requires HTTPS or localhost in a supported browser.

## Local data

SQLite and protected uploaded/generated media are kept in `data/` by default. Set `JARVIS_DATA_DIR` to use another local data directory. Uploaded images are limited to JPEG, PNG, or WebP up to 10 MB.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for local setup, validation, secret-handling rules, and the pull request workflow.
