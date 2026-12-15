/**
 * Framework-independent domain types for WorkSpace.
 *
 * Nothing in `src/domain/` or `src/data/` imports React or touches the DOM,
 * so the same modules can later be wrapped by the official agent
 * site-actions and bridge actions without duplicating logic.
 * See docs/agentification-compatibility.md.
 */

export type CategoryId =
  | "desks"
  | "chairs"
  | "workstations"
  | "storage"
  | "meeting"
  | "acoustic";

export interface Category {
  id: CategoryId;
  label: string;
  description: string;
}

export interface PriceTier {
  /** Minimum quantity (inclusive) at which this tier applies. */
  minQuantity: number;
  /** Percentage discount off the list price for the whole line. */
  discountPercent: number;
}

export interface Specification {
  label: string;
  value: string;
}

export interface Product {
  /** Stable SKU, also used as the quote-line key. */
  id: string;
  name: string;
  categoryId: CategoryId;
  blurb: string;
  description: string;
  specifications: Specification[];
  finishes: string[];
  /** List price in whole INR, excluding GST (demonstration data). */
  priceInr: number;
  tiers: PriceTier[];
  stockQuantity: number;
  warehouse: string;
  leadTimeDays: number;
  warrantyYears: number;
  warrantyNote: string;
  weightKg: number;
  tags: string[];
}

export type AvailabilityStatus = "in-stock" | "low-stock" | "backorder";

export type Fulfilment = "full" | "partial" | "backorder";

export interface Availability {
  status: AvailabilityStatus;
  label: string;
  availableQuantity: number;
  fulfilment: Fulfilment;
  leadTimeDays: number;
}

export type DeliveryZoneId =
  | "hyderabad-metro"
  | "telangana-neighbouring"
  | "rest-of-india";

export interface DeliveryZone {
  id: DeliveryZoneId;
  label: string;
  detail: string;
  baseFeeInr: number;
  minDays: number;
  maxDays: number;
  /** Net subtotal (INR, excl. GST) at or above which delivery is free, or null. */
  freeDeliveryAboveInr: number | null;
}

export interface QuoteLineInput {
  productId: string;
  quantity: number;
}

export interface PricedLine {
  productId: string;
  name: string;
  quantity: number;
  listUnitPriceInr: number;
  appliedTier: PriceTier | null;
  unitPriceInr: number;
  grossInr: number;
  discountInr: number;
  netInr: number;
  availability: Availability;
}

export interface QuoteTotals {
  lines: PricedLine[];
  totalQuantity: number;
  /** Sum of list-price line totals, before bulk discounts. */
  grossInr: number;
  bulkDiscountInr: number;
  /** After bulk discounts, before delivery. Excludes GST. */
  subtotalInr: number;
  deliveryFeeInr: number;
  deliveryFree: boolean;
  /** Grand total excluding GST. */
  totalExGstInr: number;
  deliveryMinDays: number;
  deliveryMaxDays: number;
}

export type SortId = "featured" | "price-asc" | "price-desc" | "name" | "lead-time";

export interface SearchCriteria {
  query: string;
  categoryId: CategoryId | "all";
  minPriceInr: number | null;
  maxPriceInr: number | null;
  finish: string | null;
  inStockOnly: boolean;
  sort: SortId;
}

export interface EnquiryInput {
  name: string;
  organisation: string;
  email: string;
  phone: string;
  city: string;
  notes: string;
}

/**
 * A locally saved enquiry summary. Deliberately contains no contact details:
 * personal information is never persisted by the quotation draft storage.
 */
export interface SavedEnquiry {
  reference: string;
  savedAtIso: string;
  lineCount: number;
  totalQuantity: number;
  totalExGstInr: number;
  deliveryZoneLabel: string;
}

export type OpResult<T> =
  | { ok: true; data: T }
  | { ok: false; reason: string; field?: string };

export interface PersistedDraft {
  lines: QuoteLineInput[];
  zoneId: DeliveryZoneId;
  version: number;
}

export interface StorageAdapter {
  read(): PersistedDraft | null;
  write(draft: PersistedDraft): void;
  clear(): void;
}

export interface WorkspaceState {
  products: Product[];
  lines: PricedLine[];
  totals: QuoteTotals;
  zoneId: DeliveryZoneId;
  version: number;
  todayIso: string;
  todayLabel: string;
  enquiryCount: number;
  latestEnquiry: SavedEnquiry | null;
}
