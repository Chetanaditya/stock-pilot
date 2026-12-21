# TechSource — B2B IT Equipment Supplier (Demonstration, Agentified)

A React + TypeScript + Vite storefront for 50 fictional IT configurations across
nine equipment categories, with an embedded Open Agentic Web assistant
(`techsource_assistant`). Search and filter the catalogue, compare
configurations, check recorded compatibility, and build an INR quotation with
pack-aware quantities and delivery estimates. **Every price, stock quantity
and replenishment estimate is illustrative demonstration data, not a real
supplier offer.** All prices are INR and **exclude GST** (no GST rate is
assumed anywhere). The quotation draft persists in browser storage when
available. The corporate enquiry form validates locally and discards contact
details when closed; it is not an agent action.

This folder (`suppliers/techsource_agentified`) is the agentified **copy**. The
original application in `suppliers/techsource` is untouched by agentification.
Business logic is unchanged and lives in `src/domain/` + `src/data/`.

## Build the agentified bundle

From the repository root, in order:

```sh
cd suppliers/techsource_agentified
npm ci            # once (this copy's own node_modules; original untouched)
npm run build     # strict typecheck + multi-entry Vite build -> dist/
node scripts/assemble.mjs   # copies agent-src public files into dist/
node ../../.opencode/skills/agentify-website/scripts/build_network.mjs dist/techsource_assistant.hocon --manifest dist/agent-manifest.json
```

Then serve the bundle (from the repository root):

```sh
node .opencode/skills/agentify-website/scripts/serve_site.mjs suppliers/techsource_agentified/dist --port 8080
```

Open http://127.0.0.1:8080/ . The assistant boots in the visitor's browser with
their own key (BYOK, no publisher-funded proxy): open **⚙ AI model settings**,
add a key for the default provider (hosted Otari, model `alibaba/qwen3.8-flash`)
or use Connect with Otari/OpenRouter, then **Save and start**. Use a key with a
low spending limit for local checks; afterwards select **Delete setup** in
Advanced settings and close the tab (the tab keeps using the key until closed).
On localhost the runtime also saves setups in a cookie readable by any local
site — prefer a throwaway/low-limit key. Never paste a key into the chat:
keys live only in the visitor's browser storage, never in these files.

Checks:

```sh
node ../../.opencode/skills/agentify-website/scripts/build_network.mjs dist/techsource_assistant.hocon --manifest dist/agent-manifest.json --check
node --test "tests/*.test.mjs"
node ../../.opencode/skills/agentify-website/scripts/check_partner.mjs http://127.0.0.1:8080/techsource_assistant
npm test          # preserved standalone regression suite (39 tests)
npm run lint
```

## Standalone development

`npm run dev` serves the Vite dev server on http://127.0.0.1:5174/ (fixed port).
Note the agent entries (`site-actions.js`, bridge) are produced by the
production multi-entry build; serve `dist/` as above to use the assistant.

## What the assistant can do

One front agent, `techsource_assistant` (no specialists, no partner calls):

- `website_get_techsource_state` (read, local only) — current quotation draft
  with revision, priced lines/totals, selected zone (or null), zone options.
- `website_search_products` (read), `website_get_product_details` (read),
  `website_check_availability` (read) — catalogue search by text/spec values,
  category and in-stock; specifications with ordering terms; stock fulfilment
  including partial/backorder and unknown replenishment (null, never invented).
- `website_compare_products` (read), `website_check_compatibility` (read) —
  spec comparison within one category; recorded compatibility evidence with
  `compatible` / `incompatible` / `unverified` kept distinct.
- `website_calculate_quotation` (read), `website_estimate_delivery` (read) —
  volume-discount pricing and delivery estimates **without** changing the
  draft; pending totals/days are reported as null, never as zero.
- `website_add_to_quote`, `website_set_quote_quantity`,
  `website_set_delivery_zone` (writes, local only) — change the on-page
  quotation draft only when the visitor asks (quantity 0 removes a line);
  they run without a confirmation dialog (known spec gap of the patched
  runtime). Pack/min/max and cumulative maximum rules are enforced by the
  site's own service.

It cannot place purchase orders, take payment, check out, send enquiries
(the page's enquiry form is deliberately not an agent tool), reserve stock,
or calculate GST.

Your messages and the page data the assistant reads go to the LLM provider
**you** choose in AI model settings. The network file (including instructions)
is public.

## Peer bridge (StockPilot)

Other agent sites can run this network in their visitor's browser and get only
the seven bridge reads (`search_products`, `get_product_details`,
`check_availability`, `compare_products`, `check_compatibility`,
`calculate_quotation`, `estimate_delivery`) from `bridge/bridge-actions.js`, in
a hidden frame on this origin, on a fresh memory-backed store — never the
visitor's draft or any contact data, and no writes.

> **Test-only origins:** `callerOrigins` currently lists
> `http://localhost:8080` for local validation only. It is **not** a production
> authorization. Before publishing, replace it with StockPilot's exact deployed
> origin (production allowlist stays closed meanwhile; never `"*"`). The
> manifest's own `allowed_peers` is empty/`closed` because TechSource calls no
> partner sites. Network URL: `<this site's origin>/techsource_assistant`.

## Layout

- `src/domain/`, `src/data/` — unchanged deterministic business logic + demo data.
- `src/agent/actions-shared.ts` — thin wrappers over the domain functions
  (schemas/projections only).
- `src/agent/site-actions.ts`, `src/agent/bridge-actions.ts` — Vite entries
  built in the same Rollup pass as the app, sharing one core chunk so there is
  exactly one `techSourceService` instance (bridge uses a fresh memory-backed
  service and never imports the browser singleton).
- `public/site.js` — assistant mount (template-derived; no irreversible actions).
- `public/runtime/` — official skill runtime, copied unchanged; do not edit.
- `agent-src/` — authored `agent-manifest.json`, `links.json`,
  `techsource_assistant.hocon` (copied to `dist/` by `scripts/assemble.mjs`).
- Generated by `build_network.mjs` — never hand-edit: `dist/techsource_assistant.network.json`,
  `dist/agent-mcp.json`, `dist/.well-known/nsdeploy*.json`,
  `dist/bridge/action-bridge.html`, `dist/bridge/agent-manifest.json`.
- `public/_headers` — Netlify-style CORS/CSP headers for the public files and
  the sandbox worker (the local skill server sends the same headers).
- `tests/contract.test.mjs` — adapted Node contract tests (built entries).

## Limits

Static hosting with the skill's patched runtime; visitor BYOK with a
tool-calling model on a CORS-enabled provider; local demo data only. Peer
calls (when StockPilot calls in) run on the calling visitor's key after their
consent, max 4 per message / 1 per partner, and cost more than the consent
card's estimate.
