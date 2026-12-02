// Serves this folder on your own machine, to try the game or work on it: node serve.mjs, then
// http://127.0.0.1:8140/?test=1 in a browser (no chat needed), or http://127.0.0.1:8140/?channel=<name> as a Browser
// Source in OBS. No dependencies (Node 18 or newer). Another port: CHATSONAR_PORT=8141 node serve.mjs
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("./", import.meta.url));
const PORT = Number(process.env.CHATSONAR_PORT || 8140);
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".bin": "application/octet-stream", ".md": "text/markdown; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon",
};

createServer(async (req, res) => {
  let path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (path.endsWith("/")) path += "index.html";
  const file = normalize(join(ROOT, path));
  if (!file.startsWith(ROOT.endsWith(sep) ? ROOT : ROOT + sep)) { res.writeHead(403).end(); return; }
  try {
    const body = await readFile(file);
    res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream", "cache-control": "no-cache" });
    res.end(body);
  } catch {
    res.writeHead(404, { "content-type": "text/plain" }).end("not found");
  }
}).listen(PORT, "127.0.0.1", () => {
  console.log(`ChatSonar² on http://127.0.0.1:${PORT}/`);
  console.log(`  OBS Browser Source: http://127.0.0.1:${PORT}/?channel=<your channel>`);
  console.log(`  without chat:       http://127.0.0.1:${PORT}/?test=1`);
  console.log("Ctrl+C stops it.");
});
