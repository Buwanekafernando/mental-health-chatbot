export function summarizeBenchmark(samples, elapsedMs, failures = 0, cancelled = false) {
  const sorted = [...samples].sort((a, b) => a - b);
  const percentile = (fraction) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)] : null;
  const totalElapsedMs = Math.max(0, elapsedMs);
  return {
    completed: samples.length,
    failures,
    averageMs: samples.length ? samples.reduce((sum, value) => sum + value, 0) / samples.length : null,
    medianMs: percentile(0.5),
    p95Ms: percentile(0.95),
    maxMs: sorted.length ? sorted[sorted.length - 1] : null,
    observationsPerSecond: totalElapsedMs > 0 ? samples.length / (totalElapsedMs / 1000) : 0,
    elapsedMs: totalElapsedMs,
    cancelled,
  };
}

export async function runSequentialBenchmark({ runInference, durationMs = 15000, warmupCount = 2, shouldStop = () => false, now = () => performance.now(), onProgress = () => {} }) {
  for (let index = 0; index < warmupCount && !shouldStop(); index += 1) {
    try { await runInference(); } catch { /* Warm-up failures are not measured. */ }
  }
  const startedAt = now();
  const samples = [];
  let failures = 0;
  while (!shouldStop() && now() - startedAt < durationMs) {
    const inferenceStarted = now();
    try {
      await runInference();
      samples.push(Math.max(0, now() - inferenceStarted));
    } catch {
      failures += 1;
    }
    onProgress({ completed: samples.length, failures });
  }
  return summarizeBenchmark(samples, now() - startedAt, failures, shouldStop());
}
