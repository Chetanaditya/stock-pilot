/**
 * Shared action definitions for the WorkSpace agent (copy-only code).
 *
 * Every execute() below is a thin wrapper: it validates argument shapes
 * against the site's own checks and then calls the EXISTING deterministic
 * functions in src/domain/ (via the service facade). No pricing, search,
 * availability or quotation logic is re-implemented here; this module only
 * projects results into agent-friendly JSON (raw INR numbers plus formatted
 * ₹ strings) and refuses bad input in the site's {ok:false, reason, field}
 * shape.
 */
import { CATEGORIES, PRODUCTS } from "../data/catalog.js";
import { COMPANY, DELIVERY_ZONES, DEMO_NOTICE, GST_NOTICE } from "../data/company.js";
import { availabilityFor } from "../domain/availability.js";
import { formatInr, isValidQuantity, unitPriceInr } from "../domain/pricing.js";
import { calculateQuote } from "../domain/quotation.js";
import { catalogFinishes, categoryLabel } from "../domain/search.js";
import type { WorkspaceService } from "../domain/service.js";
import type {
  DeliveryZone,
  Product,
  QuoteLineInput,
  QuoteTotals,
  SearchCriteria,
} from "../domain/types.js";

export interface ActionDefinition {
  name: string;
  description: string;
  effect: "read" | "write" | "irreversible";
  availability?: string;
  callerOrigins?: string[];
  inputSchema: Record<string, unknown>;
  execute: (args: Record<string, unknown>) => unknown;
}

export interface ActionRegistry {
  register: (definition: ActionDefinition) => void;
}

/**
 * TEST-ONLY bridge caller origins for local validation.
 * These are NOT production authorizations: replace this list with
 * StockPilot's exact deployed origins before publishing, and keep the
 * production allowlist closed until those origins are established.
 * Never use "*" here.
 */
export const TEST_BRIDGE_CALLER_ORIGINS: string[] = ["http://localhost:8080"];

const PRODUCT_IDS = PRODUCTS.map((p) => p.id);
const CATEGORY_IDS: string[] = ["all", ...CATEGORIES.map((c) => c.id)];
const ZONE_IDS = DELIVERY_ZONES.map((z) => z.id);
const FINISHES = catalogFinishes(PRODUCTS);
const PRODUCTS_BY_ID = new Map<string, Product>(PRODUCTS.map((p) => [p.id, p]));

const LINE_ITEMS_SCHEMA = {
  type: "array",
  minItems: 1,
  maxItems: 50,
  items: {
    type: "object",
    additionalProperties: false,
    required: ["productId", "quantity"],
    properties: {
      productId: {
        type: "string",
        enum: PRODUCT_IDS,
        description: "Product SKU from website_search_products or website_get_workspace_state.",
      },
      quantity: {
        type: "integer",
        minimum: 1,
        maximum: 500,
        description: "Whole number of units for this line.",
      },
    },
  },
};

function refuse(reason: string, field?: string): Record<string, unknown> {
  return field === undefined ? { ok: false, reason } : { ok: false, reason, field };
}

function moneyTotals(totals: QuoteTotals): Record<string, unknown> {
  return {
    totalQuantity: totals.totalQuantity,
    grossInr: totals.grossInr,
    gross: formatInr(totals.grossInr),
    bulkDiscountInr: totals.bulkDiscountInr,
    bulkDiscount: formatInr(totals.bulkDiscountInr),
    subtotalInr: totals.subtotalInr,
    subtotalExclGst: formatInr(totals.subtotalInr),
    deliveryFeeInr: totals.deliveryFeeInr,
    deliveryFee: totals.deliveryFree ? "Free" : formatInr(totals.deliveryFeeInr),
    deliveryFree: totals.deliveryFree,
    deliveryMinDays: totals.deliveryMinDays,
    deliveryMaxDays: totals.deliveryMaxDays,
    totalExclGstInr: totals.totalExGstInr,
    totalExclGst: formatInr(totals.totalExGstInr),
  };
}

function projectLine(line: QuoteTotals["lines"][number]): Record<string, unknown> {
  return {
    productId: line.productId,
    name: line.name,
    quantity: line.quantity,
    listUnitPriceInr: line.listUnitPriceInr,
    unitPriceInr: line.unitPriceInr,
    unitPrice: formatInr(line.unitPriceInr),
    appliedTier: line.appliedTier,
    grossInr: line.grossInr,
    discountInr: line.discountInr,
    netInr: line.netInr,
    net: formatInr(line.netInr),
    availability: line.availability,
  };
}

