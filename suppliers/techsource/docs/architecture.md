# Architecture

The browser entry mounts React in strict mode. The only composition point for the browser service is `src/service.ts`. Components read its cached immutable snapshot through `useSyncExternalStore`. The domain has no React or browser dependency. Tests construct separate service instances.

## State and storage

- The service owns committed state. A new snapshot is published before notifying subscribers. No-op clears preserve snapshot identity. Revision is session-local.
- The browser creates one procurement service. The underlying draft store keeps its commit function private to the domain. The service validates additions, replacements and zone changes before persisting. It derives a frozen quote once per revision. Simulation uses the same calculator without changing state. A refusal returns a reason, while an unchanged value succeeds without notifying.
- The storefront uses addLine for increases and setLineQuantity for absolute quantities or explicit zero removal. It preserves raw input text until domain validation. Delivery zone changes use setDeliveryZone and clearing a draft removes all lines and the zone. The quotation dialog displays pending delivery amounts and unknown replenishment dates explicitly.
- The injected adapter stores only SKU and quantity pairs plus the zone ID under `techsource-quote-draft-v1`. The key versions the format. Do not store contacts, payment details, prices or computed totals.
- Reads are untrusted. Restore accepts the first valid line per SKU after format, positive safe-integer and injected policy checks. Invalid zones become null. Restoration checks the active catalogue, pack rules, bounds and zones. A new session recalculates all prices and availability from current data. Startup does not write back filtered data.
- Storage access is lazy. Missing or blocked storage falls back to the current session. After a failed write, the old persistent draft may still exist on reload. Clearing attempts removal even in fallback mode. Cross-tab coordination and migrations are outside Phase 1.

## Extension rules

Keep product facts in data modules and calculate commercial results in the domain. Validate both customer input and domain calls. Keep transient input separate from committed quantities. Components may present errors, but must not independently compute prices or stock. Use TechSource CSS tokens and the ts- prefix. Keep all dependencies local.

Node tests import .ts files directly. Use erasable syntax and explicit type imports. A production build also type-checks tests, because Node strips types without checking them.

## Procurement modules

The typed field registry in domain/types.ts maps categories to canonical attributes. data/catalog.ts constructs frozen fictional products with explicit SKU assignments. domain/validation.ts checks their structure and references on load. The service accepts an alternative validated catalogue for isolated tests. Treat injected catalogues as immutable for the lifetime of a service.

Search, comparison and compatibility operate on supplied catalogue entries without touching draft state. Pricing and availability validate each line independently. Quotation simulation rejects invalid drafts with RangeError. Callers should surface a validation error and keep the current draft. See catalogue-policy.md for the exact demo rules.

The eight original tests still run alongside the Phase 2 unit and integration suites. No DOM, production service or browser storage is required by the tests.
