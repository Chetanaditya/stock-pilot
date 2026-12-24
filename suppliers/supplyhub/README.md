# SupplyHub

Independent fictional office supplies demonstration. The React storefront supports catalogue search, technical filters, product details, adding packs and viewing a draft summary. All monetary amounts are INR excluding GST. Stock is illustrative. No purchases, reservations, transmissions or automatic replenishment occur.

## Local development

Use Node 24.x and npm 12 in this directory. Install from the isolated lockfile with `npm ci`. Run `npm run dev` for the shell, `npm test` for native Node TypeScript tests, `npm run lint` for ESLint and `npm run build` for strict TypeScript checks and Vite output in dist. Use `npm run preview` only after building. Tests are included in tsconfig and live outside the future Agentify tests path.

## Architecture

- src/data/catalog.ts owns 48 products and demonstration fixtures. Frozen product objects include pack sizes, physical attributes, case conversions, stock, restock delays and consumption rates.
- src/domain/service.ts exports createService. Use one browser instance and subscribe through useSyncExternalStore. Read snapshots by reference until notified. Use a fresh in-memory instance for isolated calculations and tests.
- The service exposes search, facets, details, convert, calculateLinePrice, checkAvailability, estimateConsumption, calculateQuotation, getQuotation, quantityField and validateEnquiry. Search uses case-insensitive AND tokens across SKU, category, name and attributes. Exact filter values come from facets. Stock filtering means at least one available pack. Sort prices by base pack price with SKU tie-breaking.
- add, update, remove, clear and setDeliveryZone require the expected revision as their last argument. Check ok before reading data. A refusal supplies code and reason. Mutations include revision and changed. Use quantityField with raw text and the revision captured when editing began. Render its error inline. Never substitute a default quantity on invalid input.
- Enquiry validation requires a nonempty quote, zone, contact and organization names, and a syntactically valid email. Optional phone accepts 7–15 digits and a leading plus. Notes are limited to 2,000 characters. Keep form values transient. A valid result only confirms local validation.

See [commercial policy](docs/business-rules.md) and [demand assumptions](docs/consumption-assumptions.md).

## Draft recovery and limitations

Browser storage uses stockpilot.supplyhub.quotation.v1. Only schemaVersion 1, catalogueVersion sh-v1, revision, zoneId and unique SKU/quantityPacks lines are saved. Prices and availability are recomputed. Removal is explicit. Clear resets lines and zone while preserving revision history. Only successful material changes increment revision, including zone changes. A no-op never writes.

Malformed, incompatible or duplicate-line drafts are left untouched. An invalid snapshot starts an empty in-memory session. Read/write failures switch to memory-only operation. Observe snapshot.persistence for invalid, unavailable, memory or conflict states. Unsaved changes are lost on reload. When an external change is detected before saving, edits are blocked until reload. Storage comparison is optimistic. Browser localStorage does not guarantee atomic compare-and-set across tabs. There is no live multi-tab subscription, cloud sync or automatic migration.

## Future integration

After independent acceptance, inventory capabilities and seek separate approval before making a sibling agentified copy. Keep the original and official runtime intact. Wrap service operations in schema-validated adapters. Use the page singleton only for local interactions. Never send form data, saved drafts or browser credentials to a partner. Potential public reads include catalogue, conversions, demonstration availability, pricing, demand scenarios and stateless quotes with explicit arguments. Use fresh memory instances and explicit caller authorization. No assistant, bridge, permissions, hosting configuration or orchestrator is included.

## Catalogue assets and scope

The 55 WebP assets in public/images were generated for SupplyHub. Each SH-prefixed file corresponds to its SKU. The six category codes identify group photographs and hero.webp is the editorial still life. These synthetic images show representative samples. Use the text specifications for counts, sizes and weights. Product photography was generated in category sheets, separated and encoded locally. No external image hosts are used.

Manrope and Inter variable fonts are bundled from Fontsource packages. See the accompanying font licenses in public/licenses. Header navigation wraps to accommodate additional destinations.

## Procurement workflows

Open Consumption planner to change the product, demand assumptions and usable inventory. Recommendations are incremental. Review the resulting line quantity and confirm before adding packs. The planner shows a standalone estimate and, for an existing line, the combined price after applying the new volume tier.

Quotation edits remain provisional until Update. A revision change while editing requires Reset and review. Remove is explicit. Clearing all lines and the zone requires confirmation. Select a delivery zone to calculate freight and the complete-order estimate. A known price can coexist with unknown delivery timing.

Corporate enquiry checks the current quotation and form locally. It requires a zone and no pending edits. Contact inputs are transient, discarded on closing the dialog and never submitted to an external service. No purchase, reservation or scheduled replenishment occurs.
