/**
 * Shared action definitions for the TechSource agent (agentified copy only).
 *
 * Every execute() below is a thin wrapper: it validates argument shapes
 * against the site's own checks and then calls the EXISTING deterministic
 * functions in src/domain/ (via the service facade). No pricing, search,
 * availability, compatibility or quotation logic is re-implemented here; this
 * module only projects results into agent-friendly JSON (integer paise plus
 * formatted INR strings) and refuses bad input in the site's
 * {ok:false, reason, field} shape without changing anything.
 *
 * The pure domain functions priceLine / availabilityFor / compareProducts /
 * calculateQuote throw RangeError on invalid input, so wrappers always
 * pre-validate with quantityError / catalogue checks and return a refusal
 * instead of throwing (a throw is reported to the agent as "unknown").
 */
import { catalogue } from '../data/catalog.ts'
import { categories, type CategoryId } from '../data/categories.ts'
import { freeDeliveryFromPaise, zones } from '../data/delivery.ts'
import { availabilityFor } from '../domain/availability.ts'
import { checkCompatibility } from '../domain/compatibility.ts'
import { compareProducts, searchProducts, type SearchCriteria } from '../domain/search.ts'
import type { createProcurementService, OperationResult } from '../domain/service.ts'
import { fields, type DraftLine, type Product, type Sku } from '../domain/types.ts'
import { parseQuantityInput, quantityError } from '../domain/validation.ts'
import { categoryNames, fieldLabel, money, specValue } from '../presentation.ts'

export type TechSourceProcurementService = ReturnType<typeof createProcurementService>
type Quote = ReturnType<TechSourceProcurementService['calculateQuote']>
type QuoteLine = Quote['lines'][number]

export interface ActionDefinition {
  name: string
  description: string
  effect: 'read' | 'write' | 'irreversible'
  availability?: string
  callerOrigins?: string[]
  inputSchema: Record<string, unknown>
  execute: (args: Record<string, unknown>) => unknown
}

export interface ActionRegistry {
  register: (definition: ActionDefinition) => void
}

/**
 * TEST-ONLY bridge caller origins for local validation.
 * These are NOT production authorizations: replace this list with
 * StockPilot's exact deployed origin(s) before publishing, and keep the
 * production allowlist closed until that origin is established.
 * Never use "*" here.
 */
export const TEST_BRIDGE_CALLER_ORIGINS: string[] = ['http://localhost:8080']

const NOTE =
  'Demonstration quotation in INR excluding GST. GST is not included in any total; no GST rate is assumed. Pending values are null (not zero) until a delivery zone and replenishment data make them calculable.'

const SKU_ENUM = catalogue.map(p => p.sku)
const CATEGORY_ENUM: string[] = [...categories]
const ZONE_ENUM = zones.map(z => z.id)
const PRODUCTS_BY_SKU = new Map<Sku, Product>(catalogue.map(p => [p.sku, p]))

const LINES_SCHEMA = {
  type: 'array',
  minItems: 1,
  maxItems: 50,
  items: {
    type: 'object',
    additionalProperties: false,
    required: ['sku', 'quantity'],
    properties: {
      sku: {
        type: 'string',
        enum: SKU_ENUM,
        description: 'Product SKU from website_search_products or website_get_techsource_state.',
      },
      quantity: {
        type: 'integer',
        minimum: 1,
        maximum: 1000,
        description: 'Whole units for this line; must satisfy the product pack/min/max rules.',
      },
    },
  },
}

function refuse(reason: string, field?: string): Record<string, unknown> {
  return field === undefined ? { ok: false, reason } : { ok: false, reason, field }
}

function isRefusal(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && (value as { ok?: unknown }).ok === false
}

function knownProduct(raw: unknown): Product | null {
  return typeof raw === 'string' ? PRODUCTS_BY_SKU.get(raw as Sku) ?? null : null
}

