import crypto from "node:crypto";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import pg from "pg";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { runInference } from "./inference.js";
const { Pool } = pg;
const app = express();
const port = Number(process.env.PORT || 8080);
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: true }, max: 10 });
const origins = (process.env.APP_ORIGINS || "").split(",").map(x => x.trim()).filter(Boolean);
const jwks = process.env.AUTH_JWKS_URL ? createRemoteJWKSet(new URL(process.env.AUTH_JWKS_URL)) : null;
const configuredRateLimit = Number(process.env.API_KEY_RATE_LIMIT_PER_MINUTE ?? 60);
const rateLimit = Number.isFinite(configuredRateLimit) ? Math.max(1, Math.min(600, Math.floor(configuredRateLimit))) : 60;
const inferenceEnabled = process.env.INFERENCE_ENABLED === "true";
let inferenceInFlight = false;
app.disable("x-powered-by"); app.use(helmet());
app.use(cors({ origin(origin, cb) { if (!origin || origins.includes(origin)) return cb(null, true); cb(null, false); } }));
app.use(express.json({ limit: "12mb" }));
const hash = value => crypto.createHash("sha256").update(value, "utf8").digest("hex");
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const tokenFrom = req => { const h = req.get("authorization") || ""; return h.startsWith("Bearer ") ? h.slice(7) : ""; };

const requireUser = wrap(async (req, res, next) => {
  if (!jwks) return res.status(503).json({ error: "AUTH_NOT_CONFIGURED" });
  const token = tokenFrom(req); if (!token) return res.status(401).json({ error: "UNAUTHORIZED" });
  try {
    const options = process.env.AUTH_ISSUER ? { issuer: process.env.AUTH_ISSUER } : {};
    const { payload } = await jwtVerify(token, jwks, options);
    if (typeof payload.sub !== "string" || !payload.sub) return res.status(401).json({ error: "INVALID_TOKEN" });
    req.userId = payload.sub; next();
  } catch { return res.status(401).json({ error: "INVALID_TOKEN" }); }
});

const requireApiKey = wrap(async (req, res, next) => {
  const raw = tokenFrom(req);
  if (!raw.startsWith("vai_") || raw.length < 40) return res.status(401).json({ error: "INVALID_API_KEY" });
  const found = await pool.query("SELECT id, owner_user_id FROM vision_api_keys WHERE key_hash = $1 AND revoked_at IS NULL", [hash(raw)]);
  const key = found.rows[0]; if (!key) return res.status(401).json({ error: "INVALID_API_KEY" });
  req.apiKey = key;
  const started = Date.now();
  res.on("finish", () => {
    void pool.query(
      "INSERT INTO vision_api_requests(api_key_id, owner_user_id, route, method, status_code, duration_ms) VALUES ($1,$2,$3,$4,$5,$6)",
      [key.id, key.owner_user_id, req.path, req.method, res.statusCode, Date.now() - started]
    ).catch(err => console.error("Usage logging failed:", err.message));
  });
  const windowStart = new Date(Math.floor(Date.now() / 60000) * 60000);
  const bucket = await pool.query(
    `INSERT INTO vision_api_rate_buckets(api_key_id, window_start, request_count) VALUES ($1,$2,1)
     ON CONFLICT (api_key_id, window_start) DO UPDATE SET request_count = vision_api_rate_buckets.request_count + 1
     RETURNING request_count`, [key.id, windowStart]);
  if (bucket.rows[0].request_count > rateLimit) return res.status(429).json({ error: "RATE_LIMIT_EXCEEDED", limit: rateLimit, window: "1 minute" });
  await pool.query("UPDATE vision_api_keys SET last_used_at = now() WHERE id = $1", [key.id]);
  next();
});

