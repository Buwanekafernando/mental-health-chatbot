import { useCallback, useContext, useEffect, useRef, useState } from "react";
import AuthContext from "../context/AuthContext";
import { EXPRESSION_LABELS, MONITORING_MESSAGES } from "../config/monitoringConfig";
import useMonitoringSession from "../hooks/useMonitoringSession";
import useFaceMonitoring from "../hooks/useFaceMonitoring";
import { createSessionStatistics, applyStatisticsTick, addExpressionObservation } from "../utils/monitoringStatistics";
import { mirrorFaceBox, mirrorLandmarkPoint } from "../utils/landmarkOverlay";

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
  const [cameraConsent, setCameraConsent] = useState(false);
  const [stats, setStats] = useState(null);
  const [cameraWasUsed, setCameraWasUsed] = useState(false);
  const [showLandmarkOverlay, setShowLandmarkOverlay] = useState(false);
  const [now, setNow] = useState(0);
  const stopMonitoringRef = useRef(() => {});
  const stopMonitoring = useCallback(() => stopMonitoringRef.current(), []);
  const requireResume = useCallback(() => { setCameraConsent(false); setShowLandmarkOverlay(false); }, []);
  const { session, start, pause, resume, finish } = useMonitoringSession({ onStopMonitoring: stopMonitoring });
  const active = session.status === "active";
  // The always-available lifecycle controller stops camera tracks on finish/logout.
  const cameraHook = useFaceMonitoring({
    sessionId: session.sessionId,
    sessionActive: active,
    cameraConsent,
    onResumeRequired: requireResume,
    onMonitoringState: (status, timestamp) => setStats((current) => current ? applyStatisticsTick(current, { timestamp, sessionActive: active, cameraActive: cameraConsent && active, monitoringStatus: status }) : current),
    onExpressionObservation: (expression) => setStats((current) => current ? addExpressionObservation(current, expression) : current),
  });
  useEffect(() => { stopMonitoringRef.current = cameraHook.stop; }, [cameraHook.stop]);
  const { videoRef, ...monitoring } = cameraHook;
  const sessionStats = stats ?? session.stats;
  const summary = session.summary;
  const monitoringActive = active && cameraConsent && monitoring.cameraStatus === "active" && !["paused", "unavailable"].includes(monitoring.monitoringStatus);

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

  const begin = () => { setStats(null); setCameraWasUsed(false); setCameraConsent(false); setShowLandmarkOverlay(false); setNow(Date.now()); start(); };
  const pauseSession = () => { setShowLandmarkOverlay(false); pause(); };
  const grantCameraConsent = (consented) => {
    if (consented && active && !stats) {
      setStats(createSessionStatistics(session.sessionId, Date.now()));
      setCameraWasUsed(true);
    }
    if (!consented) setShowLandmarkOverlay(false);
    setCameraConsent(consented);
  };
  const end = (status = "completed") => {
    if (stats) {
      const endedAt = currentTimestamp();
      const finalStats = applyStatisticsTick(stats, { timestamp: endedAt, sessionActive: active, cameraActive: monitoringActive, monitoringStatus: monitoring.monitoringStatus });
      finalStats.activeMs = session.stats?.activeMs ?? Math.max(0, endedAt - session.startedAt);
      finalStats.unmonitoredMs = Math.max(0, finalStats.activeMs - finalStats.monitoredMs - finalStats.uncertainMs);
      finalStats.endedAt = endedAt;
      setStats(finalStats);
      finish(status, finalStats);
    } else finish(status);
    setCameraConsent(false);
    setShowLandmarkOverlay(false);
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
          {session.status === "paused" && <button className="primary-link" onClick={resume}>Resume Session</button>}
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
