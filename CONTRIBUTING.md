# Contributing to JARVIS

## Prerequisites

- Python 3.11 or newer
- Node.js 20 or newer
- An OAuth 2.0 Web client for Google login
- API keys for Gemini and ElevenLabs when testing AI features

## Local setup

1. Fork `farahfalakm/jarvis` and clone your fork.
2. Install Python dependencies:

   ```powershell
   python -m pip install -r requirements.txt
   ```

3. Copy `.env.example` to `.env` and fill in the provider values needed for your work.
4. Start the backend:

   ```powershell
   python -m uvicorn server:app --reload --port 8001
   ```

5. Copy `frontend/.env.example` to `frontend/.env`.
6. Install and start the frontend:

   ```powershell
   cd frontend
   npm ci
   npm run dev
   ```

## Development rules

- Never commit `.env`, OAuth secrets, API keys, bearer tokens, or uploaded user media.
- Keep JARVIS women-only in prompts and user-facing behavior.
- Inspiration sources must remain Pinterest-only.
- Preserve the existing SQLite user records and bearer session format.
- Add or update focused pytest coverage for backend behavior.
- Run the relevant frontend build after React or CSS changes.

## Validation

```powershell
python -m pytest tests/test_server.py -q
python -m compileall -q server.py
cd frontend
npm run build
```

## Pull requests

1. Create a feature branch from `main`.
2. Keep commits focused and describe the behavior changed.
3. Include test/build verification in the PR description.
4. Do not include credentials or production environment values.
5. Open a PR against `farahfalakm/jarvis:main`.