/** Validate absolute quotation lines against the site's own rules. Never mutates. */
function validateLines(raw: unknown, field: string): DraftLine[] | Record<string, unknown> {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 50) {
    return refuse('lines must be a list of 1 to 50 {sku, quantity} items.', field)
  }
  const lines: DraftLine[] = []
  const seen = new Set<string>()
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i] as Partial<DraftLine> | null
    const product = knownProduct(item?.sku)
    if (product === null) {
      return refuse(`lines[${i}].sku "${String(item?.sku)}" is not a known TechSource SKU.`, field)
    }
    if (typeof item?.quantity !== 'number' || parseQuantityInput(item.quantity) === null) {
      return refuse(`lines[${i}].quantity must be a whole number.`, field)
    }
    const error = quantityError(product.terms, item.quantity)
    if (error !== null) return refuse(`lines[${i}]: ${error}`, field)
    if (seen.has(product.sku)) return refuse(`lines[${i}] duplicates sku ${product.sku}.`, field)
    seen.add(product.sku)
    lines.push({ sku: product.sku, quantity: item.quantity })
  }
  return lines
}

function validateZoneId(raw: unknown, field: string): string | Record<string, unknown> {
  const zone = zones.find(z => z.id === raw)
  return zone === undefined ? refuse(`Unknown delivery zone "${String(raw)}".`, field) : zone.id
}

function projectAvailability(a: ReturnType<typeof availabilityFor>): Record<string, unknown> {
  return {
    fulfilment: a.fulfilment,
    now: a.now,
    remaining: a.remaining,
    replenishmentDays: a.replenishmentDays,
  }
}

function projectQuoteLine(line: QuoteLine): Record<string, unknown> {
  const product = PRODUCTS_BY_SKU.get(line.sku)
  return {
    sku: line.sku,
    name: product?.name ?? line.sku,
    model: product?.model ?? null,
    quantity: line.quantity,
    listPaise: line.listPaise,
    discountBps: line.discountBps,
    discountPercent: line.discountBps / 100,
    discountPaise: line.discountPaise,
    netPaise: line.netPaise,
    net: money(line.netPaise),
    availability: projectAvailability(line.availability),
  }
}

function projectTotals(quote: Quote): Record<string, unknown> {
  return {
    listPaise: quote.listPaise,
    list: money(quote.listPaise),
    discountPaise: quote.discountPaise,
    discount: money(quote.discountPaise),
    subtotalPaise: quote.subtotalPaise,
    subtotal: money(quote.subtotalPaise),
    deliveryPaise: quote.deliveryPaise,
    delivery: quote.deliveryPaise === null ? null : money(quote.deliveryPaise),
    totalExGstPaise: quote.totalExGstPaise,
    totalExGst: quote.totalExGstPaise === null ? null : money(quote.totalExGstPaise),
    deliveryDays: quote.deliveryDays,
  }
}

function projectQuote(quote: Quote): Record<string, unknown> {
  return { lines: quote.lines.map(projectQuoteLine), totals: projectTotals(quote) }
}

