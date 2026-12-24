# SupplyHub Assistant

This independent copy starts at the standalone 9316b12 checkpoint. It uses the official project runtime unmodified. Run commands from suppliers/supplyhub_agentified with Node 24 and npm 12.

## Build and check

```sh
npm ci
npm run lint
npm test
npm run build:agent
npm run integrity
npm run test:agent
node ../../.opencode/skills/agentify-website/scripts/serve_site.mjs dist --port 8093
```

In another shell in the same directory, use the official checker.

```sh
node ../../.opencode/skills/agentify-website/scripts/check_partner.mjs http://127.0.0.1:8093/supplyhub_assistant
```

Open http://127.0.0.1:8093/ and select Ask SupplyHub. The visitor can configure an account under AI model settings. The default router is hosted Otari and the default model is alibaba/qwen3.8-flash. The visitor funds calls. Provider availability and CORS support are external dependencies. Never commit credentials or paste a key into chat. Local development runtimes may share BYOK cookies across ports on the same hostname. Avoid unrelated local servers, use an isolated browser profile and a low-limit test key, delete the setup afterwards and close the tab.

The production command runs strict TypeScript and Vite, assembly, official network generation and --check. Vite preserves the stable site-actions.js export and shares the storefront service chunk with it. The assistant script mounts separately after the React entry. A missing assistant must not disable manual procurement. Source files under agent-src control public metadata and instructions. Only the official generator writes discovery, network JSON and bridge files. Integrity compares the runtime, all images and the inherited tests byte-for-byte. No test fixtures are shipped in dist.

## Scope

One front agent named supplyhub_assistant uses website_ prefixed actions. Its model receives explicit tool results. Storefront data is fictional and all prices are in INR excluding GST. Check examples in the manifest, including the purchase refusal. Keep contact information out of chat.

| Local action | Operation and effect |
| --- | --- |
| search_products | search and facets with bounded pagination, read |
| get_product_details | details and tiers, read |
| check_availability | checkAvailability, read |
| convert_quantities | convert, read |
| calculate_bulk_pricing | calculateLinePrice, read |
| estimate_consumption | estimateConsumption with monthly activity inputs, read |
| calculate_quotation | calculateQuotation from explicit lines, read |
| estimate_delivery | calculateQuotation with a zone, read |
| get_quotation | getSnapshot and getQuotation, committed local data only |
| add_to_quote | add packs after confirmation |
| set_quote_quantity | update an existing line after confirmation |
| remove_quote_line | remove one line after confirmation |
| set_delivery_zone | setDeliveryZone or unset after confirmation |
| add_consumption_recommendation | estimateConsumption and add the validated recommendation after confirmation |

All five reversible local changes use the runtime irreversible effect because ordinary writes do not show a dialog. Read the draft first, preview against a memory copy and confirm one change at a time. The adapter binds approval to the exact request, consumes it once and rechecks revision and terms before committing. On an uncertain outcome inspect the draft before any further action. Clear, enquiry fields, automatic form discovery, checkout and payments are excluded. Browser storage is optimistic across tabs. Actual changes may remain memory-only when persistence fails.

## Isolation and hosting

The network imports no partners. Its peer policy is closed. The official generated action bridge has no module. No outside caller receives any site tool or draft. The first eight read definitions are isolated from the browser singleton through dependency injection. Only after separate authorization could a bridge register public reads on a fresh in-memory service with reviewed origins. Never expose the local registry or contact form.

The static bundle is designed for a domain root. Discovery is public through agent-manifest.json, agent-mcp.json and both .well-known JSON files. There is no public MCP server. public/_headers supplies public metadata CORS rules and a sandbox worker policy that blocks connections and nested workers. Public file readability confers no action permission. The network URL is the deployment origin followed by /supplyhub_assistant. No production hostname, listing, deployment or live provider check is configured here.

Programmatic contracts exercise built modules using the official registry, scripted model and dialog stand-ins. They do not establish interactive accessibility, genuine provider responses or independent browser acceptance.
