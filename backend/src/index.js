import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { startDatabase } from './db.js';
import { asyncHandler } from './http.js';
import authRoutes from './routes/auth.js';
import publicRoutes from './routes/public.js';
import adminRoutes from './routes/admin.js';

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16) {
  console.error('Set JWT_SECRET in backend/.env before starting.');
  process.exit(1);
}

const app = express();
app.disable('x-powered-by');
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '200kb' }));

app.get('/api/health', (req, res) => {
  res.json({ ok: true, kitchen: "Rosa's" });
});
app.use('/api/auth', authRoutes);
app.use('/api', publicRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Nothing plated at that address.' });
});
app.use(asyncHandler);

const port = Number(process.env.PORT || 4000);

await startDatabase();
app.listen(port, () => {
  console.log(`Rosa's Kitchen API   http://localhost:${port}`);
  console.log(`Staff email           ${process.env.OWNER_EMAIL}`);
});
