# FocusMind Frontend

React + Vite frontend for the FocusMind student productivity and well-being application.

Run from this directory:

```powershell
npm ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm run dev
```

`VITE_API_URL` configures the FastAPI base URL and defaults to `http://localhost:8000`. It must not contain secrets.

## Focus Workspace monitoring

- A temporary session begins only when the user selects **Start Session**. Camera monitoring remains off until the user separately checks the consent option.
- The camera requests video only with preferred 640x480 resolution and a maximum preferred 30 FPS. The browser may negotiate different settings.
- Face-api.js 0.22.2 uses the repository's TinyFaceDetector and expression model assets in `public/models`. Model loading is shared, on demand, and retryable after errors.
- Face detection checks all faces, detection confidence, frame bounds, and face size. Multiple faces pause individual expression reporting.
- Supported output labels are `happy`, `neutral`, `sad`, `angry`, `fearful`, `surprised`, and `disgusted`. Low-confidence results are presented as uncertain. Face confidence threshold: 0.60. Expression threshold: 0.65.
- A confidence-weighted rolling window spans five seconds and requires three valid timestamped observations. The inference loop is non-overlapping and targets about 1 Hz, with a 0.5–2 second scheduling interval based on measured inference time.
- Session statistics and summaries stay in memory and are not sent to MongoDB. They use elapsed timestamps and exclude long monitoring gaps. Expression distribution is observation-based; face presence is not a focus score.
- Camera tracks stop on pause, session end/cancel, logout, component unmount, disconnection, or hidden tab. After tab visibility resumes, camera consent must be enabled again.
- No raw video, images, facial landmarks, embeddings, or observations are uploaded or stored. No microphone or third-party facial API is used.

### Landmark model asset blocker

The project currently has no 68-point facial landmark model manifest or shard. The existing local assets contain only the tiny detector and expression model. Landmark grouping support is present in the service, but the landmark model is not available to load or run. The official upstream model source is [`justadudewhohacks/face-api.js-models`](https://github.com/justadudewhohacks/face-api.js-models/tree/master/face_landmark_68). A retrieval attempt was blocked by the local network. The upstream model repository does not identify a separate model-weight license; review that before redistributing the files.

Expressions are model estimates. They are not proof of internal emotional state, concentration, distraction, or mental health. No real-world accuracy claim has been made. The app currently checks face size and frame bounds only; it does not classify lighting, blur, or occlusion.

## Checks

Run frontend tests and checks:

```powershell
npm test -- --reporter=dot
npm run lint
npm run build
npm audit --audit-level=low
```

Tests use mocked streams and inference. They do not prove model accuracy or substitute for browser/camera manual acceptance. Use HTTPS or localhost and a browser that supports `navigator.mediaDevices.getUserMedia`. Do not activate a real webcam without the user's explicit browser consent.

MongoDB and database-backed backend verification remain deferred; see the repository root README.
