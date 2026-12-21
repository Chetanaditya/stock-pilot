# TechSource

Phase 2 includes a fictional 50-SKU catalogue and a framework-independent procurement engine. The unchanged development preview shows the brand and a read-only quotation line count. No storefront ordering controls, external orders, real offers or agent connections are enabled.

## Local development

Use Node.js 24 and npm from this directory. Run `npm ci` to reproduce the locked installation. Run `npm run dev` and open http://127.0.0.1:5174/. The port is fixed to avoid silently changing origins. Stop the server with Ctrl+C.

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Strict checks for source, tests and Vite configuration |
| `npm run lint` | TypeScript, React hooks, fast refresh and domain boundaries |
| `npm test` | Node native tests with erasable TypeScript syntax |
| `npm run build` | Type check, then generate the static preview in dist |
| `npm run preview` | Serve the build on http://127.0.0.1:4174/ |

The root ignore rules cover generated dependencies and build output. No environment variables, API keys or other applications are required.

Read the [architecture](docs/architecture.md), [catalogue scope](docs/catalogue-policy.md) and [future integration constraints](docs/agentification-compatibility.md) before extending this package.
