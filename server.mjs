import { createHash } from "node:crypto";
import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, posix, resolve } from "node:path";
import { brotliCompressSync, constants as zlibConstants, gzipSync } from "node:zlib";

const port = Number(process.env.PORT || 8080);
const host = process.env.HOST || "0.0.0.0";
const isProduction = (process.env.NODE_ENV || "production") === "production";
const exposeVersionPublic = String(process.env.EXPOSE_VERSION_PUBLIC || "").toLowerCase() === "true";
const distDir = resolve("dist");
const indexPath = join(distDir, "index.html");
const packageJson = JSON.parse(readFileSync(resolve("package.json"), "utf-8"));
const frontendVersion = {
  service: "morneven-website",
  version: packageJson.version || "unknown",
  buildVersion: process.env.BUILD_VERSION || packageJson.version || "unknown",
  commitSha: process.env.BUILD_COMMIT_SHA || null,
  env: process.env.NODE_ENV || "production",
  startedAt: new Date().toISOString(),
};

if (!existsSync(indexPath)) {
  console.error(`Missing build output: ${indexPath}`);
  console.error("Run npm run build before starting the Morneven web server.");
  process.exit(1);
}

const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".gif": "image/gif",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

const compressibleExtensions = new Set([".html", ".js", ".css", ".svg", ".json", ".txt", ".xml"]);
const MAX_IN_MEMORY_COMPRESS_BYTES = 2 * 1024 * 1024;
const MAX_IN_MEMORY_RAW_BYTES = 256 * 1024;

const extraConnectOrigins = String(process.env.EXTRA_CONNECT_ORIGINS || "")
  .split(",")
  .map((item) => item.trim())
  .filter(Boolean);

const connectOrigins = [
  "'self'",
  "https://backend.morneven.com",
  "wss://backend.morneven.com",
  "https://api.morneven.com",
  "wss://api.morneven.com",
  "https://api.dev.morneven.com",
  "wss://api.dev.morneven.com",
  "https://challenges.cloudflare.com",
  ...extraConnectOrigins,
  ...(isProduction ? [] : ["http://localhost:*", "http://127.0.0.1:*", "ws://localhost:*", "ws://127.0.0.1:*"]),
];

const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self' https://challenges.cloudflare.com",
  "script-src-attr 'none'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' data: blob:",
  `connect-src ${connectOrigins.join(" ")}`,
  "frame-src https://challenges.cloudflare.com https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "upgrade-insecure-requests",
].join("; ");

const securityHeaders = {
  "Content-Security-Policy": contentSecurityPolicy,
  "Cross-Origin-Opener-Policy": "same-origin",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), magnetometer=(), gyroscope=()",
  ...(isProduction ? { "Strict-Transport-Security": "max-age=31536000; includeSubDomains" } : {}),
};

/**
 * Pre-index dist/ once at startup to eliminate synchronous stat/read syscalls per request
 * and serve Brotli/Gzip compressed SPA assets directly from memory.
 */
const assetIndex = new Map();

function indexDirectory(dirPath, urlPrefix = "") {
  for (const dirent of readdirSync(dirPath, { withFileTypes: true })) {
    const absPath = join(dirPath, dirent.name);
    const relUrl = `${urlPrefix}/${dirent.name}`;
    if (dirent.isDirectory()) {
      indexDirectory(absPath, relUrl);
      continue;
    }
    if (!dirent.isFile()) continue;

    const ext = extname(dirent.name).toLowerCase();
    if (isProduction && ext === ".map") continue;

    const stat = statSync(absPath);
    const isHtml = ext === ".html";
    const isHashedAsset = relUrl.startsWith("/assets/");
    const cacheControl = isHtml
      ? "public, max-age=60, s-maxage=300, stale-while-revalidate=600"
      : isHashedAsset
        ? "public, max-age=31536000, immutable"
        : "public, max-age=86400, stale-while-revalidate=604800";

    const entry = {
      filePath: absPath,
      size: stat.size,
      contentType: contentTypes[ext] || "application/octet-stream",
      cacheControl,
      etag: `"${stat.size.toString(16)}-${Math.trunc(stat.mtimeMs).toString(16)}"`,
      raw: null,
      gzip: null,
      br: null,
    };

    const shouldCompress = compressibleExtensions.has(ext) && stat.size >= 512 && stat.size <= MAX_IN_MEMORY_COMPRESS_BYTES;
    if (shouldCompress) {
      const buf = readFileSync(absPath);
      entry.etag = `"${createHash("sha1").update(buf).digest("base64url").slice(0, 16)}"`;
      entry.raw = buf;
      const gz = gzipSync(buf, { level: 6 });
      if (gz.length < buf.length) entry.gzip = gz;
      const br = brotliCompressSync(buf, {
        params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 5 },
      });
      if (br.length < buf.length) entry.br = br;
    } else if (stat.size <= MAX_IN_MEMORY_RAW_BYTES) {
      const buf = readFileSync(absPath);
      entry.etag = `"${createHash("sha1").update(buf).digest("base64url").slice(0, 16)}"`;
      entry.raw = buf;
    }

    assetIndex.set(relUrl, entry);
  }
}

indexDirectory(distDir);
const indexEntry = assetIndex.get("/index.html");
if (!indexEntry) {
  console.error("Failed to index dist/index.html");
  process.exit(1);
}

