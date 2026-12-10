import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { request } from "node:http";
import { createServer } from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pipeline } from "node:stream";

const [port, upstreamPort] = process.argv.slice(2).map(Number);
if (!Number.isInteger(port) || port <= 0 || !Number.isInteger(upstreamPort) || upstreamPort <= 0) {
  console.error("Usage: node e2e/support/https-proxy.mjs <port> <upstreamPort>");
  process.exit(1);
}
const host = "127.0.0.1";

function createLoopbackCertificate() {
  const directory = mkdtempSync(join(tmpdir(), "cloie-e2e-tls-"));
  const key = join(directory, "key.pem");
  const cert = join(directory, "cert.pem");
  try {
    execFileSync(
      "openssl",
      [
        "req",
        "-x509",
        "-newkey",
        "rsa:2048",
        "-nodes",
        "-days",
        "1",
        "-subj",
        `/CN=${host}`,
        "-addext",
        `subjectAltName=IP:${host}`,
        "-keyout",
        key,
        "-out",
        cert,
      ],
      { stdio: "pipe" }
    );
    return { key: readFileSync(key), cert: readFileSync(cert) };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

// WebKit on Linux requires HTTPS to send Secure cookies, including on loopback.
// Terminate test TLS here so the app still runs via the ordinary Next.js start command.
const server = createServer(createLoopbackCertificate(), (incoming, outgoing) => {
  const upstream = request({
    hostname: host,
    port: upstreamPort,
    path: incoming.url,
    method: incoming.method,
    headers: { ...incoming.headers, "x-forwarded-proto": "https" },
  });
  upstream.on("response", (response) => {
    outgoing.writeHead(response.statusCode ?? 502, response.headers);
    pipeline(response, outgoing, (error) => {
      if (error && !outgoing.destroyed) outgoing.destroy();
    });
  });
  upstream.on("error", () => {
    if (!outgoing.headersSent) outgoing.writeHead(502).end("Next.js server unavailable");
    else outgoing.destroy();
  });
  outgoing.on("close", () => {
    if (!outgoing.writableFinished) upstream.destroy();
  });
  pipeline(incoming, upstream, (error) => {
    if (error && !upstream.destroyed) upstream.destroy();
  });
});

server.on("error", (error) => {
  console.error(`Loopback HTTPS proxy failed on ${host}:${port}:`, error);
  process.exit(1);
});

server.listen(port, host);