export function readActionDefinitions(
  service: TechSourceProcurementService,
  bridgeCallerOrigins?: string[],
): ActionDefinition[] {
  const shared: Pick<ActionDefinition, 'availability' | 'callerOrigins'> =
    bridgeCallerOrigins === undefined
      ? {}
      : { availability: 'bridge', callerOrigins: bridgeCallerOrigins }

  const getTechSourceState: ActionDefinition = {
    name: 'get_techsource_state',
    description:
      "Read the visitor's current quotation draft with its revision, priced lines and totals, the selected delivery zone (or null when none is selected), and the available zones. Call before answering about the visitor's current quotation, and again in each turn that needs it. Does not list products; use website_search_products for the catalog.",
    effect: 'read',
    ...shared,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    execute: () => {
      const snap = service.getSnapshot()
      const { draft, quote } = snap
      return {
        revision: snap.revision,
        zoneId: draft.zoneId,
        zones: zones.map(z => ({
          id: z.id,
          feePaise: z.feePaise,
          fee: money(z.feePaise),
          transitDays: z.transitDays,
        })),
        freeDeliveryFromPaise,
        freeDeliveryFrom: money(freeDeliveryFromPaise),
        lines: draft.lines.map(l => ({ sku: l.sku, quantity: l.quantity })),
        quote: projectQuote(quote),
        note: NOTE,
      }
    },
  }

  const searchProductsAction: ActionDefinition = {
    name: 'search_products',
    description:
      'Search the demonstration catalog by text (name, SKU, model, brand, part number, specifications and units such as 16gb or 1920x1080), category, and in-stock. Call before answering product questions and again in each turn that needs fresh results. Returns summaries only; use website_get_product_details for specifications. Changes nothing.',
    effect: 'read',
    ...shared,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        query: { type: 'string', maxLength: 200, description: "Search words, e.g. '16gb laptop' or a SKU." },
        category: { type: 'string', enum: CATEGORY_ENUM, description: 'Category id.' },
        inStockOnly: { type: 'boolean', description: 'True to exclude products with no units on hand.' },
      },
    },
    execute: (args) => {
      const query = typeof args.query === 'string' ? args.query : ''
      const inStockOnly = args.inStockOnly === true
      const category =
        typeof args.category === 'string' && categories.includes(args.category as CategoryId)
          ? (args.category as CategoryId)
          : null
      const criteria: SearchCriteria =
        category === null ? { query, inStockOnly } : { query, inStockOnly, category }
      const found = searchProducts(catalogue, criteria)
      return {
        count: found.length,
        products: found.map(p => ({
          sku: p.sku,
          name: p.name,
          brand: p.brand,
          model: p.model,
          manufacturerPartNumber: p.manufacturerPartNumber,
          category: categoryNames[p.category],
          unitPaise: p.terms.unitPaise,
          price: money(p.terms.unitPaise),
          terms: { minimum: p.terms.minimum, pack: p.terms.pack, maximum: p.terms.maximum },
          onHand: p.inventory.onHand,
          replenishmentDays: p.inventory.replenishmentDays,
          inStock: p.inventory.onHand > 0,
        })),
      }
    },
  }

  const getProductDetails: ActionDefinition = {
    name: 'get_product_details',
    description:
      'Get full specifications with units, commercial terms (list price, minimum, pack size, maximum), inventory, warranty and explicitly qualified hosts for one product SKU. Call when the visitor asks for specifications or ordering constraints. Changes nothing.',
    effect: 'read',
    ...shared,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['sku'],
      properties: {
        sku: {
          type: 'string',
          enum: SKU_ENUM,
          description: 'Product SKU from website_search_products.',
        },
      },
    },
    execute: (args) => {
      const product = knownProduct(args.sku)
      if (product === null) return refuse(`Unknown product "${String(args.sku)}".`, 'sku')
      return {
        sku: product.sku,
        name: product.name,
        brand: product.brand,
        model: product.model,
        manufacturerPartNumber: product.manufacturerPartNumber,
        category: categoryNames[product.category],
        specs: Object.entries(product.specs).map(([key, value]) => {
          const unit = Reflect.get(fields[product.category], key) as string
          return {
            key,
            label: fieldLabel(key),
            value,
            unit: unit === 'text' || unit === 'count' ? '' : unit,
            display: specValue(product.category, key, value as string | number),
          }
        }),
        terms: {
          unitPaise: product.terms.unitPaise,
          price: money(product.terms.unitPaise),
          minimum: product.terms.minimum,
          pack: product.terms.pack,
          maximum: product.terms.maximum,
        },
        inventory: {
          onHand: product.inventory.onHand,
          replenishmentDays: product.inventory.replenishmentDays,
        },
        warranty: { months: product.warranty.months, coverage: product.warranty.coverage },
        qualifiedHosts: [...(product.qualifiedHosts ?? [])],
      }
    },
  }

  const checkAvailability: ActionDefinition = {
    name: 'check_availability',
    description:
      'Check demonstration stock fulfilment for one SKU against a quantity: units available now, units backordered, and replenishment days (null means unknown, never zero). Defaults to the product minimum quantity. Call when the visitor asks if something is in stock or how many can be supplied. Changes nothing.',
    effect: 'read',
    ...shared,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['sku'],
      properties: {
        sku: { type: 'string', enum: SKU_ENUM, description: 'Product SKU.' },
        quantity: {
          type: 'integer',
          minimum: 1,
          maximum: 1000,
          description: 'Optional quantity to check fulfilment against; must satisfy pack/min/max rules.',
        },
      },
    },
    execute: (args) => {
      const product = knownProduct(args.sku)
      if (product === null) return refuse(`Unknown product "${String(args.sku)}".`, 'sku')
      const quantity = args.quantity === undefined ? product.terms.minimum : args.quantity
      if (typeof quantity !== 'number' || parseQuantityInput(quantity) === null) {
        return refuse('quantity must be a whole number.', 'quantity')
      }
      const error = quantityError(product.terms, quantity)
      if (error !== null) return refuse(error, 'quantity')
      return { sku: product.sku, quantity, ...projectAvailability(availabilityFor(product, quantity)) }
    },
  }

  const compareProductsAction: ActionDefinition = {
    name: 'compare_products',
    description:
      'Compare specifications side by side for 2 to 4 distinct products from ONE category, in the order given. Call when the visitor asks to compare configurations. Changes nothing.',
    effect: 'read',
    ...shared,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['skus'],
      properties: {
        skus: {
          type: 'array',
          minItems: 2,
          maxItems: 4,
          items: { type: 'string', enum: SKU_ENUM },
          description: 'Distinct product SKUs from one category, in display order.',
        },
      },
    },
    execute: (args) => {
      if (!Array.isArray(args.skus) || args.skus.length < 2 || args.skus.length > 4) {
        return refuse('skus must list 2 to 4 distinct products from one category.', 'skus')
      }
      const products: Product[] = []
      for (let i = 0; i < args.skus.length; i += 1) {
        const product = knownProduct(args.skus[i])
        if (product === null) return refuse(`skus[${i}] "${String(args.skus[i])}" is not a known TechSource SKU.`, 'skus')
        products.push(product)
      }
      if (new Set(products.map(p => p.sku)).size !== products.length) {
        return refuse('Choose distinct products from one category.', 'skus')
      }
      if (products.some(p => p.category !== products[0]!.category)) {
        return refuse('Choose distinct products from one category.', 'skus')
      }
      const comparison = compareProducts(products)
      return {
        skus: comparison.skus,
        rows: comparison.rows.map(row => ({
          key: row.key,
          label: fieldLabel(row.key),
          unit: row.unit,
          values: row.values,
        })),
      }
    },
  }

  const checkCompatibilityAction: ActionDefinition = {
    name: 'check_compatibility',
    description:
      'Check recorded demo compatibility evidence between an accessory/component and a host product (or a computer and a monitor): status is compatible (explicit qualification), incompatible (direct video mismatch), or unverified (no recorded evidence — a matching connector alone does not confirm operation). Never report unverified as compatible. Call before recommending combinations. Changes nothing.',
    effect: 'read',
    ...shared,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['productSku', 'hostSku'],
      properties: {
        productSku: { type: 'string', enum: SKU_ENUM, description: 'Accessory, component, dock or computer SKU.' },
        hostSku: { type: 'string', enum: SKU_ENUM, description: 'Host computer or monitor SKU to check against.' },
      },
    },
    execute: (args) => {
      const product = knownProduct(args.productSku)
      if (product === null) return refuse(`Unknown product "${String(args.productSku)}".`, 'productSku')
      const host = knownProduct(args.hostSku)
      if (host === null) return refuse(`Unknown product "${String(args.hostSku)}".`, 'hostSku')
      if (product.sku === host.sku) return refuse('Choose two different products.', 'hostSku')
      const result = checkCompatibility(product, host)
      return { productSku: product.sku, hostSku: host.sku, status: result.status, reason: result.reason }
    },
  }

  const calculateQuotation: ActionDefinition = {
    name: 'calculate_quotation',
    description:
      "Calculate a quotation (volume discounts, delivery fee and total excluding GST) for given lines and optional delivery zone WITHOUT changing the visitor's quotation draft. All amounts are integer paise (plus formatted strings) in INR excluding GST; deliveryPaise, totalExGstPaise and deliveryDays are null while pending (no zone, or unknown replenishment) — never report a pending total as zero. Call when the visitor asks 'what would it cost'. Re-check in the same turn as any related write. Changes nothing.",
    effect: 'read',
    ...shared,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['lines'],
      properties: {
        lines: { ...LINES_SCHEMA, description: 'Products and absolute quantities to price.' },
        zoneId: {
          type: 'string',
          enum: ZONE_ENUM,
          description: 'Optional delivery zone: metro, regional or national. Omit for pending totals.',
        },
      },
    },
    execute: (args) => {
      let zoneId: string | null = null
      if (args.zoneId !== undefined && args.zoneId !== null) {
        const zone = validateZoneId(args.zoneId, 'zoneId')
        if (isRefusal(zone)) return zone
        zoneId = zone
      }
      const lines = validateLines(args.lines, 'lines')
      if (isRefusal(lines)) return lines
      const quote = service.calculateQuote({ lines, zoneId })
      return { zoneId, ...projectQuote(quote), note: NOTE }
    },
  }

  const estimateDelivery: ActionDefinition = {
    name: 'estimate_delivery',
    description:
      'Estimate delivery for a zone: fee and transit days, optionally for given lines (uses the same quotation calculation, including replenishment waits and the free-delivery threshold). deliveryDays is null when replenishment is unknown; deliveryPaise is null only as part of a pending total. Changes nothing; demo figures excl. GST.',
    effect: 'read',
    ...shared,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['zoneId'],
      properties: {
        zoneId: {
          type: 'string',
          enum: ZONE_ENUM,
          description: 'Delivery zone: metro, regional or national.',
        },
        lines: { ...LINES_SCHEMA, description: 'Optional products/quantities to base the estimate on.' },
      },
    },
    execute: (args) => {
      const zone = validateZoneId(args.zoneId, 'zoneId')
      if (isRefusal(zone)) return zone
      const zoneDef = zones.find(z => z.id === zone)!
      const base = {
        zoneId: zoneDef.id,
        feePaise: zoneDef.feePaise,
        fee: money(zoneDef.feePaise),
        transitDays: zoneDef.transitDays,
        freeDeliveryFromPaise,
        freeDeliveryFrom: money(freeDeliveryFromPaise),
      }
      if (args.lines === undefined) return { ...base, linesProvided: false }
      const lines = validateLines(args.lines, 'lines')
      if (isRefusal(lines)) return lines
      const quote = service.calculateQuote({ lines, zoneId: zoneDef.id })
      return {
        ...base,
        linesProvided: true,
        deliveryPaise: quote.deliveryPaise,
        delivery: quote.deliveryPaise === null ? null : money(quote.deliveryPaise),
        deliveryFree: quote.lines.length > 0 && quote.subtotalPaise >= freeDeliveryFromPaise,
        deliveryDays: quote.deliveryDays,
        subtotalPaise: quote.subtotalPaise,
        note: NOTE,
      }
    },
  }

  const definitions = [
    searchProductsAction,
    getProductDetails,
    checkAvailability,
    compareProductsAction,
    checkCompatibilityAction,
    calculateQuotation,
    estimateDelivery,
  ]
  // The visitor-state read is local-only: a peer/bridge caller must never
  // receive another visitor's draft or revision.
  if (bridgeCallerOrigins === undefined) definitions.unshift(getTechSourceState)
  return definitions
}

