# Future agentification compatibility — shared-core investigation

Status: investigated and established **before** the full UI was built, as requested.
No Open Agentic Web runtime, manifest, agent network, bridge, or LLM integration
exists in this application yet. This note records only the contract the current
code already satisfies, and what must still be spiked inside the future
agentified copy (`suppliers/workspace_agentified`).

## Problem

The official `agentify-website` runtime loads unbundled ES modules by stable
URL: the page script, `site-actions.js`, and (in a caller's hidden frame on this
origin) `bridge/bridge-actions.js`. Vite, by contrast, bundles TypeScript/TSX
into hashed chunks. If the React app and a future `site-actions.js` each bundle
their own copy of the service module, the browser creates **two module
instances with separate state** — the agent would increment a quote the page
never sees, violating the skill's one-page-object rule
(`references/site_actions.md`: import the page script by the same URL, no
`?v=` query; never create a second copy).

## Options considered

| Option | Single instance? | Logic duplication? | Verdict |
|---|---|---|---|
| A. Core in plain JS served verbatim from `public/`, imported by URL from both the bundle and future actions | Yes (same URL) | No | Viable fallback, but forces the core out of TypeScript and Vite import-from-`public/` is discouraged |
| B. Core as TypeScript modules; in the agentified copy, build `site-actions` (and bridge) as **additional Vite entries in the same build** so Rollup emits one shared core chunk imported by both the app entry and the actions entry | Yes, if both entries import the shared chunk at the same URL (module cache is keyed by URL; a later import returns the same instance) | No — one TypeScript source | **Chosen** |
| C. Actions module calls a service object the React app exposes on `window` | Yes | No | Rejected: hidden global state, harder to test, undefined behaviour if the app hasn't mounted, and the bridge frame has no page at all |
| D. Duplicate simplified logic in `site-actions.js` / `bridge-actions.js` | No (state diverges) | Yes | Rejected outright — user requirement |

## Chosen approach (B), and the contract already implemented

1. All business logic lives in framework-free TypeScript under `src/domain/`
   (pricing, availability, search, quotation) plus immutable seed data under
   `src/data/`. Nothing in `src/domain/` or `src/data/` imports React or touches
   the DOM.
2. One stateful facade, `createWorkspaceService()` in `src/domain/service.ts`,
   is the future "page object": `getState()` returns a cached plain-JSON
   snapshot (copies, never live objects), mutations validate-first and return
   `{ok:false, reason, field}` refusals, a `version` counter increments on
   every change, and a subscription hook lets React re-render via
   `useSyncExternalStore`. The app entry point exports a single singleton
   instance; UI components import that module path only.
3. Persistence is an injected adapter (`localStorage` in the browser, memory
   elsewhere), so the same service code runs in Node tests and in a future
   bridge frame without a page. Only the quote draft (lines + delivery zone) is
   persisted; personal enquiry details are never written to storage.
4. Pure read/computation functions (search, details, availability, bulk-quote
   calculation) are stateless and operate on the catalog data, so a bridge
   frame can create a fresh service instance and still return correct public
   facts. Visitor-specific state (the live quote draft) is never shared through
   the bridge — per the skill, bridge reads run on a fresh store.

## What must still be verified inside the agentified copy (Phase 2 spike)

- Configure the copy's `vite.config.ts` with multi-entry build (app +
  `site-actions` entry with a stable, unhashed entry name; bridge entry
  likewise) and confirm via the built output that there is exactly **one**
  shared core chunk and that the app bundle and actions entry import it at the
  same URL. Confirm in a browser that an agent-driven quote change is visible
  on the page (this is the real single-instance test).
- Confirm `build_network.mjs` accepts the resulting layout (it checks the
  manifest, generated `bridge/` files, and tool names — not the bundling).
- If multi-entry sharing fails, fall back to Option A (stable-URL plain-JS
  core) without changing any `src/domain/` logic.
- Rejected-for-now note: a network file built with toolbox agents requires the
  current skill `runtime/` in every calling site; older runtimes fail with
  "Duplicate website tool".

## Verification performed in this application

- `npm run build` and `npm run lint` succeed. The domain/service module graph
  is imported only through `src/domain/service.ts` (single module path),
  never re-implemented in components.
- Post-build chunk check: the current single-entry build emits exactly one
  JS chunk (`dist/assets/index-*.js`), and a core-only property name
  (`freeDeliveryAboveInr`) occurs only in that chunk — there is no second
  copy of the core in the shipped bundle. (The exported
  `PRICING_ENGINE_ID` marker is tree-shaken from the app bundle because the
  UI does not import it; it exists for the future agentified build.)
- The domain layer was also compiled standalone with `tsc` and exercised
  under Node with a memory storage adapter: tier boundaries, search,
  availability, delivery zones, draft persistence/restore, clear-draft, and
  enquiry validation/save all passed hand-computed expectations.
- The multi-entry single-instance behaviour in Option B remains to be
  spiked **in the agentified copy**, per the checklist above — it cannot be
  fully proven from this single-entry application build.

## Phase 2 spike outcome (agentified copy)

Option B **passed**. The copy builds app + `site-actions` + `bridge-actions`
in one Rollup pass; all three import the same shared core chunk at the same
URL, and a headless-browser load shows the React catalog and the composed
runtime chat in one document. One real issue was found and fixed in the copy
only: Rollup tree-shook the entries' `registerActions` exports away until
`preserveEntrySignatures: 'strict'` was set at the `rollupOptions` level.
The bridge entry imports the same chunk from its own frame document, giving
it the intended fresh instance (memory storage, public reads only).