function resolveAsset(requestUrl) {
  if (requestUrl.length > 2048) return "TOO_LONG";
  let decodedPath;
  try {
    const url = new URL(requestUrl, `http://localhost:${port}`);
    decodedPath = decodeURIComponent(url.pathname);
  } catch {
    return null;
  }
  if (decodedPath.includes("\\") || /[\u0000-\u001f\u007f]/.test(decodedPath)) return null;
  if (isProduction && decodedPath.endsWith(".map")) return null;

  const cleanPath = posix.normalize(decodedPath);
  if (!cleanPath.startsWith("/")) return null;

  const exact = assetIndex.get(cleanPath);
  if (exact) return exact;

  if (cleanPath === "/") return indexEntry;
  if (extname(cleanPath)) return null;
  return indexEntry;
}

function pickEncoding(request, entry) {
  const raw = { encoding: null, body: entry.raw, length: entry.size };
  const accept = String(request.headers["accept-encoding"] || "").toLowerCase();
  if (!accept) return raw;
  const weights = new Map();
  for (const part of accept.split(",")) {
    const [name, weight] = part.trim().split(/\s*;\s*q\s*=\s*/);
    const q = weight === undefined ? 1 : Number(weight);
    weights.set(name, q >= 0 && q <= 1 ? q : 0);
  }
  const fallback = weights.get("*") ?? 0;
  const identity = weights.get("identity") ?? 0;
  const allowRaw = (weights.get("identity") ?? weights.get("*")) !== 0;
  const br = entry.br ? (weights.get("br") ?? fallback) : 0;
  const gzip = entry.gzip ? (weights.get("gzip") ?? fallback) : 0;
  if (br > 0 && br >= gzip && br >= identity) {
    return { encoding: "br", body: entry.br, length: entry.br.length };
  }
  if (gzip > 0 && gzip >= identity) {
    return { encoding: "gzip", body: entry.gzip, length: entry.gzip.length };
  }
  return allowRaw ? raw : null;
}

function sendAsset(request, response, entry) {
  const ifNoneMatch = request.headers["if-none-match"];
  const baseHeaders = {
    ...securityHeaders,
    "Content-Type": entry.contentType,
    "Cache-Control": entry.cacheControl,
    ETag: entry.etag,
    Vary: "Accept-Encoding",
  };

  const chosen = pickEncoding(request, entry);
  if (!chosen) {
    response.writeHead(406, { ...securityHeaders, Vary: "Accept-Encoding" });
    response.end();
    return;
  }
  if (ifNoneMatch && ifNoneMatch.trim() === entry.etag) {
    response.writeHead(304, baseHeaders);
    response.end();
    return;
  }

  const headers = {
    ...baseHeaders,
    "Content-Length": String(chosen.length),
    ...(chosen.encoding ? { "Content-Encoding": chosen.encoding } : {}),
  };

  if (request.method === "HEAD") {
    response.writeHead(200, headers);
    response.end();
    return;
  }

  if (chosen.body) {
    response.writeHead(200, headers);
    response.end(chosen.body);
    return;
  }

  const stream = createReadStream(entry.filePath);
  response.once("close", () => stream.destroy());
  stream.on("error", () => response.destroy());
  response.writeHead(200, headers);
  stream.pipe(response);
}

const server = createServer((request, response) => {
  const rawUrl = request.url || "/";
  if (rawUrl.length > 2048) {
    response.writeHead(414, { ...securityHeaders, "Content-Type": "text/plain; charset=utf-8" });
    response.end("URI Too Long");
    return;
  }

  if (rawUrl === "/health" || rawUrl === "/ready") {
    response.writeHead(200, { ...securityHeaders, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    response.end(JSON.stringify({ ok: true }));
    return;
  }

  if (rawUrl === "/version") {
    response.writeHead(200, { ...securityHeaders, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    response.end(JSON.stringify(exposeVersionPublic || !isProduction ? frontendVersion : { ok: true }));
    return;
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { ...securityHeaders, "Content-Type": "text/plain; charset=utf-8", Allow: "GET, HEAD" });
    response.end("Method Not Allowed");
    return;
  }

  const entry = resolveAsset(rawUrl);
  if (entry === "TOO_LONG") {
    response.writeHead(414, { ...securityHeaders, "Content-Type": "text/plain; charset=utf-8" });
    response.end("URI Too Long");
    return;
  }
  if (!entry) {
    response.writeHead(404, { ...securityHeaders, "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not Found");
    return;
  }

  sendAsset(request, response, entry);
});

// Strict anti-Slowloris HTTP timeouts
server.headersTimeout = 10_000;
server.keepAliveTimeout = 15_000;
server.requestTimeout = 15_000;
server.maxHeadersCount = 64;

const shutdown = (signal) => {
  console.log(`${signal} received, shutting down Morneven frontend...`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5_000).unref();
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

server
  .on("error", (error) => {
    console.error("Morneven frontend server failed to start", error);
    process.exit(1);
  })
  .listen(port, host, () => {
    console.log(`Morneven frontend listening on ${host}:${port} (${assetIndex.size} assets indexed)`);
    console.log(`Serving static files from ${distDir}`);
  });
