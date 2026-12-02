import { EXPRESSION_LABELS, MONITORING_THRESHOLDS } from "../config/monitoringConfig";

export class ExpressionSmoother {
  constructor(options = {}) {
    this.windowMs = options.windowMs ?? MONITORING_THRESHOLDS.temporalWindowMs;
    this.minimumObservations = options.minimumObservations ?? MONITORING_THRESHOLDS.minimumValidObservations;
    this.staleAfterMs = options.staleAfterMs ?? MONITORING_THRESHOLDS.staleAfterMs;
    this.observations = [];
  }

  add(observation) {
    const { expression, confidence, timestamp, valid = true } = observation ?? {};
    if (!valid || !EXPRESSION_LABELS.includes(expression) || !Number.isFinite(confidence) || confidence < 0 || confidence > 1 || !Number.isFinite(timestamp)) {
      return null;
    }
    this.observations.push({ expression, confidence, timestamp });
    this.observations = this.observations.filter((item) => timestamp - item.timestamp <= this.windowMs);
    if (this.observations.length < this.minimumObservations) return null;

    const totals = Object.fromEntries(EXPRESSION_LABELS.map((label) => [label, 0]));
    this.observations.forEach((item) => { totals[item.expression] += item.confidence; });
    const ranked = Object.entries(totals).sort((a, b) => b[1] - a[1]);
    if (ranked[0][1] === ranked[1][1]) return null;
    return ranked[0][0];
  }

  getCurrent(now) {
    const last = this.observations.at(-1);
    if (!last || now - last.timestamp > this.staleAfterMs) return null;
    return this.observations.length >= this.minimumObservations ? this.addCandidate() : null;
  }

  addCandidate() {
    const totals = Object.fromEntries(EXPRESSION_LABELS.map((label) => [label, 0]));
    this.observations.forEach((item) => { totals[item.expression] += item.confidence; });
    const ranked = Object.entries(totals).sort((a, b) => b[1] - a[1]);
    return ranked[0][1] === ranked[1][1] ? null : ranked[0][0];
  }

  reset() { this.observations = []; }
}
