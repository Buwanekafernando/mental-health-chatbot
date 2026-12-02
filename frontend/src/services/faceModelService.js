import * as faceapi from "face-api.js";

const MODEL_URL = `${import.meta.env.BASE_URL}models`;
let state = "idle";
let loadingPromise = null;
let failure = null;

export const getFaceModelState = () => ({ state, error: failure });

export function loadFaceModels({ includeLandmarks = false, retry = false } = {}) {
  if (state === "ready" && (!includeLandmarks || faceapi.nets.faceLandmark68Net.isLoaded)) {
    return Promise.resolve({ landmarksAvailable: Boolean(faceapi.nets.faceLandmark68Net.isLoaded) });
  }
  if (loadingPromise) return loadingPromise;
  if (state === "failed" && !retry) return Promise.reject(failure);

  state = "loading";
  failure = null;
  loadingPromise = (async () => {
    try {
      const tasks = [];
      if (!faceapi.nets.tinyFaceDetector.isLoaded) tasks.push(faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL));
      if (!faceapi.nets.faceExpressionNet.isLoaded) tasks.push(faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL));
      if (includeLandmarks && !faceapi.nets.faceLandmark68Net.isLoaded) {
        tasks.push(faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL));
      }
      await Promise.all(tasks);
      if (!faceapi.nets.tinyFaceDetector.isLoaded || !faceapi.nets.faceExpressionNet.isLoaded) {
        throw new Error("Required face monitoring model files are missing or incomplete.");
      }
      state = "ready";
      return { landmarksAvailable: Boolean(faceapi.nets.faceLandmark68Net.isLoaded) };
    } catch {
      state = "failed";
      failure = new Error("Face models could not be loaded. Check that the local model files are available, then retry.");
      throw failure;
    } finally {
      loadingPromise = null;
    }
  })();
  return loadingPromise;
}

export const __resetFaceModelServiceForTests = () => {
  state = "idle";
  loadingPromise = null;
  failure = null;
};