function validateLines(raw: unknown, field: string): QuoteLineInput[] | Record<string, unknown> {
  if (!Array.isArray(raw)) return refuse("lines must be a list of {productId, quantity}.", field);
  const lines: QuoteLineInput[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i] as Partial<QuoteLineInput> | null;
    const productId = item?.productId;
    const quantity = item?.quantity;
    if (typeof productId !== "string" || !PRODUCTS_BY_ID.has(productId)) {
      return refuse(`lines[${i}].productId "${String(productId)}" is not a known WorkSpace SKU.`, field);
    }
    if (typeof quantity !== "number" || !isValidQuantity(quantity)) {
      return refuse(`lines[${i}].quantity must be a whole number between 1 and 500.`, field);
    }
    lines.push({ productId, quantity });
  }
  return lines;
}

function findZone(zoneId: unknown): DeliveryZone | Record<string, unknown> {
  const zone = DELIVERY_ZONES.find((z) => z.id === zoneId);
  return zone ?? refuse(`Unknown delivery zone "${String(zoneId)}".`, "zoneId");
}

function isRefusal(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && (value as { ok?: unknown }).ok === false;
}

export function readActionDefinitions(
  service: WorkspaceService,
  bridgeCallerOrigins?: string[],
): ActionDefinition[] {
  const shared: Pick<ActionDefinition, "availability" | "callerOrigins"> =
    bridgeCallerOrigins === undefined
      ? {}
      : { availability: "bridge", callerOrigins: bridgeCallerOrigins };

  const getWorkspaceState: ActionDefinition = {
    name: "get_workspace_state",
    description:
      "Read today's date, the current quotation draft with version and totals, the delivery zone, company facts and demo/GST notices. Call before answering about the visitor's current quotation, and again in each turn that needs it. Does not list products; use website_search_products for the catalog.",
    effect: "read",
    ...shared,
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => {
      const state = service.getState();
      return {
        todayIso: state.todayIso,
        todayLabel: state.todayLabel,
        version: state.version,
        zoneId: state.zoneId,
        zones: DELIVERY_ZONES.map((z) => ({
          id: z.id,
          label: z.label,
          detail: z.detail,
          baseFeeInr: z.baseFeeInr,
          minDays: z.minDays,
          maxDays: z.maxDays,
          freeDeliveryAboveInr: z.freeDeliveryAboveInr,
        })),
        quote: {
          lines: state.totals.lines.map(projectLine),
          totals: moneyTotals(state.totals),
        },
        enquiryCount: state.enquiryCount,
        latestEnquiry: state.latestEnquiry,
        notices: { demo: DEMO_NOTICE, gst: GST_NOTICE },
        company: { ...COMPANY },
      };
    },
  };

  const searchProducts: ActionDefinition = {
    name: "search_products",
    description:
      "Search the demonstration catalog by text (name, SKU, category, finish, tags, specifications), category, price range and in-stock, with sorting. Call before answering product questions and again in each turn that needs fresh results. Returns summaries only; use website_get_product_details for specifications. Changes nothing.",
    effect: "read",
    ...shared,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        query: { type: "string", maxLength: 200, description: "Search words, e.g. 'mesh chair' or a SKU." },
        categoryId: {
          type: "string",
          enum: CATEGORY_IDS,
          description: "Category id, or 'all'.",
        },
        minPriceInr: { type: "integer", minimum: 0, description: "Minimum list price in INR (excl. GST)." },
        maxPriceInr: { type: "integer", minimum: 0, description: "Maximum list price in INR (excl. GST)." },
        finish: { type: "string", enum: FINISHES, description: "Exact finish name." },
        inStockOnly: { type: "boolean", description: "True to exclude backorder products." },
        sort: {
          type: "string",
          enum: ["featured", "price-asc", "price-desc", "name", "lead-time"],
          description: "Sort order.",
        },
      },
    },
    execute: (args) => {
      const criteria: SearchCriteria = {
        query: typeof args.query === "string" ? args.query : "",
        categoryId:
          typeof args.categoryId === "string" && CATEGORY_IDS.includes(args.categoryId)
            ? (args.categoryId as SearchCriteria["categoryId"])
            : "all",
        minPriceInr: typeof args.minPriceInr === "number" ? args.minPriceInr : null,
        maxPriceInr: typeof args.maxPriceInr === "number" ? args.maxPriceInr : null,
        finish: typeof args.finish === "string" && FINISHES.includes(args.finish) ? args.finish : null,
        inStockOnly: args.inStockOnly === true,
        sort:
          typeof args.sort === "string" &&
          ["featured", "price-asc", "price-desc", "name", "lead-time"].includes(args.sort)
            ? (args.sort as SearchCriteria["sort"])
            : "featured",
      };
      const found = service.search(criteria);
      return {
        count: found.length,
        products: found.map((p) => {
          const availability = availabilityFor(p);
          return {
            id: p.id,
            name: p.name,
            category: categoryLabel(p.categoryId),
            blurb: p.blurb,
            priceInr: p.priceInr,
            price: formatInr(p.priceInr),
            finishes: p.finishes,
            stockLabel: availability.label,
            stockQuantity: p.stockQuantity,
            warehouse: p.warehouse,
            leadTimeDays: p.leadTimeDays,
          };
        }),
      };
    },
  };

  const getProductDetails: ActionDefinition = {
    name: "get_product_details",
    description:
      "Get full specifications, finishes, bulk tiers with unit prices, warranty, warehouse stock and lead time for one product SKU. Call when the visitor asks for specifications or tier pricing. Changes nothing.",
    effect: "read",
    ...shared,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["productId"],
      properties: {
        productId: {
          type: "string",
          enum: PRODUCT_IDS,
          description: "Product SKU from website_search_products.",
        },
      },
    },
    execute: (args) => {
      const product = service.getProduct(String(args.productId));
      if (product === null) return refuse(`Unknown product "${String(args.productId)}".`, "productId");
      return {
        id: product.id,
        name: product.name,
        category: categoryLabel(product.categoryId),
        description: product.description,
        specifications: product.specifications,
        finishes: product.finishes,
        priceInr: product.priceInr,
        price: formatInr(product.priceInr),
        tiers: product.tiers.map((tier) => ({
          minQuantity: tier.minQuantity,
          discountPercent: tier.discountPercent,
          unitPriceInr: unitPriceInr(product, tier.minQuantity),
          unitPrice: formatInr(unitPriceInr(product, tier.minQuantity)),
        })),
        availability: availabilityFor(product),
        stockQuantity: product.stockQuantity,
        warehouse: product.warehouse,
        leadTimeDays: product.leadTimeDays,
        warrantyYears: product.warrantyYears,
        warrantyNote: product.warrantyNote,
        weightKg: product.weightKg,
      };
    },
  };

  const checkAvailability: ActionDefinition = {
    name: "check_availability",
    description:
      "Check demonstration stock status for one SKU, optionally against a quantity (full / partial / backorder fulfilment and lead time). Call when the visitor asks if something is in stock or how many can be supplied. Changes nothing.",
    effect: "read",
    ...shared,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["productId"],
      properties: {
        productId: { type: "string", enum: PRODUCT_IDS, description: "Product SKU." },
        quantity: {
          type: "integer",
          minimum: 1,
          maximum: 500,
          description: "Optional quantity to check fulfilment against.",
        },
      },
    },
    execute: (args) => {
      const quantity = typeof args.quantity === "number" ? args.quantity : undefined;
      return service.availability(String(args.productId), quantity);
    },
  };

  const calculateBulkQuotation: ActionDefinition = {
    name: "calculate_bulk_quotation",
    description:
      "Calculate a bulk quotation (tier discounts, delivery fee and total excluding GST) for given lines and delivery zone WITHOUT changing the visitor's quotation draft. Call when the visitor asks 'what would it cost'. Re-check in the same turn as any related write. GST is excluded and subject to final confirmation; demo prices.",
    effect: "read",
    ...shared,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["lines", "zoneId"],
      properties: {
        lines: { ...LINE_ITEMS_SCHEMA, description: "Products and quantities to price." },
        zoneId: {
          type: "string",
          enum: ZONE_IDS,
          description: "Delivery zone: hyderabad-metro, telangana-neighbouring or rest-of-india.",
        },
      },
    },
    execute: (args) => {
      const zone = findZone(args.zoneId);
      if (isRefusal(zone)) return zone;
      const lines = validateLines(args.lines, "lines");
      if (isRefusal(lines)) return lines;
      const totals = calculateQuote(lines, PRODUCTS_BY_ID, zone);
      return {
        zone: { id: zone.id, label: zone.label },
        lines: totals.lines.map(projectLine),
        totals: moneyTotals(totals),
        gstNote: GST_NOTICE,
        demoNotice: DEMO_NOTICE,
      };
    },
  };

  const estimateDelivery: ActionDefinition = {
    name: "estimate_delivery",
    description:
      "Estimate the delivery fee and timeline for a zone, optionally for given lines (uses the same quotation calculation, including backorder lead times and free-delivery thresholds). Call when the visitor asks about delivery cost or timing. Changes nothing; demo figures excl. GST.",
    effect: "read",
    ...shared,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["zoneId"],
      properties: {
        zoneId: {
          type: "string",
          enum: ZONE_IDS,
          description: "Delivery zone: hyderabad-metro, telangana-neighbouring or rest-of-india.",
        },
        lines: { ...LINE_ITEMS_SCHEMA, description: "Optional products/quantities to base the estimate on." },
      },
    },
    execute: (args) => {
      const zone = findZone(args.zoneId);
      if (isRefusal(zone)) return zone;
      const base = {
        zone: {
          id: zone.id,
          label: zone.label,
          detail: zone.detail,
          baseFeeInr: zone.baseFeeInr,
          minDays: zone.minDays,
          maxDays: zone.maxDays,
          freeDeliveryAboveInr: zone.freeDeliveryAboveInr,
        },
      };
      if (args.lines === undefined) return { ...base, linesProvided: false };
      const lines = validateLines(args.lines, "lines");
      if (isRefusal(lines)) return lines;
      const totals = calculateQuote(lines, PRODUCTS_BY_ID, zone);
      return {
        ...base,
        linesProvided: true,
        deliveryFeeInr: totals.deliveryFeeInr,
        deliveryFee: totals.deliveryFree ? "Free" : formatInr(totals.deliveryFeeInr),
        deliveryFree: totals.deliveryFree,
        deliveryMinDays: totals.deliveryMinDays,
        deliveryMaxDays: totals.deliveryMaxDays,
        subtotalExclGstInr: totals.subtotalInr,
        note: GST_NOTICE,
      };
    },
  };

  const definitions = [searchProducts, getProductDetails, checkAvailability, calculateBulkQuotation, estimateDelivery];
  // The visitor-state read is local-only: a peer/bridge caller must never
  // receive another visitor's draft, version or latest enquiry summary.
  if (bridgeCallerOrigins === undefined) definitions.unshift(getWorkspaceState);
  return definitions;
}

