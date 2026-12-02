# FocusMind

**Project:** AI-Based Student Focus Monitoring, Emotion Analysis and Productivity System.

FocusMind is being restructured from a mental-health chatbot prototype into a browser-based study productivity and well-being application. The planned platform will use optional, browser-side face-api.js processing and study-session data. **The application does not use Generative AI, LLM APIs, RAG, or multi-agent systems.**

Phase 3 adds an in-memory focus-session lifecycle and optional local face monitoring. Timers, task planning, drowsiness detection, persistent analytics, and database-backed session history remain future work.

## Current implementation

- React + Vite application with protected routes for Dashboard, Focus Workspace, Task Manager, Study Planner, Study Analytics, Session History, Well-being Center, and Settings.
- Existing registration, login, JWT protection, FastAPI configuration, MongoDB lifecycle, and health endpoint are retained.
- The Well-being Center displays local predefined support reminders by category.
- face-api.js 0.22.2, TinyFaceDetector weights, and face-expression weights are used locally in the browser. Camera access requires an active temporary session and separate consent. Images, video, landmarks, and expression observations are not sent to the backend or persisted.
- The Focus Workspace supports session start, pause, resume, completion, cancellation, optional camera monitoring, face/no-face/multiple-face status, filtered expression estimates, temporary summary statistics, and camera-free sessions.
- 68-point landmark weights are missing from the supplied repository. The detection service can return grouped landmark points when the model is available, but the UI reports landmark support as unavailable until the official weights can be supplied and verified.
- Live MongoDB connectivity, backend startup with local settings, and database-backed authentication remain unverified and deferred. The local JWT secret needs replacement, and the correct existing database name must be confirmed before connecting.

This is a study productivity tool, not a mental health treatment service. Facial expressions must not be treated as confirmed emotional states or diagnoses.

## Architecture

- Frontend: React, Vite, React Router, Axios, face-api.js.
- Backend: FastAPI, Pydantic, PyMongo, JWT, bcrypt.
- Database: MongoDB, preserving existing collections and historical data without migrations.
- Face processing: `frontend/src/services/faceModelService.js` shares model loads and supports controlled retry. `faceDetectionService.js` performs multi-face detection and confidence/quality checks. `useCamera`, `useFaceMonitoring`, and `useMonitoringSession` separate camera, inference, and session lifecycle. Inference uses a non-overlapping timeout loop targeted around 1 Hz and throttled to at most 2 Hz. A confidence-weighted rolling 5-second window requires three valid observations before confirming an expression. Thresholds are 0.60 face confidence and 0.65 expression confidence. Facial expression labels are neutral, happy, sad, angry, fearful, disgusted, and surprised; uncertain is an application state.
- Session statistics remain in memory. Monitoring duration excludes long inference gaps; expression distributions are observation-based. Face presence is not a focus score. The backend facial-observation endpoint is not called by the frontend.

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
frontend/src/hooks/            Camera, monitoring, and session lifecycle
frontend/src/services/         Model loading and local face inference
frontend/src/utils/             Expression smoothing and session statistics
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

## Phase 3 camera privacy and limitations

- Start a session explicitly, then separately enable camera monitoring. Pausing/completing/cancelling, logout, leaving Focus Workspace, camera disconnection, and hiding the browser tab stop camera tracks. Hidden-tab monitoring requires a fresh consent action to resume.
- Camera requests video only at preferred 640x480 and up to 30 FPS. Browser device support and negotiated resolution vary. Camera monitoring requires HTTPS or localhost and `getUserMedia` support.
- Face-api.js upstream code is MIT licensed. The existing face-api.js 0.22.2 model assets are local repository files. The upstream model files are published in the [official face-api.js model repository](https://github.com/justadudewhohacks/face-api.js-models); the repository does not state a separate model-weight license. The 68-point model manifest and shard are currently missing locally, and an upstream retrieval attempt was blocked by the environment network. Do not claim landmark detection is active until these assets are reviewed and installed.
- Expression outputs are predictions, not measured real-world accuracy or definitive internal emotion. They must not be used to infer concentration, distraction, diagnosis, or mental health. No face embeddings or person identities are created. No raw image, video, landmark, or observation data is stored or transmitted.
- Lighting and blur are not classified. Face box size and frame bounds provide only basic quality checks. Multiple detected faces suspend expression reporting.
- Temporary session data exists only in application memory and disappears when the page closes. There is no persistent session history or MongoDB integration.

## Deferred work and existing blockers

- Live MongoDB connectivity, backend startup with local settings, and database-backed authentication remain deferred. The local JWT secret needs replacement, and the correct existing database name must be confirmed before connecting.
- The old `chat_history` collection and existing records are left untouched, but the chatbot routes and interface are retired.
- The ignored local `.env` may still contain an obsolete Gemini setting. It was not overwritten. Previously exposed credentials should be rotated; removing a file from Git tracking does not erase earlier commits.
- The previously prepared normalized-email index script is retained but not run or applied in this phase. Its duplicate preflight and any index migration remain pending until the database is reachable and its name is confirmed.
- The Well-being Center is a static library. It does not infer needs from facial expressions and is not a substitute for professional support.

## Roadmap

1. Project audit and stabilization (implementation and mocked verification complete; live MongoDB checks deferred).
2. Application restructuring and removal of Generative AI (implemented; mocked verification available).
3. Face detection and facial expression monitoring (implemented with landmark weights pending).
4. Drowsiness detection and personal calibration.
5. Smart alerts and rule-based recommendations.
6. Focus session and timer management.
7. Task management and study planning.
8. MongoDB session analytics and reporting.
9. UI/UX redesign and integration.
10. Testing, optimization and deployment.

Phase 4 drowsiness detection, eye calibration, EAR/PERCLOS, and alarms are not implemented. Complete landmark asset review and manual webcam acceptance before treating Phase 3 as fully accepted.
