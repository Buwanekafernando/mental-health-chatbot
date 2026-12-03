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
- A confidence-weighted rolling window spans five seconds and requires three valid timestamped observations. The inference loop is non-overlapping and targets about 1 Hz, with a 0.5–2 second scheduling interval based on measured inference time.
- Session statistics and summaries stay in memory and are not sent to MongoDB. They use elapsed timestamps and exclude long monitoring gaps. Expression distribution is observation-based; face presence is not a focus score.
- Camera tracks stop on pause, session end/cancel, logout, component unmount, disconnection, or hidden tab. After tab visibility resumes, camera consent must be enabled again.
- No raw video, images, facial landmarks, embeddings, or observations are uploaded or stored. No microphone or third-party facial API is used.

### Landmark model asset blocker

The current combined inference loop targets about 1 Hz, with a 0.5–2 second delay based on measured inference duration. This schedule supports coarse expression updates, not blink-duration or eye-closure analysis. Phase 4 must measure a separate higher-frequency landmark schedule and keep expression classification less frequent; do not treat a future 10–15 Hz target as achieved performance.

Expressions are model estimates. They are not proof of internal emotional state, concentration, distraction, or mental health. No real-world accuracy claim has been made. The app currently checks face size and frame bounds only; it does not classify lighting, blur, or occlusion.

## Checks

Run frontend tests and checks:

```powershell
npm test -- --reporter=dot
npm run lint
npm run build
npm audit --audit-level=low
```

Tests use mocked streams and inference. A manifest/shard integrity test validates local model assets, but it does not load the model in a real browser or prove landmark accuracy. No browser or authorized webcam was available for manual acceptance. Use HTTPS or localhost and a browser that supports `navigator.mediaDevices.getUserMedia`.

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

Phase 4 should use a single sequential landmark loop, adapt its interval using measured latency, and avoid overlapping calls. Evaluate roughly 5 observations/second first, then approach 10 only if p95 latency and sustained responsiveness allow; treat 10-15 Hz as a provisional target. Keep expression classification near 1 Hz and UI updates near 1-2 Hz initially. Actual device benchmarks and webcam acceptance are pending and must guide the final settings. MongoDB connectivity, JWT configuration and live backend verification remain deferred.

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
