import type { Money, Product } from '@/types';

/** True only for an explicitly returned finite number. Null/undefined/NaN = missing. */
export function isPresentNumber(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Rating of 0 is treated as missing (sources use it as a placeholder). */
export function isPresentRating(value: number | null | undefined): value is number {
  return isPresentNumber(value) && value > 0;
}

export const SOURCE_LABELS: Record<string, string> = {
  aliexpress: 'AliExpress',
  ebay: 'eBay',
  etsy: 'Etsy',
  tiktok: 'TikTok',
};

export const SOURCE_COLORS: Record<string, string> = {
  aliexpress: '#E62831',
  ebay: '#0064D2',
  etsy: '#F1641E',
  tiktok: '#010101',
};

export function sourceLabel(source: string | null | undefined): string {
  if (!source) return '';
  return SOURCE_LABELS[source.toLowerCase()] ?? source;
}

export function formatMoney(money: Money | null | undefined): string | null {
  if (!money || !isPresentNumber(money.amount)) return null;
  const currency = (money.currency || '').trim().toUpperCase();
  if (currency) {
    try {
      return new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency,
        maximumFractionDigits: 2,
      }).format(money.amount);
    } catch {
      return `${money.amount.toFixed(2)} ${currency}`;
    }
  }
  return money.amount.toFixed(2);
}

export function formatCount(value: number | null | undefined): string | null {
  if (!isPresentNumber(value)) return null;
  try {
    return new Intl.NumberFormat(undefined, {
      notation: Math.abs(value) >= 10000 ? 'compact' : 'standard',
      maximumFractionDigits: 1,
    }).format(value);
  } catch {
    return String(value);
  }
}

/** Localised date (and time when available) for a fetchedAt timestamp. */
export function formatFetchedAt(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  try {
    return date.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return iso.slice(0, 10);
  }
}

/**
 * Gross margin % computed only when both fetched prices exist in the same
 * currency. This is arithmetic on fetched fields (before fees/shipping),
 * not a fetched or modelled figure.
 */
export function grossMarginPct(product: Pick<Product, 'price' | 'supplierPrice'>): number | null {
  const { price, supplierPrice } = product;
  if (!price || !supplierPrice) return null;
  if (!isPresentNumber(price.amount) || !isPresentNumber(supplierPrice.amount)) return null;
  if (price.amount <= 0) return null;
  if ((price.currency || '').toUpperCase() !== (supplierPrice.currency || '').toUpperCase()) {
    return null;
  }
  return ((price.amount - supplierPrice.amount) / price.amount) * 100;
}

/** Confidence may arrive as 0–1 or 0–100; display as a whole percent. */
export function formatConfidence(confidence: number | null | undefined): string | null {
  if (!isPresentNumber(confidence)) return null;
  const pct = confidence <= 1 ? confidence * 100 : confidence;
  return `${Math.round(Math.min(100, Math.max(0, pct)))}%`;
}
