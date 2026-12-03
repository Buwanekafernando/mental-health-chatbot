import { describe, expect, it, vi } from 'vitest';
import { runSequentialBenchmark, summarizeBenchmark } from './inferenceBenchmark';

describe('inference benchmark', () => {
  it('calculates actual latency percentiles and observation rate', () => {
    expect(summarizeBenchmark([10, 20, 30, 40], 2000)).toMatchObject({ completed: 4, averageMs: 25, medianMs: 20, p95Ms: 40, maxMs: 40, observationsPerSecond: 2 });
  });

  it('awaits calls sequentially, counts failures, and supports cancellation', async () => {
    let time = 0;
    let active = 0;
    let maxActive = 0;
    let calls = 0;
    let stop = false;
    const runInference = vi.fn(async () => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      calls += 1;
      await Promise.resolve();
      active -= 1;
      time += 10;
      if (calls === 4) stop = true;
      if (calls === 3) throw new Error('sample failure');
    });
    const result = await runSequentialBenchmark({ runInference, durationMs: 1000, warmupCount: 1, shouldStop: () => stop, now: () => time });
    expect(maxActive).toBe(1);
    expect(result).toMatchObject({ completed: 2, failures: 1, cancelled: true, averageMs: 10 });
  });
});
