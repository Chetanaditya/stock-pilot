import { PRODUCTS } from "../data/catalog.js";
import { DEFAULT_ZONE_ID, DELIVERY_ZONES } from "../data/company.js";
import { availabilityFor } from "./availability.js";
import { PRICING_ENGINE_ID, isValidQuantity, MAX_LINE_QUANTITY } from "./pricing.js";
import { calculateQuote } from "./quotation.js";
import { searchProducts } from "./search.js";
import type {
  DeliveryZoneId,
  EnquiryInput,
  OpResult,
  PersistedDraft,
  Product,
  QuoteLineInput,
  QuoteTotals,
  SavedEnquiry,
  SearchCriteria,
  StorageAdapter,
  WorkspaceState,
} from "./types.js";

export { PRICING_ENGINE_ID };

const DRAFT_STORAGE_KEY = "workspace-quote-draft-v1";

/** In-memory storage: used outside the browser and as a safe fallback. */
export function createMemoryStorage(): StorageAdapter {
  let draft: PersistedDraft | null = null;
  return {
    read: () => (draft === null ? null : structuredClone(draft)),
    write: (next) => {
      draft = structuredClone(next);
    },
    clear: () => {
      draft = null;
    },
  };
}

/** localStorage adapter for the quotation draft only (no personal data). */
export function createBrowserStorage(): StorageAdapter {
  const read = (): PersistedDraft | null => {
    try {
      const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw === null) return null;
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed !== "object" || parsed === null) return null;
      const candidate = parsed as Partial<PersistedDraft>;
      if (!Array.isArray(candidate.lines) || typeof candidate.zoneId !== "string") return null;
      return {
        lines: candidate.lines.filter(
          (line): line is QuoteLineInput =>
            typeof line === "object" &&
            line !== null &&
            typeof (line as QuoteLineInput).productId === "string" &&
            typeof (line as QuoteLineInput).quantity === "number",
        ),
        zoneId: candidate.zoneId as DeliveryZoneId,
        version: typeof candidate.version === "number" ? candidate.version : 0,
      };
    } catch {
      return null;
    }
  };
  return {
    read,
    write: (draft) => {
      try {
        window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
      } catch {
        /* storage unavailable (private mode); draft stays in memory */
      }
    },
    clear: () => {
      try {
        window.localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        /* ignore */
      }
    },
  };
}

export interface ServiceDeps {
  products?: readonly Product[];
  zones?: typeof DELIVERY_ZONES;
  storage?: StorageAdapter;
  now?: () => Date;
}

