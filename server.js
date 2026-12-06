const express = require("express");
const { DatabaseSync } = require("node:sqlite");
const crypto = require("crypto");
const path = require("path");

const PORT = process.env.PORT || 3000;
const PROD = process.env.NODE_ENV === "production";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin123"; // set a strong one in production
if (PROD && !process.env.ADMIN_PASSWORD) { console.error("Set ADMIN_PASSWORD before running in production."); process.exit(1); }
const DB_FILE = process.env.DB_FILE || path.join(__dirname, "campus.db");

const db = new DatabaseSync(DB_FILE);
db.exec(`
CREATE TABLE IF NOT EXISTS requests(
  id TEXT PRIMARY KEY, name TEXT, email TEXT, category TEXT, location TEXT,
  priority TEXT, description TEXT, status INTEGER DEFAULT 0, assignee TEXT DEFAULT '',
  created_at INTEGER);
CREATE TABLE IF NOT EXISTS history(request_id TEXT, status INTEGER, at INTEGER);
`);

const app = express();
app.set("trust proxy", 1); // so rate limiting sees the real visitor IP behind Render
app.use(express.json({ limit: "20kb" }));
app.use(express.static(path.join(__dirname, "public"))); // student website only: no admin page here

const clip = (v, n) => String(v ?? "").trim().slice(0, n);
function withHistory(r) {
  if (r) r.history = db.prepare("SELECT status, at FROM history WHERE request_id=? ORDER BY at").all(r.id);
  return r;
}

// ---------- student (public) ----------
app.post("/api/requests", (req, res) => {
  const b = req.body || {};
  const r = {
    name: clip(b.name, 80), email: clip(b.email, 120), category: clip(b.category, 40),
    location: clip(b.location, 120), priority: ["Low", "Medium", "High"].includes(b.priority) ? b.priority : "Medium",
    description: clip(b.description, 1000)
  };
  if (!r.name || !r.location || !r.description) return res.status(400).json({ error: "Name, location and description are required." });
  let id;
  do { id = "SC-" + (1000 + crypto.randomInt(9000)); } while (db.prepare("SELECT 1 FROM requests WHERE id=?").get(id));
  const now = Date.now();
  db.prepare(`INSERT INTO requests(id,name,email,category,location,priority,description,status,assignee,created_at)
              VALUES(?,?,?,?,?,?,?,0,'',?)`).run(id, r.name, r.email, r.category, r.location, r.priority, r.description, now);
  db.prepare("INSERT INTO history VALUES(?,?,?)").run(id, 0, now);
  res.status(201).json({ id });
});

app.get("/api/requests/:id", (req, res) => {
  const r = db.prepare("SELECT * FROM requests WHERE id=?").get(req.params.id.toUpperCase());
  if (!r) return res.status(404).json({ error: "Request not found" });
  delete r.email;
  res.json(withHistory(r));
});

// ---------- admin API (used only by the admin mobile app) ----------
// allow the admin mobile app (loaded from inside the app) to call the admin API
app.use("/api/admin", (req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, OPTIONS");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});
const sessions = new Map(); // token -> expiry
const fails = new Map();    // ip -> { n, until }

app.post("/api/admin/login", (req, res) => {
  const f = fails.get(req.ip) || { n: 0, until: 0 };
  if (f.until > Date.now()) return res.status(429).json({ error: "Too many attempts. Try again in 15 minutes." });
  const a = Buffer.from(String(req.body?.password ?? ""));
  const b = Buffer.from(ADMIN_PASSWORD);
  if (!(a.length === b.length && crypto.timingSafeEqual(a, b))) {
    f.n++; if (f.n >= 5) { f.until = Date.now() + 15 * 60e3; f.n = 0; }
    fails.set(req.ip, f);
    return res.status(401).json({ error: "Wrong password" });
  }
  fails.delete(req.ip);
  const token = crypto.randomBytes(32).toString("hex");
  sessions.set(token, Date.now() + 12 * 3600e3);
  res.json({ token });
});

function requireAdmin(req, res, next) {
  const token = (req.headers.authorization || "").replace(/^Bearer /, "");
  const exp = sessions.get(token);
  if (exp && exp > Date.now()) { req.token = token; return next(); }
  res.status(401).json({ error: "Not signed in" });
}

app.post("/api/admin/logout", requireAdmin, (req, res) => { sessions.delete(req.token); res.json({ ok: true }); });

app.get("/api/admin/requests", requireAdmin, (_, res) => {
  res.json(db.prepare("SELECT * FROM requests ORDER BY created_at DESC").all().map(withHistory));
});

// status: 1 = Assigned, 2 = In progress, 3 = Resolved
function updateStatus(req, res) {
  const r = db.prepare("SELECT * FROM requests WHERE id=?").get(req.params.id);
  if (!r) return res.status(404).json({ error: "Request not found" });
  const status = Number(req.body?.status);
  if (![1, 2, 3].includes(status)) return res.status(400).json({ error: "Status must be 1, 2 or 3." });
  const assignee = clip(req.body?.assignee ?? r.assignee, 80);
  if (status === 1 && !assignee) return res.status(400).json({ error: "Enter who this is assigned to." });
  db.prepare("UPDATE requests SET status=?, assignee=? WHERE id=?").run(status, assignee, r.id);
  db.prepare("INSERT INTO history VALUES(?,?,?)").run(r.id, status, Date.now());
  res.json({ ok: true });
}
app.patch("/api/admin/requests/:id", requireAdmin, updateStatus);
app.post("/api/admin/requests/:id/status", requireAdmin, updateStatus); // easier for Sketchware

app.listen(PORT, () => console.log(`Service desk running on http://localhost:${PORT}`));
