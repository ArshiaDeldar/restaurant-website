import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { getPool } from '../db.js';
import { HttpError, wrap } from '../http.js';

const router = Router();

const ORDER_STATUSES = ['received', 'preparing', 'ready', 'completed', 'cancelled'];
const BOOKING_STATUSES = ['pending', 'confirmed', 'seated', 'completed', 'cancelled', 'no_show'];

router.use((req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return next(new HttpError(401, 'Staff door is locked.'));
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return next(new HttpError(401, 'That key does not fit anymore. Sign in again.'));
  }
  if (req.user.role !== 'owner') return next(new HttpError(403, 'Only the owner can use this.'));
  next();
});

router.get('/stats', wrap(async (req, res) => {
  const stats = await getPool().query(`
    SELECT
      (SELECT COUNT(*)::int FROM orders WHERE status IN ('received', 'preparing', 'ready')) AS open_orders,
      (SELECT COUNT(*)::int FROM bookings WHERE status IN ('pending', 'confirmed') AND booked_date >= CURRENT_DATE) AS upcoming_bookings,
      (SELECT COUNT(*)::int FROM menu_items WHERE available = FALSE) AS eighty_sixed,
      (SELECT COALESCE(SUM(total_cents), 0)::int FROM orders WHERE status <> 'cancelled' AND created_at::date = CURRENT_DATE) AS today_cents
  `);
  res.json(stats.rows[0]);
}));

router.get('/orders', wrap(async (req, res) => {
  const orders = await getPool().query(
    `SELECT id, code, customer_name, phone, email, notes, fulfillment, address, status, total_cents, created_at
     FROM orders ORDER BY created_at DESC LIMIT 100`,
  );
  const ids = orders.rows.map((row) => row.id);
  const items = ids.length
    ? await getPool().query(
      'SELECT order_id, name_snapshot, price_cents, quantity FROM order_items WHERE order_id = ANY($1) ORDER BY id',
      [ids],
    )
    : { rows: [] };
  res.json({
    orders: orders.rows.map((order) => ({
      id: order.id,
      code: order.code,
      customerName: order.customer_name,
      phone: order.phone,
      email: order.email,
      notes: order.notes,
      fulfillment: order.fulfillment,
      address: order.address,
      status: order.status,
      totalCents: order.total_cents,
      createdAt: order.created_at,
      items: items.rows
        .filter((item) => item.order_id === order.id)
        .map((item) => ({
          name: item.name_snapshot,
          priceCents: item.price_cents,
          quantity: item.quantity,
        })),
    })),
  });
}));

router.patch('/orders/:id', wrap(async (req, res) => {
  const status = req.body?.status;
  if (!ORDER_STATUSES.includes(status)) throw new HttpError(400, 'That order status is not one we use.');
  const updated = await getPool().query(
    'UPDATE orders SET status = $1 WHERE id = $2 RETURNING id, status',
    [status, Number(req.params.id)],
  );
  if (!updated.rowCount) throw new HttpError(404, 'No order with that number.');
  res.json(updated.rows[0]);
}));

router.get('/bookings', wrap(async (req, res) => {
  const bookings = await getPool().query(
    `SELECT id, code, customer_name, phone, email, party_size, booked_date, booked_time, notes, occasion, status, created_at
     FROM bookings
     WHERE booked_date >= CURRENT_DATE - 1
     ORDER BY booked_date, booked_time
     LIMIT 200`,
  );
  res.json({
    bookings: bookings.rows.map((booking) => ({
      id: booking.id,
      code: booking.code,
      customerName: booking.customer_name,
      phone: booking.phone,
      email: booking.email,
      partySize: booking.party_size,
      date: booking.booked_date,
      time: String(booking.booked_time).slice(0, 5),
      notes: booking.notes,
      occasion: booking.occasion,
      status: booking.status,
      createdAt: booking.created_at,
    })),
  });
}));

router.patch('/bookings/:id', wrap(async (req, res) => {
  const status = req.body?.status;
  if (!BOOKING_STATUSES.includes(status)) throw new HttpError(400, 'That booking status is not one we use.');
  const updated = await getPool().query(
    'UPDATE bookings SET status = $1 WHERE id = $2 RETURNING id, status',
    [status, Number(req.params.id)],
  );
  if (!updated.rowCount) throw new HttpError(404, 'No booking with that number.');
  res.json(updated.rows[0]);
}));

router.get('/menu', wrap(async (req, res) => {
  const categories = await getPool().query(
    'SELECT id, name, slug, blurb, sort_order FROM categories ORDER BY sort_order, id',
  );
  const items = await getPool().query(
    `SELECT id, category_id, name, description, price_cents, tags, available, featured, sort_order
     FROM menu_items ORDER BY sort_order, id`,
  );
  res.json({
    categories: categories.rows.map((category) => ({
      id: category.id,
      name: category.name,
      slug: category.slug,
      blurb: category.blurb,
      sortOrder: category.sort_order,
      items: items.rows
        .filter((item) => item.category_id === category.id)
        .map((item) => ({
          id: item.id,
          name: item.name,
          description: item.description,
          priceCents: item.price_cents,
          tags: item.tags,
          available: item.available,
          featured: item.featured,
          sortOrder: item.sort_order,
        })),
    })),
  });
}));

