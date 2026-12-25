import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getPool } from '../db.js';
import { HttpError, wrap } from '../http.js';

const router = Router();

router.post('/login', wrap(async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!email || !password) throw new HttpError(400, 'Email and password, both of them.');

  const found = await getPool().query(
    'SELECT id, email, name, role, password_hash FROM users WHERE email = $1',
    [email],
  );
  const user = found.rows[0];
  const ok = user && await bcrypt.compare(password, user.password_hash);
  if (!ok) throw new HttpError(401, 'That name or password does not match the book.');
  if (user.role !== 'owner') throw new HttpError(403, 'Only the owner can use the staff door.');

  const token = jwt.sign(
    { sub: user.id, email: user.email, name: user.name, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '12h' },
  );
  res.json({ token, user: { email: user.email, name: user.name, role: user.role } });
}));

router.get('/me', wrap(async (req, res) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) throw new HttpError(401, 'Staff door is locked.');
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    res.json({ user: { email: payload.email, name: payload.name, role: payload.role } });
  } catch {
    throw new HttpError(401, 'That key does not fit anymore. Sign in again.');
  }
}));

export default router;
