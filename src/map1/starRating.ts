export type StarCount = 0 | 1 | 2 | 3;
export type StarThresholds = readonly [number, number, number];

export interface NextStarTarget {
  nextStar: 1 | 2 | 3;
  targetScore: number;
  remaining: number;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface BestScoreResult {
  best: number;
  isNewBest: boolean;
}

export const MAP1_BEST_SCORE_STORAGE_KEY = 'overcharged:map1:bestScore';

/**
 * Default star thresholds [1-star, 2-star, 3-star] for Map 1 (Trạm Quận 1, 120s).
 * Source & assumptions: docs/superpowers/specs/2026-11-27-overcharged-design.md (§5.7, §5.9, §8)
 * specifies 1–3 star campaign scoring without hard-fail and leaves numeric tuning to playtest.
 * With Bike=100, VF5=200, VIP×2, and combo up to 5× over 120s:
 * - 500 (1★): ~3 basic deliveries
 * - 1200 (2★): ~5 deliveries with combo or multi-order VF5
 * - 2500 (3★): high-combo shift with batched VF5 / VIP orders
 */
export const MAP1_STAR_THRESHOLDS: StarThresholds = [500, 1200, 2500];

/** Normalize a raw session score into a non-negative integer for display and persistence. */
export function normalizeScore(score: number): number {
  return Number.isFinite(score) ? Math.max(0, Math.floor(score)) : 0;
}

/**
 * Compute campaign star rating (0..3) from score and ascending [1★, 2★, 3★] thresholds.
 * Returns 0 when score is below the 1-star threshold.
 */
export function starRating(score: number, thresholds: StarThresholds): StarCount {
  const safeScore = Number.isFinite(score) ? Math.max(0, score) : 0;
  if (safeScore >= thresholds[2]) return 3;
  if (safeScore >= thresholds[1]) return 2;
  if (safeScore >= thresholds[0]) return 1;
  return 0;
}

/**
 * Compute points remaining to reach the next star tier, or null if already at 3 stars.
 */
export function pointsToNextStar(score: number, thresholds: StarThresholds): NextStarTarget | null {
  const stars = starRating(score, thresholds);
  if (stars === 3) return null;
  const safeScore = Number.isFinite(score) ? Math.max(0, score) : 0;
  const nextStar = (stars + 1) as 1 | 2 | 3;
  const targetScore = thresholds[stars];
  return {
    nextStar,
    targetScore,
    remaining: Math.max(1, Math.ceil(targetScore - safeScore)),
  };
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/** Read the persisted best score safely; returns 0 if unavailable or corrupt. */
export function readBestScore(
  storage: StorageLike | null = defaultStorage(),
  key = MAP1_BEST_SCORE_STORAGE_KEY,
): number {
  if (!storage) return 0;
  try {
    const raw = storage.getItem(key);
    if (raw === null || raw.trim() === '') return 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

/** Update the persisted best score if the current score exceeds it. */
export function updateBestScore(
  score: number,
  storage: StorageLike | null = defaultStorage(),
  key = MAP1_BEST_SCORE_STORAGE_KEY,
): BestScoreResult {
  const current = normalizeScore(score);
  const prevBest = readBestScore(storage, key);
  if (current > prevBest) {
    if (storage) {
      try {
        storage.setItem(key, String(current));
      } catch {
        // Ignore storage quota or private browsing errors.
      }
    }
    return { best: current, isNewBest: true };
  }
  return { best: prevBest, isNewBest: false };
}
