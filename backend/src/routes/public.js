import { Router } from 'express';
import { getPool } from '../db.js';
import { HttpError, wrap } from '../http.js';
import { makeCode, normalizeCode, rateLimit } from '../codes.js';
import {
  CAPACITY,
  HOLD_MINUTES,
  MAX_DAYS_AHEAD,
  MAX_PARTY,
  NOTICE_MINUTES,
  dayPlan,
  parseCalendarDate,
  seatsUsed,
  startOfToday,
  toMinutes,
} from '../hours.js';

const router = Router();

function cleanName(value) {
  const name = String(value || '').trim().replace(/\s+/g, ' ');
  if (!/^[\p{L}][\p{L}\s.'-]{1,79}$/u.test(name)) {
    throw new HttpError(400, 'Give us a name we can call across the room.');
  }
  return name;
}

function cleanPhone(value) {
  const phone = String(value || '').trim();
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) throw new HttpError(400, 'We need a phone number that actually rings.');
  return phone.slice(0, 30);
}

function cleanEmail(value) {
  const email = String(value || '').trim().toLowerCase();
  if (!email) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
    throw new HttpError(400, 'That email looks tangled.');
  }
  return email;
}

function cleanNotes(value) {
  const notes = String(value || '').trim();
  if (notes.length > 400) throw new HttpError(400, 'Keep the note under 400 characters. Call us for the long version.');
  return notes;
}

router.get('/menu', wrap(async (req, res) => {
  const categories = await getPool().query(
    'SELECT id, name, slug, blurb, sort_order FROM categories ORDER BY sort_order, id',
  );
  const items = await getPool().query(
    `SELECT id, category_id, name, description, price_cents, tags, available, featured, sort_order
     FROM menu_items ORDER BY sort_order, id`,
  );
  const grouped = categories.rows.map((category) => ({
    id: category.id,
    name: category.name,
    slug: category.slug,
    blurb: category.blurb,
    items: items.rows
      .filter((item) => item.category_id === category.id)
      .map(presentItem),
  }));
  res.json({ categories: grouped });
}));

router.get('/bookings/availability', wrap(async (req, res) => {
  const date = parseCalendarDate(String(req.query.date || ''));
  if (!date) throw new HttpError(400, 'Pick a real date.');
  assertBookableDate(date);
  const plan = dayPlan(date);
  if (plan.closed) {
    return res.json({ date: String(req.query.date), closed: true, message: plan.message, slots: [] });
  }
  const taken = await getPool().query(
    `SELECT booked_time, party_size FROM bookings
     WHERE booked_date = $1 AND status NOT IN ('cancelled', 'no_show')`,
    [String(req.query.date)],
  );
  const now = new Date();
  const isToday = date.getTime() === startOfToday().getTime();
  const slots = plan.slots.map((time) => {
    const mins = toMinutes(time);
    const past = isToday && mins < now.getHours() * 60 + now.getMinutes() + NOTICE_MINUTES;
    const used = seatsUsed(taken.rows, mins);
    const seatsLeft = Math.max(0, CAPACITY - used);
    return { time, seatsLeft, full: seatsLeft < 1, past };
  });
  res.json({
    date: String(req.query.date),
    closed: false,
    message: null,
    capacity: CAPACITY,
    slots,
  });
}));

