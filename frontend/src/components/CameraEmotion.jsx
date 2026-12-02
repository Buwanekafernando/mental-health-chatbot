import { useEffect, useRef, useState } from "react";
import * as faceapi from "face-api.js";

const CameraEmotion = ({ sessionActive = false, cameraConsent = false }) => {
    const videoRef = useRef(null);
    const [status, setStatus] = useState("Camera monitoring is off.");
    const [expression, setExpression] = useState(null);

    useEffect(() => {
        if (!sessionActive || !cameraConsent) {
            return undefined;
        }

        let cancelled = false;
        let stream = null;
        let intervalId = null;
        let videoElement = null;

        const stopStream = () => stream?.getTracks().forEach((track) => track.stop());

        const startMonitoring = async () => {
            try {
                setStatus("Loading browser-based expression models…");
                await faceapi.nets.tinyFaceDetector.loadFromUri("/models");
                await faceapi.nets.faceExpressionNet.loadFromUri("/models");
                if (cancelled) return;

                stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
                if (cancelled) {
                    stopStream();
                    return;
                }

                videoElement = videoRef.current;
                if (!videoElement) {
                    stopStream();
                    return;
                }
                videoElement.srcObject = stream;
                setStatus("Expression processing runs in this browser. No image or video is sent to the backend.");

                intervalId = window.setInterval(async () => {
                    if (!videoRef.current || videoRef.current.readyState < 2) return;
                    const result = await faceapi
                        .detectSingleFace(videoRef.current, new faceapi.TinyFaceDetectorOptions())
                        .withFaceExpressions();
                    if (!cancelled && result?.expressions) {
                        const dominant = Object.entries(result.expressions)
                            .sort((left, right) => right[1] - left[1])[0]?.[0];
                        if (dominant) setExpression(dominant);
                    }
                }, 3000);
            } catch {
                if (!cancelled) setStatus("Camera or expression models are unavailable. Camera access was not started.");
                stopStream();
            }
        };

        startMonitoring();
        return () => {
            cancelled = true;
            if (intervalId !== null) window.clearInterval(intervalId);
            stopStream();
            if (videoElement) videoElement.srcObject = null;
        };
    }, [sessionActive, cameraConsent]);

    const isMonitoringAllowed = sessionActive && cameraConsent;
    const displayedStatus = isMonitoringAllowed
        ? status
        : "Camera is disabled until an active study session and camera consent are available.";

    return (
        <section className="content-card camera-status" aria-label="Camera monitoring status">
            <div>
                <h2>Optional camera monitoring</h2>
                <p>{displayedStatus}</p>
                {isMonitoringAllowed && expression && <p>Detected facial expression: <strong>{expression}</strong></p>}
            </div>
            {sessionActive && cameraConsent && (
                <video ref={videoRef} autoPlay muted playsInline className="camera-preview" aria-label="Local camera preview" />
            )}
        </section>
    );
};

export default CameraEmotion;
