import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import { describe, expect, it } from 'vitest';

const base = resolve(process.cwd(), 'public', 'models');

describe('68-point face landmark model assets', () => {
  it('has a valid manifest and every referenced non-empty binary shard', () => {
    const manifestFile = resolve(base, 'face_landmark_68_model-weights_manifest.json');
    const manifestBytes = readFileSync(manifestFile);
    const manifest = JSON.parse(manifestBytes.toString('utf8'));
    expect(Array.isArray(manifest)).toBe(true);
    const paths = [...new Set(manifest.flatMap((group) => group.paths ?? []))];
    expect(paths).toEqual(['face_landmark_68_model-shard1']);
    for (const file of paths) {
      const shardPath = resolve(base, file);
      const stat = statSync(shardPath);
      const shard = readFileSync(shardPath);
      expect(stat.size).toBeGreaterThan(0);
      expect(shard.subarray(0, 32).toString('utf8')).not.toMatch(/^\s*</);
      expect(shard.length).toBeGreaterThan(100_000);
    }
    expect(manifest.flatMap((group) => group.weights ?? []).some((weight) => weight.shape.includes(136))).toBe(true);
  });
});
