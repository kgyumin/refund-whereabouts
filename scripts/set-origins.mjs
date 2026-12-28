#!/usr/bin/env node
// Rewrites the public origins of the four desks for production and tells you which
// network files to rebuild. Local development uses two loopback origins
// (http://127.0.0.1:8080 for the shopper's desk and http://127.0.0.1:8081 for the hub).
//
// Usage:
//   node scripts/set-origins.mjs --main https://kgyumin.github.io/refund-whereabouts/ \
//        --hub https://refund-whereabouts-demo.pages.dev
//
// What changes:
//   - shopper's desk: js/config.js PARTNER_HUB, refund_whereabouts.hocon (partner tool
//     URLs and link_labels keys), agent-manifest.json allowed_peers
//   - partner desks: bridge callerOrigins (the shopper's origin), js/config.js links
// The partner paths (/modo/refund_desk, /hanbit/acquirer_desk, /mori/card_desk) and
// therefore the partner tool names stay the same, so the network instructions do not
// change. After rewriting, run build_network.mjs for the four .hocon files.

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function parseArgs(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--main" || argv[i] === "--hub") {
      options[argv[i].slice(2)] = String(argv[++i] || "").replace(/\/+$/, "");
    }
  }
  if (!options.main || !options.hub) {
    throw new Error("Give both --main <shopper origin + path> and --hub <partner hub origin>.");
  }
  const mainUrl = new URL(options.main + "/");
  const hubUrl = new URL(options.hub + "/");
  if (mainUrl.protocol !== "https:" || hubUrl.protocol !== "https:") {
    throw new Error("Production origins must use https.");
  }
  if (mainUrl.origin === hubUrl.origin) {
    throw new Error("The partner hub needs its own origin so the browser shows a consent card for each partner contact.");
  }
  return { mainBase: mainUrl.href, mainOrigin: mainUrl.origin, hubOrigin: hubUrl.origin };
}

const { mainBase, mainOrigin, hubOrigin } = parseArgs(process.argv.slice(2));

const read = (rel) => readFileSync(path.join(root, rel), "utf8");
const write = (rel, text) => writeFileSync(path.join(root, rel), text);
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
replaceOnce("js/config.js", new RegExp(`export const PARTNER_HUB = "${currentHub.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`), `export const PARTNER_HUB = "${hubOrigin}"`);
write("refund_whereabouts.hocon", read("refund_whereabouts.hocon").split(currentHub).join(hubOrigin));
write("agent-manifest.json", read("agent-manifest.json").split(currentHub).join(hubOrigin));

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
    text = text.split(currentHub).join(hubOrigin);
    text = text.replace(/export const MAIN_SITE = "[^"]+"/, `export const MAIN_SITE = "${mainBase}"`);
  }
  write(rel, text);
}

console.log(`Shopper origin: ${mainOrigin}${new URL(mainBase).pathname}`);
console.log(`Partner hub origin: ${hubOrigin}`);
console.log("Now rebuild the four network files with the agentify-website skill's build script:");
for (const [hocon, manifest] of [
  ["refund_whereabouts.hocon", "agent-manifest.json"],
  ["partners/modo/refund_desk.hocon", "partners/modo/agent-manifest.json"],
  ["partners/hanbit/acquirer_desk.hocon", "partners/hanbit/agent-manifest.json"],
  ["partners/mori/card_desk.hocon", "partners/mori/agent-manifest.json"],
]) {
  const dir = path.dirname(hocon);
  const cmd = `node <SKILL_DIR>/scripts/build_network.mjs ${path.basename(hocon)} --manifest ${path.basename(manifest)}`;
  console.log(`  (cd ${dir === "." ? "." : dir} && ${cmd})`);
}
