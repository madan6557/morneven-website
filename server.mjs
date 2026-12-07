import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve, sep } from "node:path";

const port = Number(process.env.PORT || 8080);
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

const connectOrigins = [
  "'self'",
  "https://backend.morneven.com",
  "wss://backend.morneven.com",
  "https://backend.dev.morneven.com",
  "wss://backend.dev.morneven.com",
  "https://challenges.cloudflare.com",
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

function fileHeaders(filePath) {
  const extension = extname(filePath).toLowerCase();
  const size = statSync(filePath).size;
  return {
    ...securityHeaders,
    "Content-Type": contentTypes[extension] || "application/octet-stream",
    "Content-Length": String(size),
    "Cache-Control":
      extension === ".html"
        ? "public, max-age=60, s-maxage=300, stale-while-revalidate=600"
        : "public, max-age=31536000, immutable",
  };
}

function sendFile(response, filePath) {
  const stream = createReadStream(filePath);
  stream.on("error", () => response.destroy());
  response.writeHead(200, fileHeaders(filePath));
  stream.pipe(response);
}

function resolvePublicPath(requestUrl) {
  if (requestUrl.length > 2048) return "TOO_LONG";
  let decodedPath;
  try {
    const url = new URL(requestUrl, `http://localhost:${port}`);
    decodedPath = decodeURIComponent(url.pathname);
  } catch {
    return null;
  }
  if (decodedPath.includes("\\") || /[\u0000-\u001f\u007f]/.test(decodedPath)) return null;
  // Block sourcemaps in production to prevent unnecessary recon surface
  if (isProduction && decodedPath.endsWith(".map")) return null;

  const candidate = normalize(join(distDir, decodedPath));
  if (!candidate.startsWith(distDir + sep) && candidate !== distDir) return null;

  try {
    if (existsSync(candidate) && statSync(candidate).isFile()) {
      return candidate;
    }
  } catch {
    return null;
  }

  if (extname(decodedPath)) return null;
  return indexPath;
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

  const filePath = resolvePublicPath(rawUrl);
  if (filePath === "TOO_LONG") {
    response.writeHead(414, { ...securityHeaders, "Content-Type": "text/plain; charset=utf-8" });
    response.end("URI Too Long");
    return;
  }
  if (!filePath || !existsSync(filePath)) {
    response.writeHead(404, { ...securityHeaders, "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not Found");
    return;
  }

  if (request.method === "HEAD") {
    response.writeHead(200, fileHeaders(filePath));
    response.end();
    return;
  }

  sendFile(response, filePath);
});

// Strict anti-Slowloris HTTP timeouts
server.headersTimeout = 10_000;
server.keepAliveTimeout = 15_000;
server.requestTimeout = 15_000;
server.maxHeadersCount = 64;

server
  .on("error", (error) => {
    console.error("Morneven frontend server failed to start", error);
    process.exit(1);
  })
  .listen(port, "0.0.0.0", () => {
    console.log(`Morneven frontend listening on 0.0.0.0:${port}`);
    console.log(`Serving static files from ${distDir}`);
  });
