import * as faceapi from "face-api.js";
import { EXPRESSION_LABELS, MONITORING_THRESHOLDS } from "../config/monitoringConfig";

export function extractLandmarkGroups(landmarks) {
  if (!landmarks || landmarks.positions?.length !== 68) return null;
  return {
    jaw: landmarks.getJawOutline(),
    leftEye: landmarks.getLeftEye(),
    rightEye: landmarks.getRightEye(),
    mouth: landmarks.getMouth(),
    nose: landmarks.getNose(),
  };
}

export async function detectFaces(video, { includeLandmarks = false, now = Date.now() } = {}) {
  if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
    return { status: "waiting", faceCount: 0, observations: [], timestamp: now };
  }
  const detectionTask = faceapi.detectAllFaces(video, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.1 }));
  const detections = includeLandmarks
    ? await detectionTask.withFaceLandmarks(false).withFaceExpressions()
    : await detectionTask.withFaceExpressions();

  if (!Array.isArray(detections)) throw new Error("Face detection returned an invalid result.");
  if (!detections.length) return { status: "no-face", faceCount: 0, observations: [], timestamp: now };
  if (detections.length > 1) return { status: "multiple-faces", faceCount: detections.length, observations: [], timestamp: now };

  const face = detections[0];

  const detectionConfidence = finiteProbability(face.detection?.score);
  if (detectionConfidence === null || detectionConfidence < MONITORING_THRESHOLDS.minimumFaceConfidence) {
    return { status: "uncertain", faceCount: 1, detectionConfidence, observations: [], timestamp: now };
  }

  const probabilities = normalizeProbabilities(face.expressions);
  if (!probabilities) return { status: "uncertain", faceCount: 1, detectionConfidence, observations: [], timestamp: now };
  const candidate = Object.entries(probabilities).sort((a, b) => b[1] - a[1])[0];
  const expressionConfidence = candidate?.[1] ?? null;
  const box = face.detection?.box ?? null;
  const quality = assessFrameQuality(video, box);
  return {
    status: quality.status,
    faceCount: 1,
    detectionConfidence,
    box,
    frameSize: { width: video.videoWidth, height: video.videoHeight },
    landmarks: extractLandmarkGroups(face.landmarks),
    timestamp: now,
    quality: quality.quality,
    candidateExpression: candidate?.[0] ?? null,
    expressionConfidence,
    probabilities,
    observations: expressionConfidence >= MONITORING_THRESHOLDS.minimumExpressionConfidence
      ? [{ expression: candidate[0], confidence: expressionConfidence, timestamp: now }]
      : [],
  };
}

function finiteProbability(value) {
  return Number.isFinite(value) && value >= 0 && value <= 1 ? value : null;
}

export function normalizeProbabilities(input) {
  if (!input || typeof input !== "object") return null;
  const result = {};
  for (const label of EXPRESSION_LABELS) {
    const value = finiteProbability(input[label]);
    if (value === null) return null;
    result[label] = value;
  }
  const total = Object.values(result).reduce((sum, value) => sum + value, 0);
  if (total < 0.95 || total > 1.05) return null;
  return result;
}

function assessFrameQuality(video, box) {
  if (!box || !Number.isFinite(box.width) || box.width < video.videoWidth * 0.08) {
    return { status: "uncertain", quality: "face-too-small" };
  }
  if (box.x < 0 || box.y < 0 || box.x + box.width > video.videoWidth || box.y + box.height > video.videoHeight) {
    return { status: "uncertain", quality: "face-partially-outside-frame" };
  }
  return { status: "face-detected", quality: "usable" };
}
