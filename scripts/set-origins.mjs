#!/usr/bin/env node
// Rewrites the public origins of the four desks for one deployment and tells you which
// network files to rebuild.
//
// Local development uses two loopback origins:
//   main: http://127.0.0.1:8080/   partner hub: http://127.0.0.1:8081
//
// Production can be either:
//   * separate origins (the full demo: the reference runtime shows a consent card for
//     each cross-origin partner contact)
//       node scripts/set-origins.mjs \
//         --main https://kgyumin.github.io/refund-whereabouts/ \
//         --hub  https://refund-whereabouts-demo.pages.dev
//   * one co-bundled origin (MVP Profile 0.3 allows networks on the same origin; the
//     partner desks then live in a subfolder of the shopper's site)
//       node scripts/set-origins.mjs \
//         --main https://kgyumin.github.io/refund-whereabouts/ \
//         --hub  https://kgyumin.github.io/refund-whereabouts/partners --allow-same-origin
//
// Or restore the local two-origin setup:
//       node scripts/set-origins.mjs --local
//
// What changes:
//   - shopper's desk: js/config.js PARTNER_HUB (the hub base URL, path included),
//     refund_whereabouts.hocon (partner tool URLs, link_labels keys and the
//     {modo_tool}/{hanbit_tool}/{mori_tool} names the runtime derives from the URL path),
//     agent-manifest.json allowed_peers (the hub origin only)
//   - partner desks: bridge callerOrigins (the shopper's origin), js/config.js
//     MAIN_SITE and SIBLING_DESKS
// The partner paths (/modo/refund_desk, /hanbit/acquirer_desk, /mori/card_desk) stay the
// same, but the runtime names a partner tool after the URL path after the host, so the
// tool names change when the hub moves to a subpath (e.g. /refund-whereabouts/partners):
// modo_refund_desk becomes refund_whereabouts_partners_modo_refund_desk. After
// rewriting, rebuild the four network JSON files with the agentify-website skill's
// build_network.mjs.

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LOCAL_MAIN = "http://127.0.0.1:8080/";
const LOCAL_HUB = "http://127.0.0.1:8081";

function parseArgs(argv) {
  const options = { main: null, hub: null, allowSameOrigin: false, local: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--main" || arg === "--hub") {
      options[arg.slice(2)] = String(argv[++i] || "");
    } else if (arg === "--allow-same-origin") {
      options.allowSameOrigin = true;
    } else if (arg === "--local") {
      options.local = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  if (options.local) {
    if (options.main || options.hub) {
      throw new Error("Use either --local or --main/--hub, not both.");
    }
    return { ...options, main: LOCAL_MAIN, hub: LOCAL_HUB };
  }
  if (!options.main || !options.hub) {
    throw new Error("Give both --main <shopper site URL> and --hub <partner hub base URL> (or --local).");
  }
  return options;
}

function baseUrl(value, { trailingSlash }) {
  const url = new URL(value);
  url.search = "";
  url.hash = "";
  let pathname = url.pathname.replace(/\/+$/, "");
  if (trailingSlash) pathname += "/";
  if (pathname === "/" && !trailingSlash) pathname = "";
  return { url: `${url.origin}${pathname}`, origin: url.origin, pathname };
}

const options = parseArgs(process.argv.slice(2));
const main = baseUrl(options.main, { trailingSlash: true });
const hub = baseUrl(options.hub, { trailingSlash: false });

const isLoopback = (url) => ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
if (options.local) {
  if (!isLoopback(new URL(main.url)) || !isLoopback(new URL(hub.url))) {
    throw new Error("--local must stay on loopback.");
  }
} else if (main.url.startsWith("http:") || hub.url.startsWith("http:")) {
  throw new Error("Production origins must use https (use --local for loopback).");
}

const sameOrigin = main.origin === hub.origin;
if (sameOrigin && !options.allowSameOrigin) {
  throw new Error(
    "The partner hub is on the shopper's origin. The reference runtime only shows a consent card " +
      "for a peer on another origin, so a co-bundled deployment loses the per-origin consent cards. " +
      "Use a separate origin for the hub, or pass --allow-same-origin to accept co-bundling " +
      "(MVP Profile 0.3 allows it).",
  );
}
if (sameOrigin && hub.url === main.origin) {
  throw new Error("On one origin the hub needs its own subfolder, e.g. <main site>/partners.");
}
if (sameOrigin && (hub.pathname + "/").startsWith(main.pathname)) {
  // e.g. main /refund-whereabouts/ and hub /refund-whereabouts/partners is what we want;
  // main == hub folder would mix the two sites' manifests.
  if (hub.pathname === main.pathname.replace(/\/$/, "")) {
    throw new Error("The hub folder must differ from the shopper's site folder.");
  }
}

const mainBase = main.url; // https://host/path/
const mainOrigin = main.origin;
const hubBase = hub.url; // https://host/path (no trailing slash) or https://host
const hubOrigin = hub.origin;

// The reference runtime (runtime/runner.js safeName) names a partner tool from the URL
// path after the host, with every character outside [A-Za-z0-9_] turned into "_".
const safeName = (text) => text.replace(/[^A-Za-z0-9_]/g, "_").replace(/^_+/, "").slice(0, 60) || "tool";
const hubPath = hub.pathname.replace(/^\/+|\/+$/g, "");
const partnerToolNames = {
  modo_tool: safeName([hubPath, "modo", "refund_desk"].filter(Boolean).join("/")),
  hanbit_tool: safeName([hubPath, "hanbit", "acquirer_desk"].filter(Boolean).join("/")),
  mori_tool: safeName([hubPath, "mori", "card_desk"].filter(Boolean).join("/")),
};

const read = (rel) => readFileSync(path.join(root, rel), "utf8");
const write = (rel, text) => writeFileSync(path.join(root, rel), text);
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const replaceOnce = (rel, pattern, replacement) => {
  const text = read(rel);
  if (!pattern.test(text)) {
    throw new Error(`${rel}: pattern not found: ${pattern}`);
  }
  write(rel, text.replace(pattern, replacement));
};

// Current values are read from the files so the script can run again.
const currentHub = /export const PARTNER_HUB = "([^"]+)"/.exec(read("js/config.js"))?.[1];
if (!currentHub) {
  throw new Error("Could not read PARTNER_HUB from js/config.js.");
}
const currentMain = /static CALLERS = \["([^"]+)"\]/.exec(read("partners/modo/bridge/refund-window.js"))?.[1];
if (!currentMain) {
  throw new Error("Could not read the shopper origin from partners/modo/bridge/refund-window.js.");
}

