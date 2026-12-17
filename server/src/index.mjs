import { createServer } from "node:http";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.AHVAZ_DATA_DIR || join(ROOT, "..", "data", "saves");
const HOST = process.env.HOST || "0.0.0.0";
const PORT = Number.parseInt(process.env.PORT || "8787", 10);
const API_TOKEN = process.env.AHVAZ_SERVER_TOKEN || "";
const MAX_BODY_BYTES = 256 * 1024;

if (!API_TOKEN || API_TOKEN.length < 24) {
  console.error("Set AHVAZ_SERVER_TOKEN to a random secret of at least 24 characters.");
  process.exit(1);
}
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  console.error("PORT must be a valid TCP port.");
  process.exit(1);
}

await mkdir(DATA_DIR, { recursive: true });

function send(res, status, payload) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  });
  res.end(JSON.stringify(payload));
}

function authorized(req) {
  const supplied = Buffer.from(req.headers["x-gokyo-token"] || "");
  const expected = Buffer.from(API_TOKEN);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

function validPlayerId(value) {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(value);
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      const error = new Error("Request body is too large.");
      error.status = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    const error = new Error("Request body must be valid JSON.");
    error.status = 400;
    throw error;
  }
}

function savePath(playerId) {
  return join(DATA_DIR, playerId + ".json");
}

async function handle(req, res) {
  const url = new URL(req.url || "/", "http://localhost");

  if (req.method === "GET" && url.pathname === "/health") {
    return send(res, 200, {
      status: "online",
      service: "AHVAZ LIFE Pocket Server",
      version: "0.1.0"
    });
  }

  if (!url.pathname.startsWith("/api/")) {
    return send(res, 404, { error: "Not found" });
  }

  if (!authorized(req)) {
    return send(res, 401, { error: "Unauthorized" });
  }

  if (req.method === "GET" && url.pathname === "/api/server-info") {
    return send(res, 200, {
      name: "AHVAZ LIFE Pocket Server",
      version: "0.1.0",
      features: ["health", "player-save-read", "player-save-write"],
      storage: "local-json"
    });
  }

  const match = url.pathname.match(/^\/api\/saves\/([a-zA-Z0-9_-]{1,64})$/);
  if (!match) return send(res, 404, { error: "Unknown API route" });

  const playerId = match[1];
  const path = savePath(playerId);

  if (req.method === "GET") {
    try {
      const content = await readFile(path, "utf8");
      return send(res, 200, { playerId, save: JSON.parse(content) });
    } catch (error) {
      if (error.code === "ENOENT") return send(res, 404, { error: "Save not found" });
      console.error("Save read failed:", error);
      return send(res, 500, { error: "Could not read save" });
    }
  }

  if (req.method === "PUT") {
    try {
      const body = await readJson(req);
      if (!body || typeof body !== "object" || Array.isArray(body) || !("save" in body)) {
        return send(res, 400, { error: "Expected a JSON object with a save property" });
      }

      const record = {
        schemaVersion: 1,
        playerId,
        updatedAt: new Date().toISOString(),
        save: body.save
      };
      const target = savePath(playerId);
      const temporary = target + "." + randomUUID() + ".tmp";
      await writeFile(temporary, JSON.stringify(record), { encoding: "utf8", mode: 0o600 });
      await rename(temporary, target);
      return send(res, 200, { ok: true, playerId, updatedAt: record.updatedAt });
    } catch (error) {
      if (error.status) return send(res, error.status, { error: error.message });
      console.error("Save write failed:", error);
      return send(res, 500, { error: "Could not write save" });
    }
  }

  return send(res, 405, { error: "Method not allowed" });
}

const server = createServer((req, res) => {
  handle(req, res).catch((error) => {
    console.error("Request failed:", error);
    if (!res.headersSent) send(res, 500, { error: "Internal server error" });
    else res.destroy();
  });
});

server.listen(PORT, HOST, () => {
  console.log(`AHVAZ LIFE Pocket Server listening on http://${HOST}:${PORT}`);
  console.log(`Save directory: ${DATA_DIR}`);
  console.log("Keep this server on a trusted private network. Do not expose it directly to the public internet.");
});

function shutdown() {
  server.close(() => process.exit(0));
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
