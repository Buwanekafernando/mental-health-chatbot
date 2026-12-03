import { useCallback, useContext, useEffect, useRef, useState } from "react";
import AuthContext from "../context/AuthContext";
import { EXPRESSION_LABELS, MONITORING_MESSAGES } from "../config/monitoringConfig";
import useMonitoringSession from "../hooks/useMonitoringSession";
import useFaceMonitoring from "../hooks/useFaceMonitoring";
import useDrowsinessMonitoring from "../hooks/useDrowsinessMonitoring";
import useEyeCalibration from "../hooks/useEyeCalibration";
import useAudioAlert from "../hooks/useAudioAlert";
import { DROWSINESS_CONFIG, DROWSINESS_MESSAGES } from "../config/drowsinessConfig";
import { createSessionStatistics, applyStatisticsTick, addExpressionObservation } from "../utils/monitoringStatistics";
import { mirrorFaceBox, mirrorLandmarkPoint } from "../utils/landmarkOverlay";
import useNotifications from "../hooks/useNotifications";

const displayTime = (milliseconds = 0) => {
  const seconds = Math.floor(milliseconds / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
};
const currentTimestamp = () => Date.now();

function SessionSummary({ summary, cameraUsed }) {
  if (!summary) return null;
  return <section className="content-card session-summary" aria-labelledby="session-summary-title">
    <h2 id="session-summary-title">Session summary</h2>
    <dl className="monitoring-stats">
      <div><dt>Session duration</dt><dd>{displayTime(summary.activeMs)}</dd></div>
      <div><dt>Valid monitored time</dt><dd>{displayTime(summary.monitoredMs)}</dd></div>
      <div><dt>Monitoring coverage</dt><dd>{summary.monitoringCoveragePercent.toFixed(1)}%</dd></div>
      <div><dt>Face-present share of monitored time</dt><dd>{summary.monitoredMs ? `${summary.facePresencePercent.toFixed(1)}%` : "Unavailable"}</dd></div>
      <div><dt>Valid expression observations</dt><dd>{summary.validExpressionObservations}</dd></div>
      <div><dt>Unmonitored duration</dt><dd>{displayTime(summary.unmonitoredMs)}</dd></div>
    </dl>
    {summary.drowsiness && <><h3>Eye monitoring summary</h3><dl className="monitoring-stats">
      <div><dt>Valid eye monitoring</dt><dd>{displayTime(summary.drowsiness.validEyeMonitoringDurationMs)}</dd></div>
      <div><dt>Unavailable eye monitoring</dt><dd>{displayTime(summary.drowsiness.unavailableMonitoringDurationMs)}</dd></div>
      <div><dt>Prolonged eye closures</dt><dd>{summary.drowsiness.prolongedClosureEvents}</dd></div>
      <div><dt>Audible alerts</dt><dd>{summary.drowsiness.audibleAlerts}</dd></div>
      <div><dt>Repeated-event count</dt><dd>{summary.drowsiness.repeatedDrowsinessEvents}</dd></div>
      <div><dt>Maximum validated closure</dt><dd>{displayTime(summary.drowsiness.maximumClosureMs)}</dd></div>
      <div><dt>Calibration</dt><dd>{summary.drowsiness.calibrationStatus}</dd></div>
    </dl><p>Eye monitoring limitations: {summary.drowsiness.eyeMonitoringLimitations ?? "No additional limitations recorded."}</p></>}
    {!cameraUsed && <p>Facial expression statistics are unavailable because this was a camera-free session.</p>}
    {cameraUsed && summary.validExpressionObservations > 0 && <ul className="expression-distribution">
      {Object.entries(summary.expressions).map(([label, percent]) => <li key={label}>{label}: {percent.toFixed(1)}%</li>)}
    </ul>}
    {cameraUsed && !summary.validExpressionObservations && <p>No reliable expression observations were recorded.</p>}
    <p>Expressions are model estimates, not definitive emotional or mental health assessments. Face presence is not a focus score.</p>
  </section>;
}

export default function CameraEmotion() {
  const user = useContext(AuthContext)?.user ?? null;
  const recommendations = useNotifications();
  const { ingest: ingestRecommendation, reportAudio: reportRecommendationAudio, updateMonitoring: updateMonitoringRecommendation, finishSession: finishRecommendationSession } = recommendations;
  const notificationsEnabled = recommendations.preferences.enabled && recommendations.preferences.drowsiness;
  const [cameraConsent, setCameraConsent] = useState(false);
  const [stats, setStats] = useState(null);
  const [cameraWasUsed, setCameraWasUsed] = useState(false);
  const [showLandmarkOverlay, setShowLandmarkOverlay] = useState(false);
  const [now, setNow] = useState(0);
  const [currentAlert, setCurrentAlert] = useState(null);
  const stopMonitoringRef = useRef(() => {});
  const stopMonitoring = useCallback(() => stopMonitoringRef.current(), []);
  const requireResume = useCallback(() => { setCameraConsent(false); setShowLandmarkOverlay(false); }, []);
  const { session, start, pause, resume, finish } = useMonitoringSession({ onStopMonitoring: stopMonitoring });
  const active = session.status === "active";
  const audioRef = useRef(null);
  const drowsinessRef = useRef(null);
  const handleDrowsinessAlert = useCallback(async (event) => {
    if (notificationsEnabled) setCurrentAlert(event);
    ingestRecommendation({ id: event.id, type: "PROLONGED_EYE_CLOSURE", source: "drowsiness-monitor", sessionId: event.sessionId, timestamp: event.timestamp, severity: event.repeated ? "high" : "warning", metadata: { repeated: event.repeated === true, closureDurationMs: event.closureDurationMs } });
    const played = await audioRef.current?.play(event.id) ?? false;
    reportRecommendationAudio(event.id, played);
    drowsinessRef.current?.markAlert(event.id, played);
  }, [ingestRecommendation, reportRecommendationAudio, notificationsEnabled]);
  const calibration = useEyeCalibration({ sessionId: session.sessionId, sessionActive: active, cameraEnabled: cameraConsent });
  const drowsiness = useDrowsinessMonitoring({
    sessionId: session.sessionId,
    sessionActive: active,
    cameraEnabled: cameraConsent,
    calibration: calibration.calibration,
    onAlertEvent: handleDrowsinessAlert,
  });
  useEffect(() => { drowsinessRef.current = drowsiness; }, [drowsiness]);
  const observeCalibration = calibration.observe;
  const observeDrowsiness = drowsiness.observe;
  const observeLandmarks = useCallback((result, metadata) => {
    observeCalibration(result, metadata);
    observeDrowsiness(result, metadata);
  }, [observeCalibration, observeDrowsiness]);
  // The always-available lifecycle controller stops camera tracks on finish/logout.
  const cameraHook = useFaceMonitoring({
    sessionId: session.sessionId,
    sessionActive: active,
    cameraConsent,
    onResumeRequired: requireResume,
    onMonitoringState: (status, timestamp) => setStats((current) => current ? applyStatisticsTick(current, { timestamp, sessionActive: active, cameraActive: cameraConsent && active, monitoringStatus: status }) : current),
    onExpressionObservation: (expression) => setStats((current) => current ? addExpressionObservation(current, expression) : current),
    onLandmarkObservation: observeLandmarks,
  });
  const audio = useAudioAlert({ active: active && cameraConsent && cameraHook.cameraStatus === "active", allowed: recommendations.preferences.enabled && recommendations.preferences.drowsiness && recommendations.preferences.drowsinessAudioAllowed, volume: recommendations.preferences.audioVolume });
  useEffect(() => { audioRef.current = audio; }, [audio]);
  useEffect(() => { stopMonitoringRef.current = cameraHook.stop; }, [cameraHook.stop]);
  const { videoRef, ...monitoring } = cameraHook;
  const sessionStats = stats ?? session.stats;
  const summary = session.summary;
  const monitoringActive = active && cameraConsent && monitoring.cameraStatus === "active" && !["paused", "unavailable"].includes(monitoring.monitoringStatus);

  useEffect(() => {
    const qualityStatus = drowsiness.monitoringAvailability === "limited" ? "limited"
      : drowsiness.monitoringAvailability === "unavailable" ? "unavailable" : monitoring.monitoringStatus;
    updateMonitoringRecommendation({ status: qualityStatus, optedIn: cameraConsent, timestamp: Date.now() });
  }, [active, cameraConsent, drowsiness.monitoringAvailability, drowsiness.monitoringQuality, monitoring.monitoringStatus, updateMonitoringRecommendation]);

  useEffect(() => () => finishRecommendationSession("cancelled", Date.now()), [finishRecommendationSession]);

  useEffect(() => {
    if (active) {
      const interval = window.setInterval(() => setNow(Date.now()), 1000);
      return () => window.clearInterval(interval);
    }
    return undefined;
  }, [active]);

  useEffect(() => {
    const logout = () => finish("cancelled");
    window.addEventListener("auth:expired", logout);
    window.addEventListener("auth:logout", logout);
    return () => {
      window.removeEventListener("auth:expired", logout);
      window.removeEventListener("auth:logout", logout);
    };
  }, [finish]);

  const begin = () => { setStats(null); setCurrentAlert(null); calibration.reset(); drowsiness.reset(); setCameraWasUsed(false); setCameraConsent(false); setShowLandmarkOverlay(false); setNow(Date.now()); const started = start(); recommendations.startSession(started.sessionId, started.startedAt); };
  const pauseSession = () => { calibration.cancel("Session paused. Calibration stopped."); drowsiness.pause(); setShowLandmarkOverlay(false); const timestamp = Date.now(); recommendations.pauseSession(timestamp); pause(); };
  const resumeSession = () => { const timestamp = Date.now(); recommendations.resumeSession(timestamp); resume(); };
  const grantCameraConsent = (consented) => {
    if (consented && active && !stats) {
      setStats(createSessionStatistics(session.sessionId, Date.now()));
      setCameraWasUsed(true);
    }
    if (!consented) { calibration.cancel("Camera monitoring stopped. Calibration cancelled."); drowsiness.pause(); setShowLandmarkOverlay(false); }
    setCameraConsent(consented);
  };
  const end = (status = "completed") => {
    calibration.cancel("Session ended. Calibration stopped.");
    const drowsinessSummary = drowsiness.finish({ audibleAlerts: audio.playedCount });
    if (!cameraWasUsed) drowsinessSummary.eyeMonitoringLimitations = "Camera-free session; no eye measurements were collected.";
    else if (drowsinessSummary.validEyeMonitoringDurationMs === 0) drowsinessSummary.eyeMonitoringLimitations = "No valid eye-monitoring interval was available during this session.";
    if (stats) {
      const endedAt = currentTimestamp();
      const finalStats = applyStatisticsTick(stats, { timestamp: endedAt, sessionActive: active, cameraActive: monitoringActive, monitoringStatus: monitoring.monitoringStatus });
      finalStats.activeMs = session.stats?.activeMs ?? Math.max(0, endedAt - session.startedAt);
      finalStats.unmonitoredMs = Math.max(0, finalStats.activeMs - finalStats.monitoredMs - finalStats.uncertainMs);
      finalStats.endedAt = endedAt;
      finalStats.drowsiness = drowsinessSummary;
      setStats(finalStats);
      finish(status, finalStats);
    } else {
      const endedAt = currentTimestamp();
      const baseStats = session.stats ?? createSessionStatistics(session.sessionId, session.startedAt ?? endedAt);
      const finalStats = applyStatisticsTick(baseStats, { timestamp: endedAt, sessionActive: active, cameraActive: false, monitoringStatus: "stopped" });
      finalStats.endedAt = endedAt;
      finalStats.drowsiness = drowsinessSummary;
      finish(status, finalStats);
    }
    recommendations.finishSession(status, Date.now());
    setCameraConsent(false);
    setShowLandmarkOverlay(false);
    setCurrentAlert(null);
  };
  const elapsed = active
    ? (session.stats?.activeMs ?? 0) + Math.max(0, now - (session.stats?.lastTickAt ?? session.startedAt))
    : session.stats?.activeMs ?? sessionStats?.activeMs ?? 0;

  return <div className="page-stack focus-workspace">
    <header className="page-heading"><p className="eyebrow">FOCUSMIND</p><h1>Focus Workspace</h1><p>Start a temporary study session. Camera monitoring is optional and requires separate consent. Processing stays in this browser.</p></header>
    <section className="content-card session-controls" aria-label="Session controls">
      <div><span className={`session-state state-${session.status}`} aria-live="polite">{session.status}</span><p>Session time: <strong>{displayTime(elapsed)}</strong></p></div>
      {session.status === "idle" || ["completed", "cancelled"].includes(session.status)
        ? <button className="primary-link" onClick={begin}>Start Session</button>
        : <div className="control-actions">
          {active && <button className="secondary-button" onClick={pauseSession}>Pause Session</button>}
          {session.status === "paused" && <button className="primary-link" onClick={resumeSession}>Resume Session</button>}
          <button className="secondary-button" onClick={() => end("completed")}>End Session</button>
          <button className="secondary-button" onClick={() => end("cancelled")}>Cancel Session</button>
        </div>}
    </section>
    {active && <section className="content-card camera-consent">
      <h2>Optional camera monitoring</h2>
      <p>Camera frames are processed locally to estimate face presence and facial expression categories. No image, video, identity profile, or facial data is uploaded. This is not an assessment of concentration or mental health.</p>
      <label><input type="checkbox" checked={cameraConsent} onChange={(event) => grantCameraConsent(event.target.checked)} /> I consent to enable camera monitoring for this active session.</label>
      <p>Camera-free session: you can study without enabling this option.</p>
    </section>}
    {active && cameraConsent && <section className="content-card monitoring-panel" aria-label="Live monitoring">
      <div className="monitoring-header"><div><h2>Local camera monitoring</h2><span className={`monitoring-indicator ${monitoringActive ? "active" : "inactive"}`}><span aria-hidden="true">●</span> {monitoringActive ? "Monitoring active" : "Monitoring inactive"}</span></div></div>
      <dl className="monitoring-stats model-readiness" aria-label="Model readiness">
        <div><dt>Face detector</dt><dd>{monitoring.detectorStatus}</dd></div>
        <div><dt>Expression model</dt><dd>{monitoring.expressionModelStatus}</dd></div>
        <div><dt>68-point landmark model</dt><dd>{monitoring.landmarkModelStatus}</dd></div>
        <div><dt>Camera</dt><dd>{monitoring.cameraStatus}</dd></div>
      </dl>
      {monitoring.error && <div className="monitoring-notice" role="status">{monitoring.error}{(monitoring.modelStatus === "failed" || monitoring.landmarkModelStatus === "failed") && <button onClick={monitoring.retry}>Retry model loading</button>}</div>}
      {monitoring.landmarkError && <div className="monitoring-notice" role="status">{monitoring.landmarkError}{monitoring.landmarkModelStatus === "failed" && <button onClick={monitoring.retry}>Retry landmark loading</button>}</div>}
      {monitoring.expressionError && <div className="monitoring-notice" role="status">{monitoring.expressionError}</div>}
      {monitoring.monitoringStatus === "no-face" && <p role="status">{MONITORING_MESSAGES.noFace}</p>}
      {monitoring.monitoringStatus === "multiple-faces" && <p role="status">{MONITORING_MESSAGES.multipleFaces}</p>}
      {monitoring.monitoringStatus === "uncertain" && <p role="status">{MONITORING_MESSAGES.uncertain}</p>}
      {monitoring.monitoringStatus === "paused" && <p role="status">{MONITORING_MESSAGES.paused}</p>}
      <div className="camera-stage">
        <video ref={videoRef} autoPlay muted playsInline className="camera-preview mirrored" aria-label="Local camera preview" />
        {monitoring.frameSize && <svg className="camera-overlay" viewBox={`0 0 ${monitoring.frameSize.width} ${monitoring.frameSize.height}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          {monitoring.box && <rect {...mirrorFaceBox(monitoring.box, monitoring.frameSize.width)} />}
          {showLandmarkOverlay && Object.values(monitoring.landmarks ?? {}).flat().map((point, index) => {
            const mirrored = mirrorLandmarkPoint(point, monitoring.frameSize.width);
            return <circle key={`${index}-${point.x}-${point.y}`} cx={mirrored.x} cy={mirrored.y} r={Math.max(2, monitoring.frameSize.width / 320)} />;
          })}
        </svg>}
      </div>
      <label className="overlay-toggle"><input type="checkbox" checked={showLandmarkOverlay} disabled={!monitoring.landmarks || !monitoringActive} onChange={(event) => setShowLandmarkOverlay(event.target.checked)} /> Show 68-point landmark overlay</label>
      <dl className="monitoring-stats">
        <div><dt>Camera status</dt><dd>{monitoring.cameraStatus}</dd></div>
        <div><dt>Face status</dt><dd>{monitoring.faceCount === null ? "Waiting" : monitoring.faceCount === 0 ? "No face detected" : monitoring.faceCount > 1 ? `Multiple faces (${monitoring.faceCount})` : "One face detected"}</dd></div>
        <div><dt>Detection confidence</dt><dd>{monitoring.detectionConfidence === null ? "—" : `${(monitoring.detectionConfidence * 100).toFixed(0)}%`}</dd></div>
        <div><dt>Expression</dt><dd>{monitoring.expression ?? "uncertain"}</dd></div>
        <div><dt>Expression confidence</dt><dd>{monitoring.expressionConfidence === null ? "—" : `${(monitoring.expressionConfidence * 100).toFixed(0)}%`}</dd></div>
        <div><dt>Monitoring quality</dt><dd>{monitoring.qualityStatus}</dd></div>
        <div><dt>Inference duration</dt><dd>{monitoring.inferenceDurationMs === null ? "—" : `${monitoring.inferenceDurationMs.toFixed(0)} ms`}</dd></div>
      </dl>
      <section className="expression-probabilities" aria-label="Expression probabilities"><h3>Expression probabilities (model output, not accuracy)</h3>
        {EXPRESSION_LABELS.map((label) => <div className="probability-row" key={label}><span>{label}</span><progress max="1" value={monitoring.expressionProbabilities?.[label] ?? 0} /><span>{monitoring.expressionProbabilities ? `${(monitoring.expressionProbabilities[label] * 100).toFixed(0)}%` : "—"}</span></div>)}
      </section>
    </section>}
    {active && <section className="content-card drowsiness-panel" aria-label="Drowsiness monitoring">
      <h2>Experimental eye monitoring</h2>
      <p>This experimental feature estimates eye closure from facial landmarks. It is not a medical assessment or safety-critical monitor, and it cannot determine whether someone is asleep. Camera-free study remains available.</p>
      {!cameraConsent && <p role="status">Eye monitoring is inactive. Start a session and grant camera consent to enable local eye measurements.</p>}
      {cameraConsent && <>
        <p role="status">Availability: <strong>{drowsiness.monitoringAvailability}</strong> · quality: {drowsiness.monitoringQuality} · eye state: {drowsiness.eyeState} · state: {drowsiness.drowsinessState}</p>
        {drowsiness.monitoringAvailability === "unavailable" && <p>{MONITORING_MESSAGES.uncertain} Eye closure measurements are unavailable until one face and valid landmarks are visible.</p>}
        {drowsiness.monitoringAvailability === "limited" && <p>{drowsiness.monitoringQuality === "warming-up" ? "Warming up eye observation frequency. Closure alerts are suspended until sampling is adequate." : "Sampling continuity is insufficient; blink-duration and drowsiness classification are suspended."}</p>}
        <dl className="monitoring-stats">
          <div><dt>Left eye EAR</dt><dd>{drowsiness.leftEar?.toFixed(3) ?? "Unavailable"}</dd></div>
          <div><dt>Right eye EAR</dt><dd>{drowsiness.rightEar?.toFixed(3) ?? "Unavailable"}</dd></div>
          <div><dt>Combined EAR</dt><dd>{drowsiness.combinedEar?.toFixed(3) ?? "Unavailable"}</dd></div>
          <div><dt>Active EAR threshold</dt><dd>{calibration.calibration?.threshold?.toFixed(3) ?? DROWSINESS_CONFIG.initialEarThreshold.toFixed(2)} {calibration.calibration ? "(personal)" : "(experimental default)"}</dd></div>
          <div><dt>Eye closure duration</dt><dd>{drowsiness.closureDurationMs ? displayTime(drowsiness.closureDurationMs) : "0s"}</dd></div>
          <div><dt>Eye closure percentage</dt><dd>{drowsiness.eyeClosurePercentage === null ? "Insufficient valid coverage" : `${drowsiness.eyeClosurePercentage.toFixed(1)}% EAR-based proxy`}</dd></div>
          <div><dt>Rolling window coverage</dt><dd>{drowsiness.eyeWindowCoveragePercent.toFixed(1)}%</dd></div>
          <div><dt>Observation frequency</dt><dd>{drowsiness.observationFrequencyHz.toFixed(1)} Hz</dd></div>
          <div><dt>Observation gap</dt><dd>{drowsiness.observationGapMs === null ? "Unavailable" : `${drowsiness.observationGapMs.toFixed(0)} ms`}</dd></div>
          <div><dt>Valid eye-monitoring time</dt><dd>{displayTime(drowsiness.validEyeMonitoringDurationMs)}</dd></div>
          <div><dt>Prolonged closures</dt><dd>{drowsiness.prolongedClosureEvents}</dd></div>
          <div><dt>Repeated events in window</dt><dd>{drowsiness.repeatedEventCount}</dd></div>
          <div><dt>Maximum validated closure</dt><dd>{displayTime(drowsiness.maximumClosureMs)}</dd></div>
          <div><dt>Mouth opening indicator</dt><dd>{drowsiness.mouthIndicator}{drowsiness.mar === null ? "" : ` (MAR ${drowsiness.mar.toFixed(2)})`}</dd></div>
        </dl>
        <section className="calibration-panel" aria-label="Personal eye calibration">
          <h3>Optional personal calibration</h3>
          <p>{calibration.message}</p>
          {calibration.calibration && <p>Open-eye baseline {calibration.calibration.openBaseline.toFixed(3)}; closed-eye baseline {calibration.calibration.closedBaseline?.toFixed(3) ?? "not collected"}; threshold {calibration.calibration.threshold.toFixed(3)}; {calibration.observationCount} observations; quality {calibration.calibration.quality}.</p>}
          {calibration.stage === "idle" || calibration.stage === "failed" || calibration.stage === "complete" ? <button className="secondary-button" disabled={!cameraConsent || drowsiness.monitoringAvailability !== "available"} onClick={calibration.start}>{calibration.calibration ? "Recalibrate" : "Start calibration"}</button> : <span>Calibration stage: {calibration.stage} ({calibration.observationCount} observations)</span>}
          {calibration.stage === "choose-closed" && <><button className="secondary-button" disabled={drowsiness.monitoringAvailability !== "available"} onClick={calibration.collectClosed}>Collect optional brief closed-eye sample</button><button className="secondary-button" onClick={calibration.finishOpenOnly}>Finish with open-eye baseline</button></>}
          {["open", "natural", "closed"].includes(calibration.stage) && <button className="secondary-button" onClick={() => calibration.cancel()}>Cancel calibration</button>}
          {calibration.calibration && <button className="secondary-button" onClick={calibration.reset}>Reset calibration</button>}
        </section>
        <section className="alert-controls" aria-label="Audible alert controls">
          <h3>Moderate audible alerts</h3>
          <p>Alerts are requested only for a validated sustained bilateral eye closure. The visual alert remains available when audio is muted.</p>
          {!audio.enabled ? <button className="secondary-button" disabled={!recommendations.preferences.drowsinessAudioAllowed} onClick={async () => { await audio.enable(); }}>Enable audible alerts</button> : <><label>Volume <input type="range" min="0" max="0.3" step="0.01" value={audio.volume} onChange={(event) => { audio.setVolume(event.target.value); recommendations.updatePreferences({ audioVolume: Number(event.target.value) }); }} /></label><button className="secondary-button" onClick={audio.test}>Test sound</button><button className="secondary-button" onClick={audio.disable}>Mute alerts</button></>}
          <p role="status">Audio: {audio.status}. Audible alerts this session: {audio.playedCount}.</p>
        </section>
        {currentAlert && recommendations.preferences.enabled && recommendations.preferences.drowsiness && <aside className="drowsiness-alert" role="alert"><strong>{currentAlert.repeated ? DROWSINESS_MESSAGES.rest : DROWSINESS_MESSAGES.sustained}</strong><div><button className="secondary-button" onClick={() => { const item = recommendations.notifications.find((notification) => notification.sourceEventId === currentAlert.id); if (item) recommendations.dismiss(item.id); drowsiness.dismissEvent(currentAlert.id); setCurrentAlert(null); }}>Dismiss</button><button className="secondary-button" onClick={() => { const item = recommendations.notifications.find((notification) => notification.sourceEventId === currentAlert.id); if (item) recommendations.reportFeedback(item.id, "not-sleepy"); drowsiness.reportIncorrect(currentAlert.id); setCurrentAlert(null); }}>Report incorrect alert</button></div></aside>}
        {drowsiness.events.length > 0 && <div><h3>Temporary prolonged-closure events</h3><ul>{drowsiness.events.map((event) => <li key={event.id}>{new Date(event.timestamp).toLocaleTimeString()} · validated closure at least {displayTime(event.closureDurationMs)} · left/right EAR means {event.leftEarMean?.toFixed(3) ?? "—"}/{event.rightEarMean?.toFixed(3) ?? "—"} · {event.repeated ? "repeated event" : "single event"}{event.alertDismissed ? " · feedback recorded" : ""}</li>)}</ul></div>}
      </>}
    </section>}
    {active && <section className="summary-grid" aria-label="Current session statistics">
      <article className="content-card"><h2>Session statistics</h2><dl className="monitoring-stats">
        <div><dt>Elapsed active time</dt><dd>{displayTime(elapsed)}</dd></div>
        <div><dt>Valid monitored time</dt><dd>{displayTime(sessionStats?.monitoredMs ?? 0)}</dd></div>
        <div><dt>Face-present time</dt><dd>{displayTime(sessionStats?.facePresentMs ?? 0)}</dd></div>
        <div><dt>Monitoring coverage</dt><dd>{elapsed ? `${((sessionStats?.monitoredMs ?? 0) / elapsed * 100).toFixed(1)}%` : "0.0%"}</dd></div>
        <div><dt>Expression observations</dt><dd>{sessionStats?.validExpressionObservations ?? 0}</dd></div>
      </dl></article>
      <article className="content-card"><h2>Monitoring quality</h2><p>{monitoring.qualityStatus}</p><p>Face absence, reading, or looking away is not labeled as distraction.</p><p>Landmark readiness: {monitoring.landmarkModelStatus}.</p></article>
    </section>}
    {!active && session.status === "idle" && <p className="privacy-note">The camera is off. Start a session first; camera monitoring still requires separate consent.</p>}
    <SessionSummary summary={summary} cameraUsed={cameraWasUsed} />
    <p className="privacy-note">Expression estimates can be inaccurate and do not reveal a person's internal emotional state or mental health. No facial data is saved or sent to the server. Signed in as {user}.</p>
  </div>;
}