export function writeActionDefinitions(service: WorkspaceService): ActionDefinition[] {
  const writeResult = (result: ReturnType<WorkspaceService["addLine"]>): unknown =>
    result.ok ? { ok: true, version: service.getState().version, totals: moneyTotals(result.data) } : result;

  return [
    {
      name: "add_to_quote",
      description:
        "Add a quantity of one product to the visitor's quotation draft on this page (merges with any existing line; bulk tiers apply automatically). Call only when the visitor asks to add items. Returns the new version and totals, or ok:false with the site's reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["productId", "quantity"],
        properties: {
          productId: { type: "string", enum: PRODUCT_IDS, description: "Product SKU from website_search_products." },
          quantity: { type: "integer", minimum: 1, maximum: 500, description: "Whole number of units to add." },
        },
      },
      execute: (args) => writeResult(service.addLine(String(args.productId), Number(args.quantity))),
    },
    {
      name: "set_quote_quantity",
      description:
        "Set the exact quantity of one quotation line (0 removes the line). Call only when the visitor asks to change quantities. Returns the new version and totals, or ok:false with the site's reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["productId", "quantity"],
        properties: {
          productId: { type: "string", enum: PRODUCT_IDS, description: "Product SKU." },
          quantity: {
            type: "integer",
            minimum: 0,
            maximum: 500,
            description: "Exact quantity for the line; 0 removes it.",
          },
        },
      },
      execute: (args) =>
        writeResult(service.setLineQuantity(String(args.productId), Number(args.quantity))),
    },
    {
      name: "set_delivery_zone",
      description:
        "Set the quotation's delivery region (hyderabad-metro, telangana-neighbouring, rest-of-india), updating delivery fee, estimate and total excl. GST. Call only when the visitor asks to change delivery region. Returns the new version and totals.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["zoneId"],
        properties: {
          zoneId: { type: "string", enum: ZONE_IDS, description: "Delivery zone id." },
        },
      },
      execute: (args) => writeResult(service.setDeliveryZone(String(args.zoneId))),
    },
  ];
}

export function registerLocalActions(actions: ActionRegistry, service: WorkspaceService): void {
  for (const definition of readActionDefinitions(service)) actions.register(definition);
  for (const definition of writeActionDefinitions(service)) actions.register(definition);
}

export function registerBridgeActions(
  actions: ActionRegistry,
  service: WorkspaceService,
  callerOrigins: string[],
): void {
  for (const definition of readActionDefinitions(service, callerOrigins)) actions.register(definition);
}