// Shopper's desk
replaceOnce(
  "js/config.js",
  new RegExp(`export const PARTNER_HUB = "${escapeRegExp(currentHub)}"`),
  `export const PARTNER_HUB = "${hubBase}"`,
);
let hocon = read("refund_whereabouts.hocon").split(currentHub).join(hubBase);
for (const [key, name] of Object.entries(partnerToolNames)) {
  const pattern = new RegExp(`"${key}":\\s*"[^"]*"`);
  if (!pattern.test(hocon)) {
    throw new Error(`refund_whereabouts.hocon: placeholder "${key}" not found`);
  }
  hocon = hocon.replace(pattern, `"${key}": "${name}"`);
}
write("refund_whereabouts.hocon", hocon);
replaceOnce(
  "agent-manifest.json",
  /"allowed_peers":\s*\[[^\]]*\]/,
  `"allowed_peers": [\n    "${hubOrigin}"\n  ]`,
);

// Partner desks
const partnerFiles = [
  "partners/modo/bridge/refund-window.js",
  "partners/modo/bridge/bridge-actions.js",
  "partners/hanbit/bridge/bridge-actions.js",
  "partners/mori/bridge/dispute-window.js",
  "partners/mori/bridge/bridge-actions.js",
  "partners/modo/js/config.js",
  "partners/hanbit/js/config.js",
  "partners/mori/js/config.js",
];
for (const rel of partnerFiles) {
  let text = read(rel);
  text = text.split(currentMain).join(mainOrigin);
  if (rel.endsWith("js/config.js")) {
    text = text.split(currentHub).join(hubBase);
    text = text.replace(/export const MAIN_SITE = "[^"]+"/, `export const MAIN_SITE = "${mainBase}"`);
  }
  write(rel, text);
}

console.log(`Shopper site: ${mainBase} (origin ${mainOrigin})`);
console.log(`Partner hub:  ${hubBase} (origin ${hubOrigin})`);
console.log(`Partner tool names: ${Object.values(partnerToolNames).join(", ")}`);
if (sameOrigin) {
  console.log(
    "Note: single-origin co-bundled deployment. MVP Profile 0.3 allows this; the reference runtime " +
      "treats same-origin partner networks as same-site and does not show a consent card for them. " +
      "Host partners/ on its own origin to show the per-origin consent cards.",
  );
}
console.log("Now rebuild the four network files with the agentify-website skill's build script:");
for (const [hocon, manifest] of [
  ["refund_whereabouts.hocon", "agent-manifest.json"],
  ["partners/modo/refund_desk.hocon", "partners/modo/agent-manifest.json"],
  ["partners/hanbit/acquirer_desk.hocon", "partners/hanbit/agent-manifest.json"],
  ["partners/mori/card_desk.hocon", "partners/mori/agent-manifest.json"],
]) {
  const dir = path.dirname(hocon);
  const cmd =
    `(cd ${dir === "." ? "." : dir} && node <SKILL_DIR>/scripts/build_network.mjs ` +
    `${path.basename(hocon)} --manifest ${path.basename(manifest)})`;
  console.log(`  ${cmd}`);
}
