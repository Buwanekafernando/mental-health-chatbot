export const EXPRESSION_LABELS = [
  "happy",
  "neutral",
  "sad",
  "angry",
  "fearful",
  "surprised",
  "disgusted",
];

export const MONITORING_THRESHOLDS = {
  minimumFaceConfidence: 0.6,
  minimumExpressionConfidence: 0.65,
  minimumValidObservations: 3,
  temporalWindowMs: 5000,
  staleAfterMs: 10000,
  inferenceIntervalMs: 500,
  expressionIntervalMs: 1000,
  maximumInferenceIntervalMs: 2000,
  maximumStatisticsGapMs: 3000,
  cameraConstraints: {
    audio: false,
    video: {
      width: { ideal: 640 },
      height: { ideal: 480 },
      frameRate: { ideal: 30, max: 30 },
    },
  },
};

export const MONITORING_MESSAGES = {
  noFace: "Your face is not currently visible. Looking away to read or write is normal.",
  multipleFaces: "Multiple faces detected; individual monitoring is paused.",
  uncertain: "Expression uncertain. Try improving the lighting or camera position.",
  cameraUnavailable: "Camera unavailable. You can continue studying without monitoring.",
  paused: "Monitoring is paused.",
};
