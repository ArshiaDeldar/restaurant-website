import express from "express";
import pg from "pg";
import jwt from "jsonwebtoken";
import rateLimit from "express-rate-limit";
import crypto from "node:crypto";
import fs from "node:fs";
import { promisify } from "node:util";

const { DATABASE_URL, OWNER_PASSWORD, JWT_SECRET, PORT = 4000 } = process.env;
if (!OWNER_PASSWORD || !JWT_SECRET)
  throw new Error("Set OWNER_PASSWORD and JWT_SECRET in .env");
const db = new pg.Pool({ connectionString: DATABASE_URL });
await db.query(
  fs.readFileSync(new URL("./schema.sql", import.meta.url), "utf8"),
);

const app = express();
app.use(express.json({ limit: "20kb" }));
const limit = (max) => rateLimit({ windowMs: 15 * 60e3, limit: max });
const fail = (message, status = 400) => {
  throw Object.assign(new Error(message), { status });
};
const text = (v, label, max = 100) =>
  typeof v === "string" && v.trim() && v.length <= max
    ? v.trim()
    : fail(`Enter a valid ${label}.`);
const int = (v, label, min, max) =>
  Number.isInteger(v) && v >= min && v <= max
    ? v
    : fail(`Enter a valid ${label}.`);

const scrypt = promisify(crypto.scrypt);
const sign = (claims, expiresIn) => jwt.sign(claims, JWT_SECRET, { expiresIn });
// one gate for both kinds of account: the role inside the token decides access
const only = (role) => (req, res, next) => {
  let claims;
  try {
    claims = jwt.verify(req.headers.authorization?.slice(7), JWT_SECRET, {
      algorithms: ["HS256"],
    });
  } catch {
    return res.status(401).json({ error: "Please sign in again." });
  }
  if (claims.role !== role)
    return res.status(403).json({ error: "You do not have access to this." });
  req.uid = claims.uid;
  next();
};
const session = (u) => ({
  token: sign({ role: "user", uid: u.id }, "7d"),
  name: u.name,
  phone: u.phone,
});
const password = (v) =>
  typeof v === "string" && v.length >= 8 && v.length <= 100
    ? v
    : fail("Use a password of 8 to 100 characters.");

app.post("/api/auth/register", limit(10), async (req, res) => {
  const b = req.body ?? {};
  const email = text(b.email, "email", 200).toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) fail("Enter a valid email.");
  const salt = crypto.randomBytes(16).toString("hex");
  const stored =
    salt + ":" + (await scrypt(password(b.password), salt, 64)).toString("hex");
  const r = await db.query(
    "INSERT INTO users (name,phone,email,password) VALUES ($1,$2,$3,$4) ON CONFLICT (email) DO NOTHING RETURNING *",
    [text(b.name, "name"), text(b.phone, "phone number", 30), email, stored],
  );
  if (!r.rows[0])
    fail("That email already has an account. Sign in instead.", 409);
  res.status(201).json(session(r.rows[0]));
});
app.post("/api/auth/login", limit(10), async (req, res) => {
  const email = String(req.body?.email ?? "")
    .trim()
    .toLowerCase();
  const user = (await db.query("SELECT * FROM users WHERE email=$1", [email]))
    .rows[0];
  const [salt, key] = user?.password.split(":") ?? ["none", "00".repeat(64)];
  const attempt = await scrypt(password(req.body?.password), salt, 64);
  if (!crypto.timingSafeEqual(attempt, Buffer.from(key, "hex")) || !user)
    fail("Wrong email or password.", 401);
  res.json(session(user));
});

app.get("/api/me/dashboard", only("user"), async (req, res) => {
  const q = async (sql) => (await db.query(sql, [req.uid])).rows;
  res.json({
    orders: await q(
      "SELECT id,items,total_cents,status,created_at FROM orders WHERE user_id=$1 ORDER BY id DESC LIMIT 50",
    ),
    bookings: await q(
      "SELECT id,time,guests,status,to_char(date,'YYYY-MM-DD') AS date FROM bookings WHERE user_id=$1 ORDER BY bookings.date DESC,time LIMIT 50",
    ),
  });
});

app.get("/api/menu", async (req, res) =>
  res.json(
    (await db.query("SELECT * FROM menu WHERE available ORDER BY id")).rows,
  ),
);

