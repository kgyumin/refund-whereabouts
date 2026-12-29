# Partner hub — three fictional desks on their own origin

This folder holds the three partner agentic websites that the shopper's desk asks for their own facts:

| Folder | Site | Role | Network URL (under the hub origin) |
| --- | --- | --- | --- |
| `modo/` | MODO Running | Fictional merchant | `/modo/refund_desk` |
| `hanbit/` | HANBIT Pay | Fictional acquirer (PG) | `/hanbit/acquirer_desk` |
| `mori/` | MORI Card | Fictional card issuer | `/mori/card_desk` |

Every desk has its own `agent-manifest.json`, data-only network JSON (built from HOCON), page, site actions, action bridge and copy of the reference browser runtime. All data is fictional sample data.

## Local development

```shell
# from the repository root
node scripts/serve_hub.mjs partners --port 8081
```

The hub must be a **different origin** from the shopper's desk (`http://127.0.0.1:8081` vs `http://127.0.0.1:8080`) so the runtime shows a consent card before each partner contact. `scripts/serve_hub.mjs` sends `Access-Control-Allow-Origin: *` for every file, because the skill's `serve_site.mjs` only adds that header for a single site at the root of a folder. Do not block framing for `bridge/` — callers load `bridge/action-bridge.html` in a hidden frame.

## Deploying the hub

Deploy this folder as the root of a static site on its own origin — the live hub is a Cloudflare Workers static-assets project deployed from `partners/` at `https://refund-whereabouts.xcv232.workers.dev` (a Cloudflare Pages project with root directory `partners/` works the same way). `partners/_headers` sends:

```text
/*
  Access-Control-Allow-Origin: *
```

on every path (the three desks' manifests, network files, bridges and pages), and adds the sandbox-worker CSP. Prefer a **different origin** from the shopper's desk: on the same origin the reference runtime skips the consent card and the demonstration of per-origin consent is lost. The live demo uses that split — the shopper's desk is on `https://kgyumin.github.io/refund-whereabouts/` and this hub is on `https://refund-whereabouts.xcv232.workers.dev`, so the three per-origin consent cards are shown. (A single-origin co-bundled deployment is still allowed by MVP Profile 0.3; it runs everything, including the action bridges and the partner windows, but without the consent cards.)

When the public origins change, run `node scripts/set-origins.mjs --main <shopper site URL> --hub <hub base URL>` from the repository root and rebuild the four networks (it updates the bridge `callerOrigins`, the shopper's `allowed_peers` and partner URLs). On one origin pass `--hub <shopper site URL>/partners --allow-same-origin`; `--local` restores the two-origin loopback setup.

## What the shopper's desk may call

- **Reads** run in a hidden frame on the desk's origin: MODO Running's `get_order`, `get_policy`, `get_refund_slip`; HANBIT Pay's `get_cancel_slip_status`, `get_acquirer_rule`; MORI Card's `get_posting_status`, `get_card_rule`.
- **Writes** open in the desk's own window and ask the visitor there: MODO Running's `request_refund` (the visitor types address and phone in the store's form) and MORI Card's `request_dispute` (the visitor confirms the order, amount and reason).

Each bridge shares its actions only with the shopper's desk origin (`callerOrigins` in `bridge/bridge-actions.js` and the write windows).