router.post('/orders', wrap(async (req, res) => {
  const customerName = cleanName(req.body?.customerName);
  const phone = cleanPhone(req.body?.phone);
  const email = cleanEmail(req.body?.email);
  const notes = cleanNotes(req.body?.notes);
  const fulfillment = req.body?.fulfillment === 'delivery' ? 'delivery' : req.body?.fulfillment === 'pickup' ? 'pickup' : null;
  if (!fulfillment) throw new HttpError(400, 'Tell us if this is pickup or delivery.');
  const address = String(req.body?.address || '').trim();
  if (fulfillment === 'delivery' && (address.length < 6 || address.length > 200)) {
    throw new HttpError(400, 'Delivery needs a street address. We ride as far as 8th and the river.');
  }
  const lines = mergeLines(req.body?.items);
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const ids = lines.map((line) => line.menuItemId);
    const menu = await client.query(
      'SELECT id, name, price_cents, available FROM menu_items WHERE id = ANY($1)',
      [ids],
    );
    const byId = new Map(menu.rows.map((row) => [row.id, row]));
    const priced = lines.map((line) => {
      const dish = byId.get(line.menuItemId);
      if (!dish || !dish.available) {
        throw new HttpError(400, 'Something in the bag just got 86\'d. Take another look at the menu.');
      }
      return { ...line, name: dish.name, priceCents: dish.price_cents };
    });
    const total = priced.reduce((sum, line) => sum + line.priceCents * line.quantity, 0);
    const order = await insertWithCode(client, 'orders', async (code) => client.query(
      `INSERT INTO orders (code, customer_name, phone, email, notes, fulfillment, address, total_cents)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, code, customer_name, phone, email, notes, fulfillment, address, status, total_cents, created_at`,
      [code, customerName, phone, email, notes, fulfillment, fulfillment === 'delivery' ? address : null, total],
    ));
    for (const line of priced) {
      await client.query(
        `INSERT INTO order_items (order_id, menu_item_id, name_snapshot, price_cents, quantity)
         VALUES ($1, $2, $3, $4, $5)`,
        [order.rows[0].id, line.menuItemId, line.name, line.priceCents, line.quantity],
      );
    }
    await client.query('COMMIT');
    res.status(201).json({ ticket: presentOrder(order.rows[0], priced.map((line) => ({
      name: line.name,
      priceCents: line.priceCents,
      quantity: line.quantity,
    }))) });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));

router.post('/bookings', wrap(async (req, res) => {
  const customerName = cleanName(req.body?.customerName);
  const phone = cleanPhone(req.body?.phone);
  const email = cleanEmail(req.body?.email);
  const notes = cleanNotes(req.body?.notes);
  const partySize = Number(req.body?.partySize);
  if (!Number.isInteger(partySize) || partySize < 1 || partySize > MAX_PARTY) {
    throw new HttpError(400, `Online tables are for 1 to ${MAX_PARTY}. Call the kitchen for a bigger crowd.`);
  }
  const dateStr = String(req.body?.date || '');
  const date = parseCalendarDate(dateStr);
  if (!date) throw new HttpError(400, 'Pick a real date.');
  assertBookableDate(date);
  const plan = dayPlan(date);
  if (plan.closed) throw new HttpError(400, plan.message);
  const time = String(req.body?.time || '').slice(0, 5);
  if (!plan.slots.includes(time)) throw new HttpError(400, 'That time is not a seating we offer.');
  const now = new Date();
  if (date.getTime() === startOfToday().getTime() && toMinutes(time) < now.getHours() * 60 + now.getMinutes() + NOTICE_MINUTES) {
    throw new HttpError(400, 'We need about an hour to set the table. Pick a later time.');
  }
  const occasion = ['birthday', 'anniversary', 'date', ''].includes(req.body?.occasion) ? req.body.occasion : '';

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`book-${dateStr}`]);
    const taken = await client.query(
      `SELECT booked_time, party_size FROM bookings
       WHERE booked_date = $1 AND status NOT IN ('cancelled', 'no_show')`,
      [dateStr],
    );
    const used = seatsUsed(taken.rows, toMinutes(time));
    if (used + partySize > CAPACITY) {
      throw new HttpError(409, 'That seating is full. Try the next half hour, or another day.');
    }
    const booking = await insertWithCode(client, 'bookings', async (code) => client.query(
      `INSERT INTO bookings
        (code, customer_name, phone, email, party_size, booked_date, booked_time, notes, occasion)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, code, customer_name, phone, email, party_size, booked_date, booked_time, notes, occasion, status, created_at`,
      [code, customerName, phone, email, partySize, dateStr, time, notes, occasion],
    ));
    await client.query('COMMIT');
    res.status(201).json({ ticket: presentBooking(booking.rows[0]) });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));

