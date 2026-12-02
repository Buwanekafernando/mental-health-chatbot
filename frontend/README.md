# FocusMind Frontend

React + Vite frontend for the FocusMind student productivity and well-being application.

Run from this directory:

```powershell
npm ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm run dev
```

`VITE_API_URL` configures the FastAPI base URL and defaults to `http://localhost:8000`. It must not contain secrets.

The protected application routes are Dashboard, Focus Workspace, Task Manager, Study Planner, Study Analytics, Session History, Well-being Center, and Settings. Most pages are honest empty-state foundations; only the static, category-filtered Well-being Center is functional beyond authentication/navigation.

Camera monitoring is not enabled by any current page. The reusable face-api.js component requires active-session and consent props and processes video locally. It does not submit facial expression observations to the backend.

Run frontend tests and checks:

```powershell
npm test -- --reporter=dot
npm run lint
npm run build
npm audit --audit-level=low
```

The backend and MongoDB live connection remain deferred; see the repository root README.