app.get("/health", wrap(async (_req, res) => { await pool.query("SELECT 1"); res.json({ status: "ok", service: "vision-ai-api", database: "connected", inference_enabled: inferenceEnabled }); }));
app.get("/dashboard/platform", requireUser, (_req, res) => res.json({ inference_enabled: inferenceEnabled, model_id: "rfdetr-seg-nano" }));
app.get("/dashboard/keys", requireUser, wrap(async (req, res) => {
  const { rows } = await pool.query("SELECT id,name,key_prefix,created_at,last_used_at,revoked_at FROM vision_api_keys WHERE owner_user_id=$1 ORDER BY created_at DESC", [req.userId]);
  res.json({ keys: rows });
}));
app.post("/dashboard/keys", requireUser, wrap(async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (!name || name.length > 80) return res.status(400).json({ error: "KEY_NAME_REQUIRED", message: "Name must be between 1 and 80 characters." });
  const secret = "vai_" + crypto.randomBytes(32).toString("base64url");
  const { rows } = await pool.query(
    "INSERT INTO vision_api_keys(owner_user_id,name,key_prefix,key_hash) VALUES ($1,$2,$3,$4) RETURNING id,name,key_prefix,created_at,last_used_at,revoked_at",
    [req.userId, name, secret.slice(0, 12), hash(secret)]);
  res.status(201).json({ key: secret, record: rows[0] });
}));
app.post("/dashboard/keys/:id/revoke", requireUser, wrap(async (req, res) => {
  const result = await pool.query("UPDATE vision_api_keys SET revoked_at=now() WHERE id=$1 AND owner_user_id=$2 AND revoked_at IS NULL", [req.params.id, req.userId]);
  if (!result.rowCount) return res.status(404).json({ error: "KEY_NOT_FOUND_OR_REVOKED" });
  res.json({ revoked: true });
}));
app.get("/dashboard/usage", requireUser, wrap(async (req, res) => {
  const [summary,daily,recent] = await Promise.all([
    pool.query("SELECT count(*)::int AS requests_30d,count(*) FILTER (WHERE status_code>=400)::int AS errors_30d FROM vision_api_requests WHERE owner_user_id=$1 AND created_at>=now()-interval '30 days'",[req.userId]),
    pool.query("SELECT date_trunc('day',created_at)::date AS day,count(*)::int AS requests FROM vision_api_requests WHERE owner_user_id=$1 AND created_at>=now()-interval '7 days' GROUP BY 1 ORDER BY 1",[req.userId]),
    pool.query("SELECT route,method,status_code,duration_ms,created_at FROM vision_api_requests WHERE owner_user_id=$1 ORDER BY created_at DESC LIMIT 20",[req.userId])
  ]);
  res.json({ summary: summary.rows[0], daily: daily.rows, recent: recent.rows });
}));
app.get("/v1/models", requireApiKey, (_req,res) => res.json({ data: [{ id:"rfdetr-seg-nano", object:"model", status: inferenceEnabled ? "available" : "disabled" }] }));
app.post("/v1/inference", requireApiKey,
  express.raw({ type: ["image/jpeg", "image/png", "image/webp"], limit: "8mb" }),
  wrap(async (req,res) => {
    if (!inferenceEnabled) return res.status(503).json({ error:"INFERENCE_NOT_ENABLED", message:"Hosted inference is not enabled on this service yet." });
    if (inferenceInFlight) return res.status(429).json({ error:"INFERENCE_BUSY", message:"The inference worker is busy. Retry shortly." });
    let image;
    if (Buffer.isBuffer(req.body)) {
      image = req.body;
    } else if (req.body && typeof req.body.image_base64 === "string") {
      let encoded = req.body.image_base64.trim();
      encoded = encoded.replace(/^data:image\/(?:jpeg|png|webp);base64,/i, "");
      if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length % 4 === 1 || encoded.length > 11184812) {
        return res.status(400).json({ error:"INVALID_IMAGE", message:"image_base64 must contain a valid JPEG, PNG or WebP image." });
      }
      image = Buffer.from(encoded, "base64");
    } else {
      return res.status(400).json({ error:"IMAGE_REQUIRED", message:"Send an image/jpeg, image/png or image/webp request body, or JSON with image_base64." });
    }
    if (!image || image.length < 16 || image.length > 8 * 1024 * 1024) {
      return res.status(413).json({ error:"IMAGE_SIZE_INVALID", message:"Image must be between 16 bytes and 8 MB." });
    }
    const threshold = req.body && !Buffer.isBuffer(req.body) ? req.body.threshold : undefined;
    const maxDetections = req.body && !Buffer.isBuffer(req.body) ? req.body.max_detections : undefined;
    inferenceInFlight = true;
    try {
      const result = await runInference(image, { threshold, maxDetections });
      res.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Inference failed.";
      const clientError = /Image|threshold|max_detections|dimensions/i.test(message);
      res.status(clientError ? 400 : 503).json({ error: clientError ? "INVALID_INFERENCE_INPUT" : "INFERENCE_UNAVAILABLE", message });
    } finally {
      inferenceInFlight = false;
    }
  })
);
app.use((req,res) => res.status(404).json({ error:"NOT_FOUND" }));
app.use((err,req,res,_next) => { const status = Number(err?.status) || 500; if (status >= 500) console.error("API error:",err?.message || "unknown"); res.status(status).json({ error:status >= 500 ? "INTERNAL_ERROR" : "REQUEST_ERROR" }); });
async function runRetentionCleanup() {
  try {
    const [buckets, requests] = await Promise.all([
      pool.query("DELETE FROM vision_api_rate_buckets WHERE window_start < now() - interval '2 hours'"),
      pool.query("DELETE FROM vision_api_requests WHERE created_at < now() - interval '90 days'")
    ]);
    console.log("Retention cleanup complete:", { expired_rate_buckets: buckets.rowCount, expired_request_logs: requests.rowCount });
  } catch (error) {
    console.error("Retention cleanup failed:", error instanceof Error ? error.message : "unknown error");
  }
}
void runRetentionCleanup();
const retentionTimer = setInterval(() => { void runRetentionCleanup(); }, 30 * 60 * 1000);
retentionTimer.unref();

app.listen(port, () => console.log("VISION AI API listening on " + port));
