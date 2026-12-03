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
- The 68-point model uses `face_landmark_68_model-weights_manifest.json` and `face_landmark_68_model-shard1` in `public/models`. The manifest points to that non-empty shard and yields 68 (x,y) positions. These files were retrieved from the [official upstream model repository](https://github.com/justadudewhohacks/face-api.js-models/tree/master/face_landmark_68). The model repository does not state a separate license for model weights; review redistribution terms before shipping. The face-api.js code license is MIT.
- Detector, expression, and landmark readiness are reported separately. Landmark loading is optional to expression monitoring and has its own retry path.
- Face detection checks all faces, detection confidence, frame bounds, and face size. Multiple faces pause individual expression reporting.
- The detection pipeline uses one face-api task chain for face detection, optional 68-point landmarks, and expression results. Landmark outputs are validated as finite points in expected groups: jaw 17, brows 5 each, eyes 6 each, nose 9, and mouth 20.
- The optional landmark overlay is SVG, mirrors the point coordinates to match the mirrored preview, and uses the video's source dimensions so it scales with the responsive preview. It clears when monitoring has no valid one-face landmark result.
- Supported output labels are `happy`, `neutral`, `sad`, `angry`, `fearful`, `surprised`, and `disgusted`. Low-confidence results are presented as uncertain. Face confidence threshold: 0.60. Expression threshold: 0.65.
- A confidence-weighted expression window spans five seconds and requires three valid timestamped observations. The coordinated inference loop observes face/landmarks with a provisional 200 ms target interval and runs expression classification about once per second. It adapts delay to measured inference duration and prevents overlapping calls. React updates are throttled to about twice per second. These are configured targets, not benchmark results.
- Session statistics and summaries stay in memory and are not sent to MongoDB. They use elapsed timestamps and exclude long monitoring gaps. Expression distribution is observation-based; face presence is not a focus score.
- Camera tracks stop on pause, session end/cancel, logout, component unmount, disconnection, or hidden tab. After tab visibility resumes, camera consent must be enabled again.
- No raw video, images, facial landmarks, embeddings, or observations are uploaded or stored. No microphone or third-party facial API is used.

### Experimental drowsiness and personal calibration

The Focus Workspace calculates left/right six-point EAR using `(d(P2,P6) + d(P3,P5)) / (2 * d(P1,P4))`. It rejects malformed, non-finite, degenerate, or substantially asymmetric measurements; a one-eye wink is uncertain, not bilateral closure. The experimental fallback threshold is 0.20 with 0.035 hysteresis. Optional calibration collects about five seconds of open-eye observations and two seconds of naturally blinking observations, with a safe brief closed-eye sample available as an optional step. Median and median absolute deviation are used; open-only calibration uses 72% of the open-eye median. Calibration remains in memory.

Eye monitoring requires five valid observations averaging at least 2 Hz, with no supported observation gap above 750 ms. Unsupported gaps reset closure continuity and suspend alerts. Brief closures below 0.5 seconds do not alert; a continuously supported bilateral closure must reach 2 seconds for one potential-drowsiness event. Reopening starts recovery. Three validated events within five minutes are marked repeated. These deterministic experimental rules do not prove sleep or a medical condition.

The 60-second eye-closure measure is labeled an EAR-based proxy, not clinically validated PERCLOS. It divides valid closed-eye interval duration by valid eye-observation interval duration and remains unavailable until coverage reaches 30%. Missing/multiple faces, invalid landmarks, paused or hidden-tab time, and unsupported gaps are excluded. MAR uses inner-mouth points relative to mouth width; prolonged mouth opening is supplementary only and never triggers an alarm. Head orientation is not implemented.

The optional local Web Audio alert is a short moderate beep, requires explicit user interaction to enable, has test/volume/mute controls, uses a 30-second cooldown, prevents overlapping tones, and stops when monitoring becomes inactive. Visual prompts remain available when muted. Events and incorrect-alert feedback remain in memory. This is experimental, not a medical or safety-critical monitor.

The scheduler targets a 200 ms face/landmark interval, lengthened based on measured inference duration. This does not establish that 5 Hz is achieved. No authorized positive-face or webcam performance benchmark has been run on target hardware. The provisional minimum is 2 valid observations/second with gaps no longer than 750 ms; otherwise drowsiness classification reports limited/unavailable. Measure p95 latency and sustained browser responsiveness on the target device before tuning. Expressions run near 1 Hz and the UI refreshes near 2 Hz initially.

Expressions are model estimates. They are not proof of internal emotional state, concentration, distraction, or mental health. No real-world accuracy claim has been made. Face quality checks confidence, face size, frame bounds, and eye-group geometry; lighting, blur, glasses, and occlusion are not independently classified.

## Checks

Run frontend tests and checks:

```powershell
npm test -- --reporter=dot
npm run lint
npm run build
npm audit --audit-level=low
```

Tests use mocked streams and inference plus synthetic landmark fixtures for deterministic EAR, calibration, and state-machine scenarios. They do not establish real-world accuracy or replace camera acceptance. Use HTTPS or localhost and a browser that supports `navigator.mediaDevices.getUserMedia`.

To load and diagnose the actual local weights without MongoDB or authentication, start Vite and open `http://localhost:5173/devtools/landmark-model-check.html` (or the equivalent host/port printed by Vite). This development-only harness reuses the model loader, face detection service, landmark groups and `useCamera` hook. It is outside `public/` and absent from production builds.

For positive inference, select an authorized local image, then choose **Analyze selected image**. The image remains in browser memory and is not uploaded, persisted, or included in Git. Review face count/score/box, expression probabilities, timestamp, 68 total points, 6 points per eye, and 20 mouth points. Use the overlay selector for all landmarks, eyes, mouth, bounding box, or off. No person image is bundled.

For webcam diagnostics, check the explicit local-processing consent box, then press **Start Camera Test**. The harness requests video only and does not request a microphone. Press **Stop Camera Test** to end; hiding or closing the tab also stops tracks, and the camera is not automatically restarted. Webcam preview and facial data stay local. No facial-data API is imported or called by the harness.

The benchmark compares detector-only, detector plus landmarks, and detector plus landmarks and expressions. It makes two warm-up calls and then sequentially measures each pipeline for 10, 15, or 20 seconds, reporting completed calls, failed calls, average, median, p95 and maximum latency, actual observations per second, source dimensions, browser and TensorFlow.js backend if exposed. Choose either the selected image or an explicitly started webcam; the report labels which input was used. Results are device/browser/source-specific and do not establish general model accuracy. Benchmark values are not recorded in this repository; run the benchmark on the target device before choosing a production cadence.

### Manual diagnostic acceptance

1. Open the diagnostic URL and confirm the camera status is inactive and no permission prompt appears.
2. Select an authorized, well-lit face image and run analysis. Confirm one face, a finite detection box/score, actual expression probabilities, 68 landmarks, 6 points for each eye, and 20 mouth points.
3. Inspect eye and mouth alignment at responsive sizes. Switch among all, eyes, mouth, face box and off overlays. Clear the image and confirm the observations disappear.
4. Check explicit camera consent, press **Start Camera Test**, and verify preview/inference. Observe natural blinking, brief voluntary eye closure, and mouth movement; do not simulate sleep deprivation.
5. Move out of frame, introduce a second person only with their consent, and try ordinary poor lighting. Verify missing/multiple faces clear individual results and uncertainty is shown where applicable.
6. Run the 10-20 second benchmark separately for each source. Record the reported source, resolution, browser, backend, per-pipeline metrics and failures. Do not change the image during a static run.
7. Press **Stop Camera Test**, hide the tab, and close it. Confirm the camera indicator turns off and does not restart when returning.
8. Inspect browser DevTools Network during both tests and confirm no image, video, or landmark requests are made.

The development-only harness also offers **Run synthetic open and sustained-closure scenario**. It reports synthetic EAR, calibration, sampling frequency, and state-machine event output. Those generated coordinates are mocked and do not verify face-api.js accuracy or real-world performance. MongoDB connectivity, JWT configuration, live backend verification, actual target-device performance, webcam acceptance, and model-weight redistribution licensing remain deferred.

### Focus sessions and timer behavior (Phase 6)

Focus Workspace provides Quick Focus (15 minute focus / 5 minute break), Pomodoro (25/5), Extended Focus (50/10), Deep Study (90/15), a custom countdown, and a stopwatch. Custom countdown limits are 5–120 minutes for focus, 1–30 minutes for short breaks, 5–60 minutes for long breaks, and 1–12 cycles. Session title/subject are optional. Break transitions can be manual; automatic break and next-focus transitions are opt-in.

Session state is managed above route pages. Navigating to another page does not discard the timer, but leaving Focus Workspace stops its camera. Returning requires fresh camera consent. Hiding the browser tab pauses active focus/break timing; use Resume when visible again. A scheduler gap over five seconds also auto-pauses to avoid counting suspended browser time. Timing is derived from monotonic elapsed time. State, history (up to 100 entries), goal preferences, and notification settings are memory-only and clear on reload, logout, or expired authentication.

The Dashboard has optional temporary 30, 60, 120, or 180 minute daily study goals. Session summaries report timer time and aggregate monitoring counts only. They are not focus/learning scores. No facial data is kept in history, browser storage, or the backend. Focus-session reminders use the existing Phase 5 NotificationManager. Completion sounds default off, and require the timer-sound preference plus an explicit **Enable audible alerts** action to unlock browser audio. Task management and database persistence are not part of Phase 6.

For Phase 10 manual browser acceptance, exercise presets/custom bounds and stopwatch; start/pause/resume; take, complete, and skip breaks; finish early and cancel; opt into automatic transitions; navigate away and back; hide and restore the tab; reload/log out to confirm temporary data clears; reach a daily goal once; test sound enabled/disabled; and verify camera tracks stop on pause, break, navigation, hidden tab, and completion while consent never resumes automatically.

The development-only page at `http://localhost:5173/devtools/landmark-model-check.html` includes **Run synthetic focus timer, pause/resume, completion, and cancellation scenarios**. It drives the real controller with fake timestamps and makes no camera, account, backend, or database calls. This page is excluded from production builds.

### Smart notifications and rule-based recommendations (Phase 5)

The authenticated app shell provides one in-memory notification provider, bell/center, unread count, category filter, and non-intrusive toast. The pure `RecommendationEngine` accepts typed application events, strips unapproved metadata, applies deterministic rules and cooldowns, and emits notifications. `NotificationManager` owns session-active time, scheduling, deduplication, priorities, expiry, snoozing, dismissal, feedback, and the 100-item bound. No database, browser storage, paid API, or AI service is used.

Current event contracts include prolonged/repeated eye closure, monitoring unavailable/low-quality/recovered, study-duration reached, session started/paused/resumed/completed/cancelled, and an optional well-being check-in. Future task deadlines/completion, study goals, focus intervals, and break events are reserved contracts only; Phase 5 does not create those features or emit fake task events. Event metadata is allowlisted scalar data (and bounded rule-name strings). Image, video, frame, landmark, embedding, and facial-data fields are not retained. Notifications carry rule/event/session IDs, category, priority, fixed text, created/expiry times, read/dismissed/snooze state, available actions, audio status, and deduplication key.

Default reminders use active session time: short break at 25 minutes, longer break at 50 minutes, eye relaxation at 20 minutes, stretching at 50 minutes, hydration at 60 minutes. Paused and out-of-session time is excluded. Overlapping routine reminders are combined. Study reminders work without camera consent. Monitoring-quality guidance requires a 10-second sustained opted-in interruption and is cleared on recovery. High-priority prolonged-closure notifications reuse the Phase 4 event identity and `AudioAlertService`; Phase 5 never starts its own audio path. Repeated closures show a fixed rest suggestion. The system does not diagnose sleepiness, infer internal emotional states, or encourage study through tiredness.

Notification history is memory-only, capped at 100 items, and expires after 24 hours. Dismissal and read controls are available; routine reminders can be snoozed for 5, 10, or 15 minutes, and are shown again only if the originating session/rules remain active. Snoozes wait through a pause, are released after resume if still relevant, and are cleared on completion/cancellation. Drowsiness notifications offer optional fixed-category incorrect-alert feedback. The notification center supports category filtering, unread count, mark-read/all-read, and clearing history. A higher-priority toast remains in front of lower-priority reminders.

Settings preferences are held in memory and reset on reload/logout. Intervals are constrained: break 5–240 min, hydration 10–240 min, eye relaxation 5–120 min, stretching 10–240 min; volume 0–0.30. Audio still needs the in-session user gesture to unlock Web Audio. Persistent settings/history/feedback are Phase 8 integration work.

Well-being check-in is optional and uses predefined text for self-reported states. The selected value remains only in the mounted UI, does not enter notification/event payloads, and is not sent or persisted. Facial expression estimates never drive well-being recommendations. This is not mental-health care or a diagnostic tool.

Use `cd frontend; npm.cmd run dev` and open `http://localhost:5173/devtools/landmark-model-check.html` (or Vite's printed port) to run **Phase 5 notification scenarios**. These synthetic events cover reminder thresholds, duplicate suppression, snooze, monitoring recovery, drowsiness feedback, and completion; they do not use the camera, account, backend, or database. The harness is not included in production.

For Phase 10 manual acceptance, check camera consent and cleanup, positive face detection/landmark alignment, calibration usability, false alarms, audio cooldown/volume/mute, actual hardware performance, active-time reminders around pause/resume, camera-free reminders, snooze/dismiss/recovery, priority/read/filter usability, and well-being check-in. Inspect Network for absence of facial and self-reported well-being data. Also complete deferred live MongoDB/JWT/credential rotation/backend/model-weight licensing checks. Automated mocked checks do not substitute for these checks.

### Manual browser acceptance

1. Start the frontend and sign into an existing authorized account.
2. Open Focus Workspace and confirm the camera remains off until Start Session and the separate consent checkbox are selected.
3. Confirm detector, expression, landmark, and camera readiness indicators. Confirm the 68-point model reaches Ready.
4. Confirm face detection and expression probabilities update. Enable the landmark overlay and inspect eye (six points each) and mouth (20 points) alignment at different preview sizes.
5. Look away / leave the frame; verify landmarks clear. Test multiple faces; verify individual results and landmarks are suspended.
6. Pause/end the session, navigate away, log out, and hide the tab; verify the camera indicator turns off. Returning from a hidden tab should require fresh consent.
7. Inspect network requests and confirm no images, video, landmarks, or expression observations are sent.
8. Repeat with camera permission denied and in a camera-free session.

MongoDB and database-backed backend verification remain deferred; see the repository root README.
