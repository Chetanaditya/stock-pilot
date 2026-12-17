# Architecture

The browser entry mounts React in strict mode. The only composition point for the browser service is `src/service.ts`. Components read its cached immutable snapshot through `useSyncExternalStore`. The domain has no React or browser dependency. Tests construct separate service instances.

## State and storage

- The service owns committed state. A new snapshot is published before notifying subscribers. No-op clears preserve snapshot identity. Revision is session-local.
- The Phase 1 service supports inspection and clearing only. There are no item, inventory or price mutations. The preview has no draft editing controls.
- The injected adapter stores only SKU and quantity pairs plus the zone ID under `techsource-quote-draft-v1`. The key versions the format. Do not store contacts, payment details, prices or computed totals.
- Reads are untrusted. Restore accepts the first valid line per SKU after format, positive safe-integer and injected policy checks. Invalid zones become null. The empty application policy rejects every line and zone until an approved catalogue exists. Startup does not write back filtered data.
- Storage access is lazy. Missing or blocked storage falls back to the current session. After a failed write, the old persistent draft may still exist on reload. Clearing attempts removal even in fallback mode. Cross-tab coordination and migrations are outside Phase 1.

## Extension rules

Keep product facts in data modules and calculate commercial results in the domain. Validate both customer input and domain calls. Keep transient input separate from committed quantities. Components may present errors, but must not independently compute prices or stock. Use TechSource CSS tokens and the ts- prefix. Keep all dependencies local.

Node tests import .ts files directly. Use erasable syntax and explicit type imports. A production build also type-checks tests, because Node strips types without checking them.
