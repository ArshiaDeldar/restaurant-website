import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import bcrypt from 'bcryptjs';
import EmbeddedPostgres from 'embedded-postgres';
import { MENU } from './seed.js';

const { Pool, types } = pg;
types.setTypeParser(types.builtins.DATE, (value) => value);
types.setTypeParser(types.builtins.TIME, (value) => value.slice(0, 5));

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let pool;
let embedded;

export function getPool() {
  if (!pool) throw new Error('Database is not ready');
  return pool;
}

export async function startDatabase() {
  if (!process.env.DATABASE_URL) {
    process.env.DATABASE_URL = await bootEmbedded();
  }

  pool = new Pool({ connectionString: process.env.DATABASE_URL });
  await pool.query('SELECT 1');

  const schema = fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
  await pool.query(schema);
  await seedOwner();
  await seedMenu();
}

async function bootEmbedded() {
  const port = Number(process.env.PG_PORT || 54329);
  const user = process.env.PG_USER || 'rosa';
  const password = process.env.PG_PASSWORD || 'rosa-local-only';
  const database = process.env.PG_DATABASE || 'rosas_kitchen';
  const databaseDir = path.join(root, 'data', 'pg');
  fs.mkdirSync(databaseDir, { recursive: true });

  embedded = new EmbeddedPostgres({
    databaseDir,
    user,
    password,
    port,
    persistent: true,
    autoRehydrateSymlinks: true,
    postgresFlags: ['-c', 'listen_addresses=127.0.0.1'],
    onLog: () => {},
    onError: (message) => {
      const text = String(message || '');
      if (/database system is ready|accept connections/i.test(text)) return;
      if (text.trim()) console.error('[postgres]', text.trim());
    },
  });

  const versionFile = path.join(databaseDir, 'PG_VERSION');
  if (!fs.existsSync(versionFile)) {
    await embedded.initialise();
  }

  try {
    await embedded.start();
  } catch (error) {
    const message = String(error?.message || error);
    if (!/already running|in use|EADDRINUSE/i.test(message)) throw error;
    console.log('PostgreSQL was already running. Connecting to it.');
  }

  try {
    await embedded.createDatabase(database);
  } catch (error) {
    const message = String(error?.message || error);
    if (!/already exists/i.test(message)) throw error;
  }

  const shutdown = async () => {
    try { await pool?.end(); } catch { /* already closed */ }
    try { await embedded?.stop(); } catch { /* already stopped */ }
  };
  process.once('SIGINT', () => shutdown().finally(() => process.exit(0)));
  process.once('SIGTERM', () => shutdown().finally(() => process.exit(0)));

  return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@127.0.0.1:${port}/${database}`;
}

async function seedOwner() {
  const email = (process.env.OWNER_EMAIL || 'rosa@rosaskitchen.local').trim().toLowerCase();
  const password = process.env.OWNER_PASSWORD || '';
  const name = process.env.OWNER_NAME || 'Rosa Moretti';
  const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
  if (existing.rowCount) return;
  if (password.length < 8) {
    throw new Error('Set OWNER_PASSWORD (8+ characters) before the first boot so the owner account can be created.');
  }
  const passwordHash = await bcrypt.hash(password, 10);
  await pool.query(
    'INSERT INTO users (email, password_hash, name, role) VALUES ($1, $2, $3, $4)',
    [email, passwordHash, name, 'owner'],
  );
}

async function seedMenu() {
  const count = await pool.query('SELECT COUNT(*)::int AS n FROM categories');
  if (count.rows[0].n > 0) return;

  for (const category of MENU) {
    const inserted = await pool.query(
      'INSERT INTO categories (name, slug, blurb, sort_order) VALUES ($1, $2, $3, $4) RETURNING id',
      [category.name, category.slug, category.blurb, category.sortOrder],
    );
    const categoryId = inserted.rows[0].id;
    for (const item of category.items) {
      await pool.query(
        `INSERT INTO menu_items
          (category_id, name, description, price_cents, tags, available, featured, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          categoryId,
          item.name,
          item.description,
          item.priceCents,
          item.tags,
          item.available,
          item.featured,
          item.sortOrder,
        ],
      );
    }
  }
}
