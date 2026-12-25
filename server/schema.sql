CREATE TABLE IF NOT EXISTS menu (
  id SERIAL PRIMARY KEY, name TEXT UNIQUE NOT NULL, description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL, price_cents INT NOT NULL CHECK (price_cents > 0), available BOOLEAN NOT NULL DEFAULT true);
CREATE TABLE IF NOT EXISTS orders (
  id SERIAL PRIMARY KEY, code UUID UNIQUE NOT NULL DEFAULT gen_random_uuid(),
  name TEXT NOT NULL, phone TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', items JSONB NOT NULL,
  total_cents INT NOT NULL, status TEXT NOT NULL DEFAULT 'new', created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS bookings (
  id SERIAL PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL, date DATE NOT NULL, time TEXT NOT NULL,
  guests INT NOT NULL, status TEXT NOT NULL DEFAULT 'confirmed', created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT UNIQUE NOT NULL, password TEXT NOT NULL);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS user_id INT REFERENCES users(id);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS user_id INT REFERENCES users(id);
INSERT INTO menu (name, description, category, price_cents)
SELECT * FROM (VALUES
  ('Garlic bread','Toasted, with herb butter','Starters',600),
  ('Tomato soup','Roasted tomatoes and basil','Starters',800),
  ('Rosa''s lasagna','Beef ragu and béchamel','Mains',1800),
  ('Lemon chicken','With crisp potatoes','Mains',1900),
  ('Mushroom risotto','Parmesan and thyme','Mains',1700),
  ('Olive oil cake','With whipped cream','Sweets',900),
  ('Fresh lemonade','Made each morning','Drinks',500)
) AS s WHERE NOT EXISTS (SELECT 1 FROM menu);