app.post("/api/orders", limit(20), only("user"), async (req, res) => {
  const { name, phone, notes = "", items } = req.body ?? {};
  if (!Array.isArray(items) || !items.length || items.length > 50)
    fail("Your order is empty.");
  const { rows } = await db.query("SELECT * FROM menu WHERE available");
  // prices always come from the database, never from the browser
  const lines = items.map((i) => {
    const dish =
      rows.find((d) => d.id === i?.id) ??
      fail("A dish is no longer available. Refresh the menu.");
    return {
      name: dish.name,
      qty: int(i.qty, "quantity", 1, 20),
      price_cents: dish.price_cents,
    };
  });
  const total = lines.reduce((s, l) => s + l.qty * l.price_cents, 0);
  const r = await db.query(
    "INSERT INTO orders (name,phone,notes,items,total_cents,user_id) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id",
    [
      text(name, "name"),
      text(phone, "phone number", 30),
      String(notes).slice(0, 300),
      JSON.stringify(lines),
      total,
      req.uid,
    ],
  );
  res.status(201).json(r.rows[0]);
});

const TIMES = ["12:00", "13:30", "17:30", "19:00", "20:30"];
const SEATS = 30;
app.post("/api/bookings", limit(10), only("user"), async (req, res) => {
  const { name, phone, date, time, guests } = req.body ?? {};
  const today = new Date().toLocaleDateString("en-CA");
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    isNaN(Date.parse(date)) ||
    date < today
  )
    fail("Pick today or a later date.");
  if (!TIMES.includes(time)) fail("Pick a time from the list.");
  const values = [
    text(name, "name"),
    text(phone, "phone number", 30),
    date,
    time,
    int(guests, "party size", 1, 8),
  ];
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      date + time,
    ]); // stops double booking
    const { rows } = await client.query(
      "SELECT COALESCE(SUM(guests),0)::int AS n FROM bookings WHERE date=$1 AND time=$2 AND status<>'cancelled'",
      [date, time],
    );
    if (rows[0].n + guests > SEATS)
      fail("That time is full. Try another.", 409);
    await client.query(
      "INSERT INTO bookings (name,phone,date,time,guests,user_id) VALUES ($1,$2,$3,$4,$5,$6)",
      [...values, req.uid],
    );
    await client.query("COMMIT");
    res.status(201).json({ ok: true });
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
});

const hash = (s) => crypto.createHash("sha256").update(String(s)).digest();
app.post("/api/admin/login", limit(8), (req, res) => {
  if (!crypto.timingSafeEqual(hash(req.body?.password), hash(OWNER_PASSWORD)))
    fail("Wrong password.", 401);
  res.json({ token: sign({ role: "owner" }, "8h") });
});

const admin = express.Router();
admin.use(only("owner"));
admin.get("/data", async (req, res) => {
  const q = async (sql) => (await db.query(sql)).rows;
  res.json({
    orders: await q("SELECT * FROM orders ORDER BY id DESC LIMIT 100"),
    bookings: await q(
      "SELECT *, to_char(date,'YYYY-MM-DD') AS date FROM bookings WHERE date>=CURRENT_DATE ORDER BY bookings.date,time",
    ),
    menu: await q("SELECT * FROM menu ORDER BY id"),
  });
});
const STATUS = {
  orders: ["new", "cooking", "ready", "done", "cancelled"],
  bookings: ["confirmed", "seated", "cancelled"],
};
admin.patch("/:kind/:id", async (req, res) => {
  const { kind, id } = req.params;
  if (!Object.hasOwn(STATUS, kind) || !STATUS[kind].includes(req.body?.status))
    fail("Invalid change.");
  await db.query(`UPDATE ${kind} SET status=$1 WHERE id=$2`, [
    req.body.status,
    int(Number(id), "id", 1, 2e9),
  ]);
  res.json({ ok: true });
});
const dishValues = (b) => [
  text(b?.name, "dish name"),
  String(b.description ?? "").slice(0, 200),
  text(b.category, "category", 30),
  int(b.price_cents, "price", 1, 100000),
  b.available !== false,
];
admin.post("/menu", async (req, res) => {
  await db.query(
    "INSERT INTO menu (name,description,category,price_cents,available) VALUES ($1,$2,$3,$4,$5)",
    dishValues(req.body),
  );
  res.status(201).json({ ok: true });
});
admin.put("/menu/:id", async (req, res) => {
  await db.query(
    "UPDATE menu SET name=$1,description=$2,category=$3,price_cents=$4,available=$5 WHERE id=$6",
    [...dishValues(req.body), int(Number(req.params.id), "id", 1, 2e9)],
  );
  res.json({ ok: true });
});
app.use("/api/admin", admin);

app.use((err, req, res, next) => {
  const duplicate = err.code === "23505";
  const status = duplicate ? 409 : err.status || 500;
  if (status === 500) console.error(err);
  res
    .status(status)
    .json({
      error: duplicate
        ? "A dish with that name exists."
        : status === 500
          ? "Something went wrong. Try again."
          : err.message,
    });
});
app.listen(PORT, () => console.log(`API on http://localhost:${PORT}`));
