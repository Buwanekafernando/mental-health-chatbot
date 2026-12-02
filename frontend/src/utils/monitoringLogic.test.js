import { describe, expect, it } from 'vitest';
import { ExpressionSmoother } from './expressionSmoothing';
import { addExpressionObservation, applyStatisticsTick, createSessionStatistics, summarizeSession } from './monitoringStatistics';

describe('monitoring validation and in-memory statistics', () => {
  it('requires three timestamped valid observations and clears stale smoothing', () => {
    const smoother = new ExpressionSmoother({ windowMs: 5000, minimumObservations: 3, staleAfterMs: 10000 });
    expect(smoother.add({ expression: 'happy', confidence: 0.9, timestamp: 1000 })).toBeNull();
    expect(smoother.add({ expression: 'sad', confidence: 0.9, timestamp: 2000 })).toBeNull();
    expect(smoother.add({ expression: 'happy', confidence: 0.9, timestamp: 3000 })).toBe('happy');
    expect(smoother.getCurrent(14000)).toBeNull();
    smoother.reset();
    expect(smoother.add({ expression: 'uncertain', confidence: 0.99, timestamp: 15000 })).toBeNull();
  });

  it('excludes long gaps and camera-free time from monitored durations', () => {
    let stats = createSessionStatistics('test-session', 1000);
    stats = applyStatisticsTick(stats, { timestamp: 2000, sessionActive: true, cameraActive: true, monitoringStatus: 'face-detected' });
    stats = applyStatisticsTick(stats, { timestamp: 10000, sessionActive: true, cameraActive: true, monitoringStatus: 'face-detected' });
    stats = applyStatisticsTick(stats, { timestamp: 11000, sessionActive: true, cameraActive: false, monitoringStatus: 'inactive' });
    expect(stats.monitoredMs).toBe(1000);
    expect(stats.unmonitoredMs).toBeGreaterThanOrEqual(8000);
  });

  it('reports zero denominators safely and observation-based expression shares', () => {
    const empty = summarizeSession(createSessionStatistics('empty', 0));
    expect(empty.monitoringCoveragePercent).toBe(0);
    expect(empty.facePresencePercent).toBe(0);
    let stats = createSessionStatistics('one', 0);
    stats = addExpressionObservation(stats, 'happy');
    stats = addExpressionObservation(stats, 'neutral');
    expect(summarizeSession(stats).expressions).toEqual({ happy: 50, neutral: 50 });
  });
});
