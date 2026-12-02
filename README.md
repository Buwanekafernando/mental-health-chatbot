# Mental Health Chatbot

## Overview

This repository contains an existing non-clinical emotional support prototype. The long-term objective is an **AI-Based Student Focus Monitoring, Emotion Analysis and Productivity System**. This Phase 1 update stabilizes the current application; planned capabilities below are not implemented yet.

## Current features

- React and Vite dashboard with JWT login and registration.
- FastAPI API backed by MongoDB collections `users`, `chat_history`, and `face_emotions`.
- Text emotion classification, optional Gemini supportive replies, and keyword crisis response.
- Browser-side `face-api.js` facial expression analysis. The current client sends emotion labels to the API; facial images/video are not uploaded by this code.
- Weekly and multimodal emotion analytics.

This is a prototype, not a clinical service. Emotion inference and crisis detection are limited and should not be relied on for diagnosis or emergency response.

## Technology and layout

- Frontend: React 19, Vite, Axios, Chart.js, face-api.js.
- Backend: Python 3.12+, FastAPI, Pydantic, PyMongo, JWT, bcrypt.
- Storage: MongoDB. The configured default is `mental_health_db`; confirm the existing data location before first use.

```text
backend/app/          FastAPI routes, services, settings, and MongoDB lifecycle
backend/tests/        Lightweight API/configuration tests
frontend/src/         React pages, components, API client, and styles
frontend/public/models/ face-api.js model weights served locally
```

## Prerequisites

- Python 3.12.x and pip (the pinned PyTorch wheel is for CPython 3.12 on Windows).
- Node.js 20.19+ (or 22.12+) for the current Vite toolchain; npm comes with Node.
- MongoDB reachable from the backend.

## Configuration

Copy `backend/.env.example` to `backend/.env` and set a private random `SECRET_KEY` of at least 32 characters. Keep `.env` out of version control. `MONGODB_URL` must point to the existing MongoDB server. `DATABASE_NAME` defaults to `mental_health_db`; keep that value if you need current records. `GEMINI_API_KEY` is optional for backend startup, but the existing chatbot uses Gemini when a key is configured. `ALLOWED_ORIGINS` is a comma-separated list of full origins without trailing slashes.

If you already have a populated `.env`, do not copy over it. The current application reads `DATABASE_NAME`; the legacy variable `DB_NAME` is not used. Confirm the configured MongoDB database name against the database containing your existing records before starting the app. The local environment file found during Phase 1.1 uses the legacy name, so verify it manually before relying on historical records.

Copy `frontend/.env.example` to `frontend/.env`; set `VITE_API_URL` to the backend origin. Vite variables are public and must never contain secrets.

## Run locally

Backend, from the repository root (PowerShell):

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
# Edit .env with a real secret and the desired MongoDB URL/database.
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

Frontend, in a second terminal:

```powershell
cd frontend
npm ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm run dev
```

API docs are at `http://localhost:8000/docs`; readiness is at `http://localhost:8000/api/health`. Registration and protected endpoints require the MongoDB service to be available.

## Tests and checks

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
cd ..\frontend
npm test
npm run lint
npm run build
npm audit
```

Backend tests mock database operations and do not require a running database or paid API. Frontend Vitest/React Testing Library tests cover the API client and authentication routing. Use `npm run test:watch` for interactive frontend testing.

The production dependencies inherit version ranges from the existing manifest, with committed lockfile resolution used by `npm ci`. Run `npm audit` to review npm advisories before deployment; do not apply force upgrades without reviewing compatibility.

## Security and privacy notes

- Keep backend `.env` private; rotate any credentials that were ever committed.
- If `backend/.env` is present locally, the application loads it, but its variable names and values must satisfy `backend/.env.example`. Never replace a populated `.env` with the example file.
- A read-only normalized-email preflight is available with `cd backend; .\.venv\Scripts\python.exe -m scripts.email_index`. It does not modify account documents. Only use `--apply` after reviewing a clean result and scheduling a brief registration write freeze; index creation affects the existing database and must be separately approved.
- The repository previously tracked `backend/.env`; it is staged to be removed from the next commit while the local file is preserved. Removal does not erase earlier commits. Rotate any real credentials that file contained.
- JWTs are currently stored in browser localStorage. XSS can expose localStorage tokens; consider an HttpOnly cookie design in a later security review.
- The current camera component requests camera access when mounted, rather than only during a focus session. It posts facial emotion labels to MongoDB. Later phases should restrict camera activity to active focus sessions and retain processing in-browser according to the planned privacy model.
- Existing chat and emotion records have no retention policy in this prototype.
- Crisis keyword matching is not a substitute for emergency support.

## Roadmap

1. Project audit and stabilization.
2. Application restructuring and removal of Generative AI.
3. Face detection and facial expression monitoring.
4. Drowsiness detection and personal calibration.
5. Smart alerts and rule-based recommendations.
6. Focus session and timer management.
7. Task management and study planning.
8. MongoDB, analytics and reporting.
9. UI/UX redesign and integration.
10. Testing, optimization and deployment.

Phases 2–10 are planned only; this change does not implement them.

## Phase 1.1 verification record

Verified in this Windows development environment with Python 3.12.7, Node 24.21.0, and npm 11.19.0:

- Backend: 24 mocked tests pass; `pip check` reports no broken requirements.
- Frontend: 8 tests pass; ESLint passes; production build succeeds; `npm audit` reports zero vulnerabilities after compatible lockfile updates.
- Frontend dev server starts and responds successfully on the configured local origin.
- MongoDB was unavailable at the configured local endpoint, so live database startup, live health, and database-backed registration/login were not verified. No live account data was changed. The email-index migration remains unapplied pending a duplicate-data preflight and separate approval.
- Backend startup currently requires updating the local `SECRET_KEY` to a random value at least 32 characters long. After using a temporary valid test secret, startup reached MongoDB connectivity and stopped because MongoDB was unavailable.
- The Vite production build reports a large JavaScript chunk warning; it does not prevent the build from succeeding.

## Troubleshooting

- **Settings error on startup:** check required values in `backend/.env`, especially MongoDB URL and a 32-character secret.
- **Database unavailable:** verify MongoDB is running/reachable and the URL is correct; `/api/health` returns 503 until a ping succeeds.
- **Browser CORS error:** add the exact frontend origin to `ALLOWED_ORIGINS` and restart the backend.
- **Frontend cannot connect:** verify `VITE_API_URL` and restart Vite after changing `.env`.
- **Camera/model issue:** allow browser camera access and ensure the model files are served from `frontend/public/models`.