function cloneProduct(product: Product): Product {
  return {
    ...product,
    specifications: product.specifications.map((s) => ({ ...s })),
    finishes: [...product.finishes],
    tiers: product.tiers.map((t) => ({ ...t })),
    tags: [...product.tags],
  };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^(\+91)?[6-9]\d{9}$/;

function refuse(reason: string, field?: string): { ok: false; reason: string; field?: string } {
  return field === undefined ? { ok: false, reason } : { ok: false, reason, field };
}

function dateLabel(date: Date): string {
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

/**
 * The single stateful facade over the pure domain functions — the future
 * "page object" for agent actions. One instance per module load; the React
 * app and any future site-actions must import this same module instance
 * (see docs/agentification-compatibility.md).
 *
 * Enquiries saved this session are kept in memory only and contain no
 * contact details. Only the quote draft (lines, zone, version) persists.
 */
export function createWorkspaceService(deps: ServiceDeps = {}) {
  const products: Product[] = (deps.products ?? PRODUCTS).map(cloneProduct);
  const productsById = new Map(products.map((p) => [p.id, p]));
  const zones = deps.zones ?? DELIVERY_ZONES;
  const storage = deps.storage ?? createMemoryStorage();
  const now = deps.now ?? (() => new Date());

  let lines: QuoteLineInput[] = [];
  let zoneId: DeliveryZoneId = DEFAULT_ZONE_ID;
  let version = 0;
  let enquiries: SavedEnquiry[] = [];
  const listeners = new Set<() => void>();

  // Restore a previously persisted quote draft (validated against the catalog).
  const persisted = storage.read();
  if (persisted !== null) {
    if (zones.some((z) => z.id === persisted.zoneId)) zoneId = persisted.zoneId;
    version = Number.isInteger(persisted.version) && persisted.version >= 0 ? persisted.version : 0;
    for (const line of persisted.lines) {
      if (productsById.has(line.productId) && isValidQuantity(line.quantity)) {
        lines.push({ productId: line.productId, quantity: line.quantity });
      }
    }
  }

  function zone(): (typeof zones)[number] {
    return zones.find((z) => z.id === zoneId) ?? zones[0];
  }

  function buildSnapshot(): WorkspaceState {
    const totals = calculateQuote(lines, productsById, zone());
    const today = now();
    return {
      products: products.map(cloneProduct),
      lines: totals.lines,
      totals,
      zoneId,
      version,
      todayIso: today.toISOString().slice(0, 10),
      todayLabel: dateLabel(today),
      enquiryCount: enquiries.length,
      latestEnquiry: enquiries.length > 0 ? { ...enquiries[enquiries.length - 1] } : null,
    };
  }

  let snapshot: WorkspaceState = buildSnapshot();

  function commit(persist: boolean): void {
    version += 1;
    snapshot = buildSnapshot();
    if (persist) {
      storage.write({
        lines: lines.map((l) => ({ ...l })),
        zoneId,
        version,
      });
    }
    for (const listener of listeners) listener();
  }

  function findProduct(productId: string): Product | undefined {
    return productsById.get(productId);
  }

  const service = {
    /** Cached snapshot; identity changes only when state changes. */
    getState(): WorkspaceState {
      return snapshot;
    },

    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    search(criteria: SearchCriteria): Product[] {
      return searchProducts(products, criteria).map(cloneProduct);
    },

    getProduct(productId: string): Product | null {
      const product = findProduct(productId);
      return product === undefined ? null : cloneProduct(product);
    },

    availability(productId: string, quantity?: number): OpResult<ReturnType<typeof availabilityFor>> {
      const product = findProduct(productId);
      if (product === undefined) return refuse(`Unknown product "${productId}".`, "productId");
      return { ok: true, data: availabilityFor(product, quantity) };
    },

    addLine(productId: string, quantity: number): OpResult<QuoteTotals> {
      const product = findProduct(productId);
      if (product === undefined) return refuse(`Unknown product "${productId}".`, "productId");
      if (!isValidQuantity(quantity)) {
        return refuse(`Quantity must be a whole number between 1 and ${MAX_LINE_QUANTITY}.`, "quantity");
      }
      const existing = lines.find((l) => l.productId === productId);
      const nextQuantity = (existing?.quantity ?? 0) + quantity;
      if (!isValidQuantity(nextQuantity)) {
        return refuse(
          `Adding ${quantity} would exceed the maximum of ${MAX_LINE_QUANTITY} for ${product.name}. Reduce the quantity or clear the line first.`,
          "quantity",
        );
      }
      if (existing === undefined) lines = [...lines, { productId, quantity }];
      else lines = lines.map((l) => (l.productId === productId ? { productId, quantity: nextQuantity } : l));
      commit(true);
      return { ok: true, data: snapshot.totals };
    },

    /** Sets an exact quantity; 0 removes the line. */
    setLineQuantity(productId: string, quantity: number): OpResult<QuoteTotals> {
      const product = findProduct(productId);
      if (product === undefined) return refuse(`Unknown product "${productId}".`, "productId");
      if (quantity === 0) {
        lines = lines.filter((l) => l.productId !== productId);
        commit(true);
        return { ok: true, data: snapshot.totals };
      }
      if (!isValidQuantity(quantity)) {
        return refuse(`Quantity must be a whole number between 1 and ${MAX_LINE_QUANTITY} (or 0 to remove).`, "quantity");
      }
      const hasLine = lines.some((l) => l.productId === productId);
      lines = hasLine
        ? lines.map((l) => (l.productId === productId ? { productId, quantity } : l))
        : [...lines, { productId, quantity }];
      commit(true);
      return { ok: true, data: snapshot.totals };
    },

    removeLine(productId: string): OpResult<QuoteTotals> {
      lines = lines.filter((l) => l.productId !== productId);
      commit(true);
      return { ok: true, data: snapshot.totals };
    },

    /** Clears the quote draft (lines and persisted draft). Zone is kept. */
    clearDraft(): OpResult<QuoteTotals> {
      lines = [];
      storage.clear();
      commit(false);
      storage.clear();
      return { ok: true, data: snapshot.totals };
    },

    setDeliveryZone(nextZoneId: string): OpResult<QuoteTotals> {
      if (!zones.some((z) => z.id === nextZoneId)) {
        return refuse(`Unknown delivery zone "${nextZoneId}".`, "zoneId");
      }
      zoneId = nextZoneId as DeliveryZoneId;
      commit(true);
      return { ok: true, data: snapshot.totals };
    },

    /**
     * Saves a local enquiry draft for this session only. Nothing is sent
     * anywhere; contact details are validated but never persisted.
     */
    saveEnquiry(input: EnquiryInput): OpResult<SavedEnquiry> {
      const name = input.name.trim();
      if (name.length < 2 || name.length > 80) {
        return refuse("Enter the contact person's full name (2–80 characters).", "name");
      }
      const organisation = input.organisation.trim();
      if (organisation.length < 2 || organisation.length > 120) {
        return refuse("Enter your organisation name (2–120 characters).", "organisation");
      }
      const email = input.email.trim();
      if (email.length > 120 || !EMAIL_RE.test(email)) {
        return refuse("Enter a valid email address.", "email");
      }
      const phone = input.phone.replace(/[\s()-]/g, "");
      if (!PHONE_RE.test(phone)) {
        return refuse("Enter a valid Indian mobile number (10 digits, optionally prefixed with +91).", "phone");
      }
      const city = input.city.trim();
      if (city.length < 2 || city.length > 80) {
        return refuse("Enter your delivery city (2–80 characters).", "city");
      }
      if (input.notes.trim().length > 500) {
        return refuse("Notes must be 500 characters or fewer.", "notes");
      }
      if (lines.length === 0) {
        return refuse("Add at least one product to the quotation before saving an enquiry draft.", "lines");
      }
      const totals = snapshot.totals;
      const stamp = now();
      const reference = `WS-${stamp.toISOString().slice(0, 10).replaceAll("-", "")}-${String(enquiries.length + 1).padStart(3, "0")}`;
      const enquiry: SavedEnquiry = {
        reference,
        savedAtIso: stamp.toISOString(),
        lineCount: totals.lines.length,
        totalQuantity: totals.totalQuantity,
        totalExGstInr: totals.totalExGstInr,
        deliveryZoneLabel: zone().label,
      };
      enquiries = [...enquiries, enquiry];
      commit(false);
      return { ok: true, data: enquiry };
    },
  };

  return service;
}

export type WorkspaceService = ReturnType<typeof createWorkspaceService>;

/**
 * The application singleton. Created with browser storage when available so
 * the persisted quote draft survives reloads; in tests/Node it falls back to
 * memory storage. UI components must use this instance, never their own.
 */
export const workspaceService: WorkspaceService = createWorkspaceService({
  storage: typeof window !== "undefined" ? createBrowserStorage() : createMemoryStorage(),
});
