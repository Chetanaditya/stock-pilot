import type { PriceTier, Product } from "./types.js";

/** Appears in exactly one built chunk in dev/prod; used by the shared-core chunk check. */
export const PRICING_ENGINE_ID = "workspace-pricing-engine-v1";

export const MAX_LINE_QUANTITY = 500;
export const MIN_LINE_QUANTITY = 1;

export function isValidQuantity(quantity: number): boolean {
  return (
    Number.isInteger(quantity) &&
    quantity >= MIN_LINE_QUANTITY &&
    quantity <= MAX_LINE_QUANTITY
  );
}

/**
 * Strictly parse a quantity input field as a plain (unsigned) integer.
 * Returns the exact integer value (which may be 0 or out of range, for the
 * caller/service to handle) or null for empty, fractional, signed,
 * scientific-notation or otherwise malformed text. Never truncates.
 */
export function parseQuantityInput(text: string): number | null {
  const trimmed = text.trim();
  if (!/^[0-9]+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

/** The tier with the largest `minQuantity` that is <= quantity, or null. */
export function applicableTier(product: Product, quantity: number): PriceTier | null {
  let best: PriceTier | null = null;
  for (const tier of product.tiers) {
    if (quantity >= tier.minQuantity && (best === null || tier.minQuantity > best.minQuantity)) {
      best = tier;
    }
  }
  return best;
}

export function roundInr(amount: number): number {
  return Math.round(amount);
}

/** Unit price in INR after the applicable bulk tier. Precondition: quantity >= 1. */
export function unitPriceInr(product: Product, quantity: number): number {
  const tier = applicableTier(product, quantity);
  const discount = tier === null ? 0 : tier.discountPercent;
  return roundInr(product.priceInr * (1 - discount / 100));
}

export interface LinePrice {
  listUnitPriceInr: number;
  appliedTier: PriceTier | null;
  unitPriceInr: number;
  grossInr: number;
  discountInr: number;
  netInr: number;
}

/** Price one line. Precondition: quantity is a valid integer >= 1. */
export function priceLine(product: Product, quantity: number): LinePrice {
  const tier = applicableTier(product, quantity);
  const unit = unitPriceInr(product, quantity);
  const gross = product.priceInr * quantity;
  const net = unit * quantity;
  return {
    listUnitPriceInr: product.priceInr,
    appliedTier: tier,
    unitPriceInr: unit,
    grossInr: gross,
    discountInr: gross - net,
    netInr: net,
  };
}

/** Indian-format INR, e.g. ₹1,14,999. */
export function formatInr(amountInr: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amountInr);
}
