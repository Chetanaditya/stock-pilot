# WorkSpace — Office Furniture Supplier (Demonstration)

A React + TypeScript + Vite storefront for an office furniture supplier based in
Hyderabad, Telangana. **Every price, stock quantity, lead time, delivery fee and
offer term in this application is illustrative demonstration data, not a real
supplier offer.** All prices are in INR and **exclude GST**; GST is subject to
final confirmation on quotation and no GST rate is assumed anywhere in the code.

## Run / build / lint

From this folder (`suppliers/workspace`):

```sh
npm run dev      # Vite dev server
npm run build    # tsc -b && vite build
npm run lint     # eslint .
npm run preview  # preview the production build
```

## What the application does

- Browses a seeded catalog of 22 products across six categories (desks,
  ergonomic chairs, workstations, storage, meeting tables, acoustic products).
- Search, category/finish/price filters, in-stock toggle and sorting.
- Product details: specifications, finishes, bulk pricing tiers, indicative
  stock and lead time, warranty (demo terms).
- A quotation draft with automatic per-line bulk discounts, delivery estimate
  for three regions (Hyderabad Metro; Telangana & neighbouring states; Rest of
  India), and totals **excluding GST**.
- The quotation draft persists in `localStorage` on this device (clear-draft
  option included). No personal information is stored.
- An enquiry form that validates thoroughly and saves a **local enquiry draft
  for the browser session only**. Nothing is sent to any supplier; no enquiry
  or order is ever placed from this page.

## Architecture (agentification-ready)

Business logic is framework-independent TypeScript with no React or DOM
dependencies, so the same deterministic functions can later be reused — without
duplication — by the UI, future `site-actions`, and a future bridge:

- `src/domain/types.ts` — shared types (products, tiers, zones, quote results).
- `src/domain/pricing.ts` — bulk tier pricing and INR formatting.
- `src/domain/availability.ts` — stock status and fulfilment.
- `src/domain/search.ts` — text search, filters and sorting over the catalog.
- `src/domain/quotation.ts` — pure quote calculation (totals, delivery estimate).
- `src/domain/service.ts` — the single stateful facade ("page object"):
  versioned plain-JSON state snapshots, validate-first operations returning
  `{ ok: false, reason, field }`, subscription for React, and an injected
  storage adapter (localStorage in the browser, memory elsewhere).
- `src/data/catalog.ts`, `src/data/company.ts` — seeded demonstration data;
  the single source for product facts and delivery regions.
- `src/components/` — React UI only; components call service operations and
  render service state, never re-implement business rules.

The investigation into sharing this exact module graph between the Vite bundle
and future Open Agentic Web runtime entries (without creating separate service
instances) is recorded in `docs/agentification-compatibility.md`. Agentification
itself (runtime, manifest, network, bridge, LLM) is intentionally **not**
implemented in this application yet.

## Notes on prototype scope

- No backend, accounts, payments or real order submission exist.
- Saved enquiries live only in page memory for the session and contain no
  contact details; the persisted quotation draft contains only product IDs,
  quantities, delivery zone and version.
- Delivery fees/timelines and the free-delivery thresholds are demo figures.
