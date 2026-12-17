import type { Availability, Fulfilment, Product } from "./types.js";

export const LOW_STOCK_THRESHOLD = 9;

const LABELS: Record<Availability["status"], string> = {
  "in-stock": "In stock",
  "low-stock": "Low stock",
  backorder: "On backorder",
};

/** Availability of a product, optionally against a requested quantity. */
export function availabilityFor(product: Product, quantity?: number): Availability {
  const stock = product.stockQuantity;
  const status: Availability["status"] =
    stock <= 0 ? "backorder" : stock <= LOW_STOCK_THRESHOLD ? "low-stock" : "in-stock";

  let fulfilment: Fulfilment = "full";
  if (quantity !== undefined) {
    if (stock <= 0 || quantity > stock * 2) {
      fulfilment = "backorder";
    } else if (quantity > stock) {
      fulfilment = "partial";
    }
  }

  // With a requested quantity, the label reflects fulfilment of that quantity;
  // without one it stays the product-level stock status.
  const label =
    quantity !== undefined && fulfilment === "partial"
      ? "Partially in stock"
      : quantity !== undefined && fulfilment === "backorder"
        ? "On backorder"
        : LABELS[status];

  return {
    status,
    label,
    availableQuantity: Math.max(0, stock),
    fulfilment,
    leadTimeDays: fulfilment === "full" ? 0 : product.leadTimeDays,
  };
}

export function isOutOfStock(product: Product): boolean {
  return product.stockQuantity <= 0;
}
