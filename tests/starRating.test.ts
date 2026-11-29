import { describe, expect, it } from 'vitest';
import {
  MAP1_STAR_THRESHOLDS,
  normalizeScore,
  pointsToNextStar,
  readBestScore,
  starRating,
  updateBestScore,
  type StorageLike,
} from '../src/map1/starRating';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike & { data: Record<string, string> } {
  const data: Record<string, string> = { ...initial };
  return {
    data,
    getItem: key => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

describe('starRating', () => {
  const thresholds = MAP1_STAR_THRESHOLDS; // [500, 1200, 2500]

  it('returns 0 below the 1-star threshold and handles invalid inputs safely', () => {
    expect(starRating(0, thresholds)).toBe(0);
    expect(starRating(499, thresholds)).toBe(0);
    expect(starRating(-50, thresholds)).toBe(0);
    expect(starRating(Number.NaN, thresholds)).toBe(0);
    expect(starRating(Number.POSITIVE_INFINITY, thresholds)).toBe(0);
  });

  it('awards 1, 2, or 3 stars at exact threshold boundaries', () => {
    expect(starRating(500, thresholds)).toBe(1);
    expect(starRating(1199, thresholds)).toBe(1);
    expect(starRating(1200, thresholds)).toBe(2);
    expect(starRating(2499, thresholds)).toBe(2);
    expect(starRating(2500, thresholds)).toBe(3);
    expect(starRating(4800, thresholds)).toBe(3);
  });

  it('supports custom thresholds', () => {
    const custom = [100, 300, 600] as const;
    expect(starRating(99, custom)).toBe(0);
    expect(starRating(100, custom)).toBe(1);
    expect(starRating(300, custom)).toBe(2);
    expect(starRating(600, custom)).toBe(3);
  });
});

describe('pointsToNextStar', () => {
  const thresholds = [500, 1200, 2500] as const;

  it('computes points remaining for 0, 1, and 2 stars', () => {
    expect(pointsToNextStar(0, thresholds)).toEqual({ nextStar: 1, targetScore: 500, remaining: 500 });
    expect(pointsToNextStar(499.2, thresholds)).toEqual({ nextStar: 1, targetScore: 500, remaining: 1 });
    expect(pointsToNextStar(500, thresholds)).toEqual({ nextStar: 2, targetScore: 1200, remaining: 700 });
    expect(pointsToNextStar(1200, thresholds)).toEqual({ nextStar: 3, targetScore: 2500, remaining: 1300 });
  });

  it('returns null once 3 stars are reached', () => {
    expect(pointsToNextStar(2500, thresholds)).toBeNull();
    expect(pointsToNextStar(3500, thresholds)).toBeNull();
  });
});

describe('readBestScore & updateBestScore', () => {
  it('reads 0 when storage is missing, empty, or corrupt', () => {
    expect(readBestScore(null)).toBe(0);
    expect(readBestScore(createMemoryStorage())).toBe(0);
    expect(readBestScore(createMemoryStorage({ 'overcharged:map1:bestScore': 'not-a-number' }))).toBe(0);
    expect(readBestScore(createMemoryStorage({ 'overcharged:map1:bestScore': '-25' }))).toBe(0);
  });

  it('persists a new best score and keeps higher prior records', () => {
    const storage = createMemoryStorage();
    expect(updateBestScore(0, storage)).toEqual({ best: 0, isNewBest: false });
    expect(updateBestScore(650.9, storage)).toEqual({ best: 650, isNewBest: true });
    expect(readBestScore(storage)).toBe(650);
    expect(updateBestScore(500, storage)).toEqual({ best: 650, isNewBest: false });
    expect(updateBestScore(650, storage)).toEqual({ best: 650, isNewBest: false });
    expect(updateBestScore(1400, storage)).toEqual({ best: 1400, isNewBest: true });
    expect(readBestScore(storage)).toBe(1400);
  });

  it('swallows storage read/write errors gracefully', () => {
    const throwing: StorageLike = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('quota'); },
    };
    expect(readBestScore(throwing)).toBe(0);
    expect(updateBestScore(800, throwing)).toEqual({ best: 800, isNewBest: true });
  });

  it('normalizes non-finite or negative scores to 0', () => {
    expect(normalizeScore(-10)).toBe(0);
    expect(normalizeScore(Number.NaN)).toBe(0);
    expect(normalizeScore(345.8)).toBe(345);
  });
});
