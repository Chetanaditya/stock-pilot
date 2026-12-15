# WorkSpace — Office Furniture Supplier (Demonstration, Agentified)

A React + TypeScript + Vite storefront for an office furniture supplier based in
Hyderabad, Telangana, with an embedded Open Agentic Web assistant
(`workspace_assistant`). **Every price, stock quantity, lead time, delivery fee
and offer term is illustrative demonstration data, not a real supplier offer.**
All prices are INR and **exclude GST** (subject to final confirmation; no GST
rate is assumed anywhere).

This folder (`suppliers/workspace_agentified`) is the agentified **copy**. The
original application in `suppliers/workspace` is untouched by agentification.
Business logic is unchanged and lives in `src/domain/` + `src/data/`.

## Build the agentified bundle

From the repository root, in order:

```sh
cd suppliers/workspace_agentified
npm ci            # once (this copy's own node_modules; original untouched)
npm run build     # multi-entry Vite build -> dist/
node scripts/assemble.mjs   # copies agent-src public files into dist/
node ../../.opencode/skills/agentify-website/scripts/build_network.mjs dist/workspace_assistant.hocon --manifest dist/agent-manifest.json
```

Then serve the bundle (from the repository root):

```sh
node .opencode/skills/agentify-website/scripts/serve_site.mjs suppliers/workspace_agentified/dist --port 8080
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
node ../../.opencode/skills/agentify-website/scripts/build_network.mjs dist/workspace_assistant.hocon --manifest dist/agent-manifest.json --check
node --test "tests/*.test.mjs"
node ../../.opencode/skills/agentify-website/scripts/check_partner.mjs http://127.0.0.1:8080/workspace_assistant
```

## What the assistant can do

One front agent, `workspace_assistant` (no specialists, no partner calls):

- `website_get_workspace_state` (read) — today, version, current quotation
  draft + totals, delivery zone options, company/demo/GST notices.
- `website_search_products` (read), `website_get_product_details` (read),
  `website_check_availability` (read) — catalog search (incl. SKU/category/
  price/finish/stock filters), specifications + bulk tiers, stock fulfilment.
- `website_calculate_bulk_quotation` (read) and `website_estimate_delivery`
  (read) — tier pricing totals and delivery estimates without changing the
  draft; all amounts excl. GST.
- `website_add_to_quote`, `website_set_quote_quantity`,
  `website_set_delivery_zone` (writes) — change the on-page quotation draft
  only when the visitor asks; they run without a confirmation dialog (known
  spec gap of the patched runtime).

It cannot place purchase orders, take payment, send enquiries (the website's
local enquiry draft is deliberately not an agent tool in v1), or calculate GST.

Your messages and the page data the assistant reads go to the LLM provider
**you** choose in AI model settings. The network file (including instructions)
is public.

## Peer bridge (StockPilot)

Other agent sites can run this network in their visitor's browser and get only
the five bridge reads (`search_products`, `get_product_details`,
`check_availability`, `calculate_bulk_quotation`, `estimate_delivery`) from
`bridge/bridge-actions.js`, in a hidden frame on this origin, on a fresh
store — never the visitor's draft or any contact data, and no writes.

> **Test-only origins:** `callerOrigins` currently lists
> `http://localhost:8080` for local validation only. It is **not** a production
> authorization. Before publishing, replace it with StockPilot's exact
> deployed origins (production allowlist stays closed meanwhile; never `"*"`).
> The manifest's own `allowed_peers` is empty/`closed` because WorkSpace calls
> no partner sites. Network URL: `<this site's origin>/workspace_assistant`.

## Layout

- `src/domain/`, `src/data/` — unchanged deterministic business logic + demo data.
- `src/agent/actions-shared.ts` — thin wrappers over the domain functions
  (schemas/projections only).
- `src/agent/site-actions.ts`, `src/agent/bridge-actions.ts` — Vite entries
  built in the same Rollup pass as the app, sharing one core chunk so there is
  exactly one `workspaceService` instance (see `docs/agentification-compatibility.md`).
- `public/site.js` — assistant mount (template-derived; no irreversible actions).
- `public/runtime/` — official skill runtime, copied unchanged; do not edit.
- `agent-src/` — authored `agent-manifest.json`, `links.json`,
  `workspace_assistant.hocon` (copied to `dist/` by `scripts/assemble.mjs`).
- Generated by `build_network.mjs` — never hand-edit: `dist/workspace_assistant.network.json`,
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
