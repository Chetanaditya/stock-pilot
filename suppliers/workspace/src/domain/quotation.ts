import { availabilityFor } from "./availability.js";
import { priceLine } from "./pricing.js";
import type {
  DeliveryZone,
  PricedLine,
  Product,
  QuoteLineInput,
  QuoteTotals,
} from "./types.js";

/**
 * Price a complete quote. Pure and stateless: safe to run on a fresh service
 * instance (e.g. a future bridge frame) with the same catalog.
 *
 * All amounts are INR excluding GST. GST is subject to final confirmation
 * and is never assumed here.
 *
 * Delivery estimate: the lower bound is the zone minimum; the upper bound is
 * the later of the zone maximum and the longest lead time among lines that
 * cannot be fulfilled fully from stock.
 */
export function calculateQuote(
  lines: readonly QuoteLineInput[],
  productsById: ReadonlyMap<string, Product>,
  zone: DeliveryZone,
): QuoteTotals {
  const pricedLines: PricedLine[] = [];
  let totalQuantity = 0;
  let grossInr = 0;
  let subtotalInr = 0;
  let longestBackorderLeadDays = 0;

  for (const line of lines) {
    const product = productsById.get(line.productId);
    if (product === undefined || line.quantity < 1) continue;
    const price = priceLine(product, line.quantity);
    const availability = availabilityFor(product, line.quantity);
    if (availability.leadTimeDays > longestBackorderLeadDays) {
      longestBackorderLeadDays = availability.leadTimeDays;
    }
    pricedLines.push({
      productId: product.id,
      name: product.name,
      quantity: line.quantity,
      listUnitPriceInr: price.listUnitPriceInr,
      appliedTier: price.appliedTier,
      unitPriceInr: price.unitPriceInr,
      grossInr: price.grossInr,
      discountInr: price.discountInr,
      netInr: price.netInr,
      availability,
    });
    totalQuantity += line.quantity;
    grossInr += price.grossInr;
    subtotalInr += price.netInr;
  }

  const isEmpty = pricedLines.length === 0;
  const deliveryFree =
    zone.freeDeliveryAboveInr !== null && subtotalInr >= zone.freeDeliveryAboveInr;
  const deliveryFeeInr = isEmpty || deliveryFree ? 0 : zone.baseFeeInr;

  return {
    lines: pricedLines,
    totalQuantity,
    grossInr,
    bulkDiscountInr: grossInr - subtotalInr,
    subtotalInr,
    deliveryFeeInr,
    deliveryFree,
    totalExGstInr: subtotalInr + deliveryFeeInr,
    deliveryMinDays: zone.minDays,
    deliveryMaxDays: Math.max(zone.maxDays, longestBackorderLeadDays),
  };
}
