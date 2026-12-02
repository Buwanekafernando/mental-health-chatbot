# FocusMind

**Project:** AI-Based Student Focus Monitoring, Emotion Analysis and Productivity System.

FocusMind is being restructured from a mental-health chatbot prototype into a browser-based study productivity and well-being application. The planned platform will use optional, browser-side face-api.js processing and study-session data. **The application does not use Generative AI, LLM APIs, RAG, or multi-agent systems.**

Phase 2 establishes the application structure and static Well-being Center. Focus sessions, timers, tasks, planning, drowsiness detection, and session analytics are placeholders for later phases; they are not yet functional.

## Current implementation

- React + Vite application with protected routes for Dashboard, Focus Workspace, Task Manager, Study Planner, Study Analytics, Session History, Well-being Center, and Settings.
- Existing registration, login, JWT protection, FastAPI configuration, MongoDB lifecycle, and health endpoint are retained.
- The Well-being Center displays local predefined support reminders by category.
- face-api.js and the local tiny-face-detector and face-expression model assets are retained. Camera access is gated by both an active-session flag and consent. No current page enables those flags, and facial expressions are not automatically sent to the backend.
- Live MongoDB connectivity, backend startup with local settings, and database-backed authentication remain unverified and deferred. The local JWT secret needs replacement, and the correct existing database name must be confirmed before connecting.

This is a study productivity tool, not a mental health treatment service. Facial expressions must not be treated as confirmed emotional states or diagnoses.

## Architecture

- Frontend: React, Vite, React Router, Axios, face-api.js.
- Backend: FastAPI, Pydantic, PyMongo, JWT, bcrypt.
- Database: MongoDB, preserving existing collections and historical data without migrations.
- Face processing: local browser model assets in `frontend/public/models`. The current component loads `tinyFaceDetector` and `faceExpressionNet`; face-api.js can report neutral, happy, sad, angry, fearful, disgusted, and surprised expressions. Its current reusable detection interval is three seconds. The backend retains a protected facial-observation endpoint for later integration; the current frontend does not call it.

Proposed future entities and relationships: a user owns settings, subjects, tasks, study goals, calibration profiles, and study sessions. A session can have facial-expression observations, drowsiness events, break sessions, well-being check-ins, notifications, and task progress. These are architecture notes only; Phase 2 creates no collections or migrations.

```text
backend/app/config.py          Validated environment settings
backend/app/database.py        MongoDB client lifecycle and shared collections
backend/app/routers/auth.py    Registration and login
backend/app/routers/face_emotion.py  Protected facial observation endpoint
frontend/src/config/           Central product identity and route labels
frontend/src/data/             Local predefined support content
frontend/src/pages/            Application page foundations
frontend/public/models/        Retained face-api.js model assets
```

## Local setup

Prerequisites: Python 3.12.x, Node.js 20.19+ (or 22.12+), npm, and a reachable MongoDB server.

Do not overwrite a populated `.env`. Edit `backend/.env` locally to provide a fresh `SECRET_KEY` of at least 32 characters, a valid `MONGODB_URL`, and `DATABASE_NAME` matching the database that holds existing records. Legacy `DB_NAME` is not read by the application. MongoDB runtime validation is deferred; do not assume the default database is the correct one. No Gemini key is needed by the application. Remove any obsolete Gemini setting from the ignored local `.env` manually, and rotate any previously exposed credential that was real.

Copy `frontend/.env.example` to `frontend/.env` if you need a non-default API address. Vite variables are public and must not contain secrets.

Backend, from the repository root in PowerShell:

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
# Edit .env locally before starting.
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

Frontend, in another terminal:

```powershell
cd frontend
npm ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm run dev
```

The frontend defaults to `http://localhost:8000`. API documentation is at `/docs` and readiness is at `/api/health` when the configured backend and MongoDB are available.

## Checks

```powershell
cd backend
.\.venv\Scripts\python.exe -m pip check
.\.venv\Scripts\python.exe -m pytest -v
cd ..\frontend
npm test -- --reporter=dot
npm run lint
npm run build
npm audit --audit-level=low
```

Tests use mocked database dependencies; they do not verify live MongoDB or database-backed login. No paid API calls are used.

## Privacy and deferred work

- Camera access requires an active-session flag and consent. Both are disabled in the current pages. When used, video processing stays in-browser, camera tracks stop on unmount, and expression results are not automatically posted.
- Use the camera only in a secure browser context (HTTPS or localhost) with browser support for `getUserMedia`.
- The old `chat_history` collection and existing records are left untouched, but the chatbot routes and interface are retired.
- The ignored local `.env` may still contain an obsolete Gemini setting. It was not overwritten. Previously exposed credentials should be rotated; removing a file from Git tracking does not erase earlier commits.
- The previously prepared normalized-email index script is retained but not run or applied in this phase. Its duplicate preflight and any index migration remain pending until the database is reachable and its name is confirmed.
- The Well-being Center is a static library. It does not infer needs from facial expressions and is not a substitute for professional support.

## Roadmap

1. Project audit and stabilization (implementation and mocked verification complete; live MongoDB checks deferred).
2. Application restructuring and removal of Generative AI (implemented; mocked verification available).
3. Face detection and facial expression monitoring.
4. Drowsiness detection and personal calibration.
5. Smart alerts and rule-based recommendations.
6. Focus session and timer management.
7. Task management and study planning.
8. MongoDB session analytics and reporting.
9. UI/UX redesign and integration.
10. Testing, optimization and deployment.

Later phases are planned only and are not implemented here.