router.post('/categories', wrap(async (req, res) => {
  const name = cleanLabel(req.body?.name, 'Category name');
  const blurb = String(req.body?.blurb || '').trim().slice(0, 160);
  const slug = await uniqueSlug(name);
  const sort = await getPool().query('SELECT COALESCE(MAX(sort_order), 0)::int + 1 AS n FROM categories');
  const inserted = await getPool().query(
    'INSERT INTO categories (name, slug, blurb, sort_order) VALUES ($1, $2, $3, $4) RETURNING id, name, slug, blurb, sort_order',
    [name, slug, blurb, sort.rows[0].n],
  );
  res.status(201).json(inserted.rows[0]);
}));

router.patch('/categories/:id', wrap(async (req, res) => {
  const name = cleanLabel(req.body?.name, 'Category name');
  const blurb = String(req.body?.blurb || '').trim().slice(0, 160);
  const updated = await getPool().query(
    'UPDATE categories SET name = $1, blurb = $2 WHERE id = $3 RETURNING id, name, slug, blurb, sort_order',
    [name, blurb, Number(req.params.id)],
  );
  if (!updated.rowCount) throw new HttpError(404, 'No category with that number.');
  res.json(updated.rows[0]);
}));

router.delete('/categories/:id', wrap(async (req, res) => {
  const items = await getPool().query('SELECT 1 FROM menu_items WHERE category_id = $1 LIMIT 1', [Number(req.params.id)]);
  if (items.rowCount) throw new HttpError(409, 'Move or delete the dishes in this category first.');
  const deleted = await getPool().query('DELETE FROM categories WHERE id = $1 RETURNING id', [Number(req.params.id)]);
  if (!deleted.rowCount) throw new HttpError(404, 'No category with that number.');
  res.json({ ok: true });
}));

router.post('/items', wrap(async (req, res) => {
  const categoryId = Number(req.body?.categoryId);
  const category = await getPool().query('SELECT id FROM categories WHERE id = $1', [categoryId]);
  if (!category.rowCount) throw new HttpError(400, 'Pick a category that exists.');
  const fields = readItem(req.body);
  const sort = await getPool().query(
    'SELECT COALESCE(MAX(sort_order), 0)::int + 1 AS n FROM menu_items WHERE category_id = $1',
    [categoryId],
  );
  const inserted = await getPool().query(
    `INSERT INTO menu_items (category_id, name, description, price_cents, tags, available, featured, sort_order)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id`,
    [categoryId, fields.name, fields.description, fields.priceCents, fields.tags, fields.available, fields.featured, sort.rows[0].n],
  );
  res.status(201).json({ id: inserted.rows[0].id });
}));

router.patch('/items/:id', wrap(async (req, res) => {
  const current = await getPool().query(
    'SELECT name, description, price_cents, tags, available, featured FROM menu_items WHERE id = $1',
    [Number(req.params.id)],
  );
  if (!current.rowCount) throw new HttpError(404, 'No dish with that number.');
  const row = current.rows[0];
  const fields = readItem({
    name: req.body?.name ?? row.name,
    description: req.body?.description ?? row.description,
    priceCents: req.body?.priceCents ?? row.price_cents,
    tags: req.body?.tags ?? row.tags,
    available: req.body?.available ?? row.available,
    featured: req.body?.featured ?? row.featured,
  });
  await getPool().query(
    `UPDATE menu_items
     SET name = $1, description = $2, price_cents = $3, tags = $4, available = $5, featured = $6
     WHERE id = $7`,
    [fields.name, fields.description, fields.priceCents, fields.tags, fields.available, fields.featured, Number(req.params.id)],
  );
  res.json({ ok: true });
}));

router.delete('/items/:id', wrap(async (req, res) => {
  try {
    const deleted = await getPool().query('DELETE FROM menu_items WHERE id = $1 RETURNING id', [Number(req.params.id)]);
    if (!deleted.rowCount) throw new HttpError(404, 'No dish with that number.');
  } catch (error) {
    if (error.code === '23503') {
      throw new HttpError(409, 'This dish is on old tickets, so it stays in the book. Mark it 86\'d instead.');
    }
    throw error;
  }
  res.json({ ok: true });
}));

function cleanLabel(value, label) {
  const text = String(value || '').trim().replace(/\s+/g, ' ');
  if (text.length < 2 || text.length > 60) throw new HttpError(400, `${label} should be 2 to 60 characters.`);
  return text;
}

function readItem(body) {
  const name = cleanLabel(body?.name, 'Dish name');
  const description = String(body?.description || '').trim();
  if (description.length < 8 || description.length > 280) {
    throw new HttpError(400, 'Describe the dish in 8 to 280 characters.');
  }
  const priceCents = Number(body?.priceCents);
  if (!Number.isInteger(priceCents) || priceCents < 100 || priceCents > 20000) {
    throw new HttpError(400, 'Price has to land between $1 and $200.');
  }
  const tags = Array.isArray(body?.tags)
    ? body.tags.map((tag) => String(tag).trim().toLowerCase()).filter(Boolean).slice(0, 6)
    : [];
  if (tags.some((tag) => tag.length > 24)) throw new HttpError(400, 'Keep each tag short.');
  return {
    name,
    description,
    priceCents,
    tags,
    available: Boolean(body?.available),
    featured: Boolean(body?.featured),
  };
}

async function uniqueSlug(name) {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'plates';
  let slug = base;
  let n = 2;
  while ((await getPool().query('SELECT 1 FROM categories WHERE slug = $1', [slug])).rowCount) {
    slug = `${base}-${n}`;
    n += 1;
  }
  return slug;
}

export default router;
