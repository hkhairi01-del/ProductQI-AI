import type { NormalisedProduct, ProductScore } from "./types";

/**
 * Deterministic product score — formula version "v1".
 *
 * Computed ONLY from fetched fields. A component whose inputs were not
 * returned by the source is null (never defaulted or invented), the
 * total is the weighted mean of the available components with weights
 * renormalised, and `confidence` is the share of total weight backed
 * by real fields. If no component can be computed, total is null and
 * confidence is 0.
 *
 * Components (each 0-100):
 * - demand (weight 0.35): log-scaled sales/demand signals, averaged over
 *   whichever are present:
 *     orders     -> 100 * log10(1+orders)     / log10(1+10000)
 *     favorites  -> 100 * log10(1+favorites)  / log10(1+5000)
 *     reviewCount-> 100 * log10(1+reviewCount)/ log10(1+5000)
 *   (AliExpress orders = 30-day sales volume; Etsy favorites =
 *   num_favorers. eBay returns neither, so its demand is null.)
 * - competition (weight 0.25): from the search's competing-listing count
 *     100 * (1 - log10(1+count) / log10(1+100000)), floored at 0.
 *   0 listings -> 100, ~100 -> 60, ~10k -> 20, >=100k -> 0.
 * - margin (weight 0.25): only when BOTH a retail price and a supplier
 *   price exist in the same currency:
 *     clamp((price - supplierPrice) / price * 100, 0, 100).
 *   Single-source products normally lack one side, so margin is null
 *   until a retail and supplier price are paired.
 * - quality (weight 0.15): first available of
 *     rating (0-5) -> rating/5*100, shrunk toward 50 when reviewCount
 *       is small: 50 + (score-50) * min(1, log10(1+reviewCount)/3)
 *     evaluateRatePercent (AliExpress evaluate_rate when it is a %)
 *     sellerFeedbackPercent (eBay seller feedbackPercentage — seller
 *       quality, not product quality; labelled as such in the payload)
 *
 * This is a transparent heuristic over real signals, not a prediction
 * of sales or profit. The UI must present it as a score with its
 * confidence, not as measured market performance.
 */

export const SCORE_FORMULA_VERSION = "v1";

const WEIGHTS = { demand: 0.35, competition: 0.25, margin: 0.25, quality: 0.15 } as const;

function clamp100(n: number): number {
  return Math.max(0, Math.min(100, n));
}

function logScale(value: number, saturation: number): number {
  if (value <= 0) return 0;
  return clamp100((100 * Math.log10(1 + value)) / Math.log10(1 + saturation));
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

type ScoreInputs = Pick<
  NormalisedProduct,
  | "price"
  | "supplierPrice"
  | "rating"
  | "reviewCount"
  | "orders"
  | "competitionCount"
  | "favorites"
  | "evaluateRatePercent"
  | "sellerFeedbackPercent"
>;

export function scoreProduct(p: ScoreInputs): ProductScore {
  // demand
  const demandSignals: number[] = [];
  if (p.orders != null) demandSignals.push(logScale(p.orders, 10_000));
  if (p.favorites != null) demandSignals.push(logScale(p.favorites, 5_000));
  if (p.reviewCount != null) demandSignals.push(logScale(p.reviewCount, 5_000));
  const demand = demandSignals.length
    ? round2(demandSignals.reduce((a, b) => a + b, 0) / demandSignals.length)
    : null;

  // competition
  const competition =
    p.competitionCount != null
      ? round2(clamp100(100 * (1 - Math.log10(1 + Math.max(0, p.competitionCount)) / Math.log10(1 + 100_000))))
      : null;

  // margin
  let margin: number | null = null;
  if (
    p.price != null &&
    p.supplierPrice != null &&
    p.price.currency === p.supplierPrice.currency &&
    p.price.amount > 0 &&
    p.supplierPrice.amount >= 0
  ) {
    margin = round2(clamp100(((p.price.amount - p.supplierPrice.amount) / p.price.amount) * 100));
  }

  // quality
  let quality: number | null = null;
  if (p.rating != null && p.rating >= 0 && p.rating <= 5) {
    const base = (p.rating / 5) * 100;
    quality =
      p.reviewCount != null
        ? round2(50 + (base - 50) * Math.min(1, Math.log10(1 + Math.max(0, p.reviewCount)) / 3))
        : round2(base);
  } else if (p.evaluateRatePercent != null) {
    quality = round2(clamp100(p.evaluateRatePercent));
  } else if (p.sellerFeedbackPercent != null) {
    quality = round2(clamp100(p.sellerFeedbackPercent));
  }

  const breakdown = { demand, competition, margin, quality };
  let weighted = 0;
  let weightUsed = 0;
  (Object.keys(WEIGHTS) as (keyof typeof WEIGHTS)[]).forEach((k) => {
    const v = breakdown[k];
    if (v != null) {
      weighted += v * WEIGHTS[k];
      weightUsed += WEIGHTS[k];
    }
  });

  return {
    total: weightUsed > 0 ? round2(weighted / weightUsed) : null,
    confidence: round2(weightUsed),
    breakdown,
    formulaVersion: SCORE_FORMULA_VERSION,
  };
}
