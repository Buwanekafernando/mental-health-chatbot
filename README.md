# FocusMind

**Project:** AI-Based Student Focus Monitoring, Emotion Analysis and Productivity System.

FocusMind is being restructured from a mental-health chatbot prototype into a browser-based study productivity and well-being application. The planned platform will use optional, browser-side face-api.js processing and study-session data. **The application does not use Generative AI, LLM APIs, RAG, or multi-agent systems.**

Phase 3.1 integrates the upstream 68-point facial landmark model and optional local overlay. The project now has browser-side face, landmark, and expression monitoring foundations. Drowsiness detection, personal calibration, task planning, persistent analytics, and database-backed session history remain future work.

## Current implementation

- React + Vite application with protected routes for Dashboard, Focus Workspace, Task Manager, Study Planner, Study Analytics, Session History, Well-being Center, and Settings.
- Existing registration, login, JWT protection, FastAPI configuration, MongoDB lifecycle, and health endpoint are retained.
- The Well-being Center displays local predefined support reminders by category.
- face-api.js 0.22.2, TinyFaceDetector, 68-point landmark, and face-expression weights are loaded locally in the browser. Camera access requires an active temporary session and separate consent. Images, video, landmarks, and expression observations are not sent to the backend or persisted.
- The Focus Workspace supports session start, pause, resume, completion, cancellation, optional camera monitoring, face/no-face/multiple-face status, filtered expression estimates, temporary summary statistics, and camera-free sessions.
- Landmark readiness is reported separately from face-detector and expression-model readiness. If landmark loading fails, face and expression monitoring can continue. The optional mirrored landmark overlay is shown only for a valid one-face landmark result.
- Live MongoDB connectivity, backend startup with local settings, and database-backed authentication remain unverified and deferred. The local JWT secret needs replacement, and the correct existing database name must be confirmed before connecting.

This is a study productivity tool, not a mental health treatment service. Facial expressions must not be treated as confirmed emotional states or diagnoses.

## Architecture

- Frontend: React, Vite, React Router, Axios, face-api.js.
- Backend: FastAPI, Pydantic, PyMongo, JWT, bcrypt.
- Database: MongoDB, preserving existing collections and historical data without migrations.
- Face processing: `frontend/src/services/faceModelService.js` shares independent model loads and supports controlled retry. `faceDetectionService.js` chains multi-face detection, 68-point landmarks, and expression inference without duplicating face detection. The extraction utility validates all 68 positions and expected group sizes (17 jaw, 5 each brow, 6 each eye, 9 nose, 20 mouth). The camera preview's optional SVG overlay mirrors and scales points with the video. `useCamera`, `useFaceMonitoring`, and `useMonitoringSession` separate camera, inference, and session lifecycle. The combined inference loop remains non-overlapping at approximately 1 Hz (0.5–2 second scheduling interval); this is not sufficient for blink-duration measurements. Phase 4 must evaluate a faster, measured landmark schedule while keeping expression inference less frequent. A confidence-weighted rolling 5-second window requires three valid observations before confirming an expression. Thresholds are 0.60 face confidence and 0.65 expression confidence.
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

The landmark assets are `face_landmark_68_model-weights_manifest.json` and `face_landmark_68_model-shard1`, under `frontend/public/models/`. They were retrieved from the [official face-api.js model repository](https://github.com/justadudewhohacks/face-api.js-models/tree/master/face_landmark_68). The upstream repository does not identify a separate license for the weight files; confirm redistribution terms before distributing this application. The face-api.js library code is MIT licensed.

### Local face and performance diagnostics

From `frontend`, run `npm run dev` and open `http://localhost:5173/devtools/landmark-model-check.html`. This Vite development-only page loads the same local model service, detection service, landmark groups and camera hook as FocusMind. It is not a production route, is outside `public/`, and is excluded from `dist/`.

For positive inference, select a consented or otherwise authorized local image and choose **Analyze selected image**. The browser keeps the file in memory; clearing the image or leaving the page releases its temporary object URL. The result reports face count, detection confidence, box, expression probabilities, timestamp, and validated 68-point group counts. The page does not bundle a person's photo.

For webcam checks, first check the explicit local-processing consent box and then press **Start Camera Test**. Video only is requested. Press **Stop Camera Test**, or hide/close the page, to stop all tracks. Returning to a hidden tab does not restart monitoring. The all-landmarks, eyes-only, mouth-only, face-box-only and off overlays use the source frame coordinates and mirror the webcam preview.

The benchmark runs detector-only, detector plus 68-point landmarks, and detector plus landmarks and expressions in sequence, with two warm-up calls per pipeline and a selectable 10, 15 or 20 second measurement. It reports actual completed calls, failures, average/median/p95/maximum latency, achieved observations per second, input dimensions, browser and TensorFlow.js backend when exposed. Benchmark either a selected local image or a webcam that you have explicitly started. Results are specific to that source, browser, hardware, lighting and model input; a static-image result is not a webcam result, and one test does not establish general model accuracy. Phase 3.2's actual positive-face and device performance values require the developer to supply an authorized image or start a consenting webcam session in their browser.

Manual diagnostic checklist: confirm the camera is off on page open; select an authorized image and verify one face, finite 68 points, 6 points per eye and 20 mouth points; inspect all/eyes/mouth/box overlays; with explicit consent start the camera and check blinking, brief voluntary eye closure, mouth movement, face absence, multiple faces and poor lighting; stop the test and hide the tab to confirm tracks stop and do not restart; inspect DevTools Network to confirm there are no image, video or landmark submissions; run each benchmark without changing its input during measurement. Do not deliberately deprive yourself of sleep. Real webcam acceptance is pending until these steps are performed on an authorized device.

Scheduling recommendation for Phase 4: keep one sequential face/landmark inference loop, use the benchmark on the target device before setting a cadence, and adapt the next delay from measured inference duration while preventing overlap. Start evaluation around 5 observations/second and increase toward 10 only if p95 latency, missed frames and sustained browser responsiveness support it; 10-15 Hz is a provisional target, not an achieved result. Run expression classification less often (initially around 1 Hz), reuse a compatible face detection result only if the installed API supports it without repeating detector work, and update UI at 1-2 Hz. Do not use the current approximately 1 Hz production loop for blink timing. Benchmark results and live webcam tests are still required before choosing a final schedule. MongoDB/JWT/live backend verification remains deferred.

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
- Face-api.js upstream code is MIT licensed. Landmark model files come from the official model repository. The upstream model repository does not state a separate model-weight license; confirm redistribution terms before distributing the application.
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
3. Face detection and facial expression monitoring (landmark integration implemented; manual browser acceptance pending).
4. Drowsiness detection and personal calibration.
5. Smart alerts and rule-based recommendations.
6. Focus session and timer management.
7. Task management and study planning.
8. MongoDB session analytics and reporting.
9. UI/UX redesign and integration.
10. Testing, optimization and deployment.

Phase 4 drowsiness detection, eye calibration, EAR/PERCLOS, and alarms are not implemented. The current combined inference cadence is not a validated blink-monitoring cadence; Phase 4 must measure and tune a higher-frequency landmark loop. Manual webcam acceptance remains pending.
