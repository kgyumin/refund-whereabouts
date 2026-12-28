#!/usr/bin/env node
// Local static server for the partner hub (the folder that holds modo/, hanbit/ and
// mori/). The agentify-website skill's serve_site.mjs sends CORS headers only for the
// files of one manifest at the root of the folder, so a hub with three sites under
// subpaths needs this small server instead.
//
// Usage: node scripts/serve_hub.mjs [partners folder] [--port 8081] [--host 127.0.0.1]
//
// Every response gets Access-Control-Allow-Origin: *, no caching, and no framing ban, so
// another site's browser can read each desk's agent-manifest.json, network file and
// bridge page. Loopback only by default. Production hosting (Cloudflare Pages _headers
// or a web server) must send the same header for the public files.

import { createReadStream } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import http from "node:http";
import path from "node:path";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".woff2": "font/woff2",
};

const WORKER_CSP = "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'";

function parseArgs(argv) {
  const options = { folder: "partners", port: 8081, host: "127.0.0.1" };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--port" || arg === "--host") {
      options[arg.slice(2)] = arg === "--port" ? Number(argv[++i]) : argv[++i];
    } else if (!arg.startsWith("--")) {
      options.folder = arg;
    }
  }
  if (!Number.isInteger(options.port) || options.port < 0 || options.port > 65535) {
    throw new Error("Give a port between 0 and 65535 with --port.");
  }
  return options;
}

const options = parseArgs(process.argv.slice(2));
const root = await realpath(path.resolve(options.folder));
const info = await stat(root);
if (!info.isDirectory()) {
  throw new Error(`${root} is not a folder.`);
}

const server = http.createServer(async (request, response) => {
  const base = {
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "no-store",
  };
  if (request.method === "OPTIONS") {
    response.writeHead(204, { ...base, "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" });
    response.end();
    return;
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { ...base, "Content-Type": "text/plain; charset=utf-8" });
    response.end("Method not allowed");
    return;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, "http://127.0.0.1").pathname);
  } catch {
    response.writeHead(400, { ...base, "Content-Type": "text/plain; charset=utf-8" });
    response.end("Bad request");
    return;
  }
  let file = path.resolve(root, "." + pathname);
  if (file !== root && !file.startsWith(root + path.sep)) {
    response.writeHead(403, { ...base, "Content-Type": "text/plain; charset=utf-8" });
    response.end("Forbidden");
    return;
  }
  try {
    let target = await realpath(file);
    if (!target.startsWith(root + path.sep) && target !== root) {
      throw new Error("outside the folder");
    }
    let fileStat = await stat(target);
    if (fileStat.isDirectory()) {
      target = path.join(target, "index.html");
      fileStat = await stat(target);
    }
    if (!fileStat.isFile()) {
      throw new Error("not a file");
    }
    const ext = path.extname(target).toLowerCase();
    const headers = {
      ...base,
      "Content-Type": TYPES[ext] || "application/octet-stream",
      "Content-Length": fileStat.size,
    };
    if (path.basename(target) === "sandbox-worker.js") {
      headers["Content-Security-Policy"] = WORKER_CSP;
    }
    response.writeHead(200, headers);
    if (request.method === "HEAD") {
      response.end();
    } else {
      createReadStream(target).pipe(response);
    }
  } catch {
    response.writeHead(404, { ...base, "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not found");
  }
});

server.listen(options.port, options.host, () => {
  const { port } = server.address();
  console.log(`Partner hub: ${root}`);
  console.log(`Open http://${options.host}:${port}/modo/, /hanbit/ and /mori/`);
});