router.get('/tickets/:code', wrap(async (req, res) => {
  const ip = req.ip || req.socket.remoteAddress || 'local';
  if (!rateLimit(`ticket:${ip}`, 30, 10 * 60 * 1000)) {
    throw new HttpError(429, 'Too many lookups. Wait a few minutes and try the code again.');
  }
  const code = normalizeCode(req.params.code);
  if (code.length < 6) throw new HttpError(404, 'No ticket under that code. Check the handwriting.');
  const order = await getPool().query(
    `SELECT id, code, customer_name, phone, email, notes, fulfillment, address, status, total_cents, created_at
     FROM orders WHERE code = $1`,
    [code],
  );
  if (order.rowCount) {
    const items = await getPool().query(
      'SELECT name_snapshot, price_cents, quantity FROM order_items WHERE order_id = $1 ORDER BY id',
      [order.rows[0].id],
    );
    return res.json({
      kind: 'order',
      ticket: presentOrder(order.rows[0], items.rows.map((item) => ({
        name: item.name_snapshot,
        priceCents: item.price_cents,
        quantity: item.quantity,
      }))),
    });
  }
  const booking = await getPool().query(
    `SELECT code, customer_name, phone, email, party_size, booked_date, booked_time, notes, occasion, status, created_at
     FROM bookings WHERE code = $1`,
    [code],
  );
  if (!booking.rowCount) throw new HttpError(404, 'No ticket under that code. Check the handwriting.');
  res.json({ kind: 'booking', ticket: presentBooking(booking.rows[0]) });
}));

function presentItem(item) {
  return {
    id: item.id,
    name: item.name,
    description: item.description,
    priceCents: item.price_cents,
    tags: item.tags,
    available: item.available,
    featured: item.featured,
  };
}

function presentOrder(order, items) {
  return {
    code: order.code,
    customerName: order.customer_name,
    phone: order.phone,
    email: order.email,
    notes: order.notes,
    fulfillment: order.fulfillment,
    address: order.address,
    status: order.status,
    totalCents: order.total_cents,
    createdAt: order.created_at instanceof Date ? order.created_at.toISOString() : order.created_at,
    items,
  };
}

function presentBooking(booking) {
  return {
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
    holdMinutes: HOLD_MINUTES,
    createdAt: booking.created_at instanceof Date ? booking.created_at.toISOString() : booking.created_at,
  };
}

function mergeLines(input) {
  if (!Array.isArray(input) || input.length === 0) throw new HttpError(400, 'The bag is empty.');
  if (input.length > 40) throw new HttpError(400, 'That is a lot of lines. Call the kitchen.');
  const merged = new Map();
  for (const line of input) {
    const menuItemId = Number(line?.menuItemId);
    const quantity = Number(line?.quantity);
    if (!Number.isInteger(menuItemId) || menuItemId < 1) throw new HttpError(400, 'One of those dishes is not on our menu.');
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 12) {
      throw new HttpError(400, 'Quantity for each dish has to sit between 1 and 12.');
    }
    merged.set(menuItemId, (merged.get(menuItemId) || 0) + quantity);
  }
  for (const quantity of merged.values()) {
    if (quantity > 12) throw new HttpError(400, 'Twelve of one dish is the ceiling. Call us if you are feeding a team.');
  }
  return [...merged.entries()].map(([menuItemId, quantity]) => ({ menuItemId, quantity }));
}

function assertBookableDate(date) {
  const today = startOfToday();
  const latest = new Date(today);
  latest.setDate(latest.getDate() + MAX_DAYS_AHEAD);
  if (date < today) throw new HttpError(400, 'That date already happened.');
  if (date > latest) throw new HttpError(400, `We only take tables ${MAX_DAYS_AHEAD} days out.`);
}

async function insertWithCode(client, table, insert) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = makeCode(table === 'orders' ? 'R' : 'T');
    try {
      await client.query('SAVEPOINT code_insert');
      const result = await insert(code);
      await client.query('RELEASE SAVEPOINT code_insert');
      return result;
    } catch (error) {
      await client.query('ROLLBACK TO SAVEPOINT code_insert');
      if (error.code !== '23505') throw error;
    }
  }
  throw new HttpError(500, 'Could not write a fresh ticket code.');
}

export default router;
