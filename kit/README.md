# Refund Desk Kit

The three partner sites in [`partners/`](../partners/) are a reusable kit for any merchant, acquirer (PG) or card issuer that wants to publish its own **refund desk** on the open agentic web. A shopping-desk website (like the one in this repository) can then ask your desk for its own facts — after the visitor approves on a consent card — and a deterministic rule engine can combine the answers.

Each desk is a self-contained static site:

```text
partners/modo/                 # MODO Running — a fictional merchant desk
  index.html                   # the store's own console page (+ assistant mount)
  styles.css
  js/data.js                   # YOUR sample data + read results (single source of truth)
  js/app.js                    # page controller; read methods wrapped by site actions
  js/config.js                 # links to the other desks (persona switcher)
  site-actions.js              # local-only page actions (reads)
  site.js                      # assistant mount and confirmation dialogs
  refund_desk.hocon            # source of truth for the network (agents, instructions, tools)
  refund_desk.network.json     # built by build_network.mjs — do not edit
  agent-manifest.json          # network name, router (BYOK), peer policy, actions
  links.json
  bridge/
    bridge-actions.js          # actions shared with calling sites (reads + the write)
    refund-window.js           # shared write that opens in THIS site's own window
  runtime/                     # reference browser runtime, copied unchanged
  agent-mcp.json, .well-known/ # discovery files written by the build
```

## Make your own desk in six steps

1. **Copy a desk** that matches your role: `partners/modo/` (merchant), `partners/hanbit/` (acquirer) or `partners/mori/` (issuer).
2. **Replace the sample data** in `js/data.js` (orders, slips, posting statuses, rules). Keep the read-result helpers (`orderResult`, `slipResult`, …) as the single source for both the page and the bridge.
3. **Add your own rules** to the page and to the read action that returns them; keep rule text separate from structured fields so a calling rule engine never depends on prose.
4. **Point the bridge at your caller** — in `bridge/bridge-actions.js` and your write window, set `CALLERS` to the exact origin of the shopping desk (never `"*"` for writes).
5. **Build the network** with the official `agentify-website` skill:

   ```shell
   node <SKILL_DIR>/scripts/build_network.mjs refund_desk.hocon --manifest agent-manifest.json
   ```

   The build writes `*.network.json`, `bridge/action-bridge.html`, `bridge/agent-manifest.json`, `agent-mcp.json` and `.well-known/nsdeploy*.json` and validates agents, tools, peer policy, `sly_data` rules and the bridge.
6. **Host on HTTPS** at its own origin (or a path on a hub origin) with `Access-Control-Allow-Origin: *` on the public files, and list your origin in the shopping desk's `allowed_peers`. Do not block framing for `bridge/`.

## What the calling shopping desk gets

- Your public `agent-manifest.json` and data-only network JSON.
- Only the actions your bridge shares with that calling origin, and only for the agents that list them (`website_<name>`). Reads run in a hidden frame on your origin; writes open in a visible window on your origin, where the visitor confirms.
- Your network runs in the caller's browser on the caller's model and key, within the caller's step and time limits.

## Writing a shared write (like `request_refund` / `request_dispute`)

- `effect: "irreversible"`, `availability: "bridge"`, `confirmsInWindow: true`, exact `callerOrigins` (never `"*"`).
- Take only what the agent knows (an order id, a reason code). Never name, phone, address, email or card fields in the input schema — the visitor types those in your own window.
- Refuse before opening any form when your own rules say no; return the site's reason.
- Return a reference and what was done; put private references in `sly_data` so only the visitor's chat shows them.