export function writeActionDefinitions(service: TechSourceProcurementService): ActionDefinition[] {
  const writeResult = (result: OperationResult, field: string): unknown => {
    if (!result.ok) return { ok: false, reason: result.reason, field }
    const snap = service.getSnapshot()
    return {
      ok: true,
      revision: snap.revision,
      zoneId: snap.draft.zoneId,
      quote: projectQuote(snap.quote),
      note: NOTE,
    }
  }

  const quantityArg = (args: Record<string, unknown>): number | Record<string, unknown> =>
    typeof args.quantity === 'number'
      ? args.quantity
      : refuse('quantity must be a whole number.', 'quantity')

  return [
    {
      name: 'add_to_quote',
      description:
        "Add a quantity of one product to the visitor's quotation draft on this page (merges with any existing line; pack/min/max and cumulative maximum rules apply). Call only when the visitor asks to add items. Returns the new revision and priced quote, or ok:false with the site's reason and nothing changed.",
      effect: 'write',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['sku', 'quantity'],
        properties: {
          sku: { type: 'string', enum: SKU_ENUM, description: 'Product SKU from website_search_products.' },
          quantity: { type: 'integer', minimum: 1, maximum: 1000, description: 'Whole number of units to add.' },
        },
      },
      execute: (args) => {
        if (knownProduct(args.sku) === null) return refuse(`Unknown product "${String(args.sku)}".`, 'sku')
        const quantity = quantityArg(args)
        if (isRefusal(quantity)) return quantity
        return writeResult(service.addLine(args.sku as Sku, quantity), 'quantity')
      },
    },
    {
      name: 'set_quote_quantity',
      description:
        'Set the exact quantity of one quotation line (0 removes the line). Pack/min/max rules apply to nonzero quantities. Call only when the visitor asks to change quantities. Returns the new revision and priced quote, or ok:false with the site\'s reason and nothing changed.',
      effect: 'write',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['sku', 'quantity'],
        properties: {
          sku: { type: 'string', enum: SKU_ENUM, description: 'Product SKU.' },
          quantity: {
            type: 'integer',
            minimum: 0,
            maximum: 1000,
            description: 'Exact quantity for the line; 0 removes it.',
          },
        },
      },
      execute: (args) => {
        if (knownProduct(args.sku) === null) return refuse(`Unknown product "${String(args.sku)}".`, 'sku')
        const quantity = quantityArg(args)
        if (isRefusal(quantity)) return quantity
        return writeResult(service.setLineQuantity(args.sku as Sku, quantity), 'quantity')
      },
    },
    {
      name: 'set_delivery_zone',
      description:
        "Set the quotation's delivery region (metro, regional or national), updating the delivery fee, estimate and total excl. GST. Call only when the visitor asks to change the delivery region. Returns the new revision and priced quote.",
      effect: 'write',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['zoneId'],
        properties: {
          zoneId: { type: 'string', enum: ZONE_ENUM, description: 'Delivery zone id.' },
        },
      },
      execute: (args) => writeResult(service.setDeliveryZone(String(args.zoneId)), 'zoneId'),
    },
  ]
}

export function registerLocalActions(actions: ActionRegistry, service: TechSourceProcurementService): void {
  for (const definition of readActionDefinitions(service)) actions.register(definition)
  for (const definition of writeActionDefinitions(service)) actions.register(definition)
}

export function registerBridgeActions(
  actions: ActionRegistry,
  service: TechSourceProcurementService,
  callerOrigins: string[],
): void {
  for (const definition of readActionDefinitions(service, callerOrigins)) actions.register(definition)
}
