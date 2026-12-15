import { CATEGORIES } from "../data/catalog.js";
import { isOutOfStock } from "./availability.js";
import type { Product, SearchCriteria } from "./types.js";

export function categoryLabel(categoryId: Product["categoryId"]): string {
  return CATEGORIES.find((c) => c.id === categoryId)?.label ?? categoryId;
}

function haystack(product: Product): string {
  const specs = product.specifications.map((s) => `${s.label} ${s.value}`).join(" ");
  return [
    product.id,
    product.name,
    categoryLabel(product.categoryId),
    product.blurb,
    product.description,
    product.finishes.join(" "),
    product.tags.join(" "),
    specs,
  ]
    .join(" ")
    .toLowerCase();
}

/**
 * Pure catalog search: every query token must match (AND semantics) against
 * name, SKU, category, finishes, tags and specification text. Price filters
 * and sorting use the list price. Changes nothing.
 */
export function searchProducts(products: readonly Product[], criteria: SearchCriteria): Product[] {
  const tokens = criteria.query.toLowerCase().split(/\s+/).filter(Boolean);

  const result = products.filter((product) => {
    if (criteria.categoryId !== "all" && product.categoryId !== criteria.categoryId) return false;
    if (criteria.minPriceInr !== null && product.priceInr < criteria.minPriceInr) return false;
    if (criteria.maxPriceInr !== null && product.priceInr > criteria.maxPriceInr) return false;
    if (criteria.finish !== null && !product.finishes.includes(criteria.finish)) return false;
    if (criteria.inStockOnly && isOutOfStock(product)) return false;
    if (tokens.length > 0) {
      const hay = haystack(product);
      if (!tokens.every((token) => hay.includes(token))) return false;
    }
    return true;
  });

  switch (criteria.sort) {
    case "price-asc":
      return result.sort((a, b) => a.priceInr - b.priceInr || a.name.localeCompare(b.name));
    case "price-desc":
      return result.sort((a, b) => b.priceInr - a.priceInr || a.name.localeCompare(b.name));
    case "name":
      return result.sort((a, b) => a.name.localeCompare(b.name));
    case "lead-time":
      return result.sort(
        (a, b) => a.leadTimeDays - b.leadTimeDays || a.name.localeCompare(b.name),
      );
    case "featured":
    default:
      return result;
  }
}

/** All finishes present in the catalog, sorted, for filter choices. */
export function catalogFinishes(products: readonly Product[]): string[] {
  const finishes = new Set<string>();
  for (const product of products) {
    for (const finish of product.finishes) finishes.add(finish);
  }
  return [...finishes].sort((a, b) => a.localeCompare(b));
}
