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
- Storage: MongoDB. The default database remains `mental_health_db` to retain compatibility with existing records.

```text
backend/app/          FastAPI routes, services, settings, and MongoDB lifecycle
backend/tests/        Lightweight API/configuration tests
frontend/src/         React pages, components, API client, and styles
frontend/public/models/ face-api.js model weights served locally
```

## Prerequisites

- Python 3.12 or newer and pip.
- Node.js 20.19+ (or 22.12+) for the current Vite toolchain; npm comes with Node.
- MongoDB reachable from the backend.

## Configuration

Copy `backend/.env.example` to `backend/.env` and set a private random `SECRET_KEY` of at least 32 characters. Keep `.env` out of version control. `MONGODB_URL` must point to the existing MongoDB server. `DATABASE_NAME` defaults to `mental_health_db`; keep that value if you need current records. `GEMINI_API_KEY` is optional for backend startup, but the existing chatbot uses Gemini when a key is configured. `ALLOWED_ORIGINS` is a comma-separated list of full origins without trailing slashes.

Copy `frontend/.env.example` to `frontend/.env`; set `VITE_API_URL` to the backend origin. Vite variables are public and must never contain secrets.

## Run locally

Backend, from the repository root (PowerShell):

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
# Edit .env with a real secret and the desired MongoDB URL/database.
uvicorn app.main:app --reload
```

Frontend, in a second terminal:

```powershell
cd frontend
npm ci
Copy-Item .env.example .env
npm run dev
```

API docs are at `http://localhost:8000/docs`; readiness is at `http://localhost:8000/api/health`. Registration and protected endpoints require the MongoDB service to be available.

## Tests and checks

```powershell
cd backend
python -m pytest
cd ..\frontend
npm run lint
npm run build
```

Backend tests mock database startup and do not require a running database or paid API. Frontend Vitest/React Testing Library tests are not configured yet.

## Security and privacy notes

- Keep backend `.env` private; rotate any credentials that were ever committed.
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

## Troubleshooting

- **Settings error on startup:** check required values in `backend/.env`, especially MongoDB URL and a 32-character secret.
- **Database unavailable:** verify MongoDB is running/reachable and the URL is correct; `/api/health` returns 503 until a ping succeeds.
- **Browser CORS error:** add the exact frontend origin to `ALLOWED_ORIGINS` and restart the backend.
- **Frontend cannot connect:** verify `VITE_API_URL` and restart Vite after changing `.env`.
- **Camera/model issue:** allow browser camera access and ensure the model files are served from `frontend/public/models`.
