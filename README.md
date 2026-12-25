# Rosa's Kitchen

Needs Node 20.6+ and PostgreSQL 13+.

1. Create the database: `createdb rosas`
2. Backend: `cd server && cp .env.example .env`
   Fill in DATABASE_URL, a strong OWNER_PASSWORD and a long random JWT_SECRET.
   Then `npm install && npm start` (tables and sample dishes are created automatically).
3. Frontend, in a second terminal: `cd client && npm install && npm run dev`
4. Open http://localhost:5173. The owner panel is at http://localhost:5173/#admin

Before going live: replace the sample dishes, prices, time slots (in both server/index.js and client/src/main.jsx)
and 30-seat limit; set the server's TZ to the restaurant's time zone; serve over HTTPS;
host `client/dist` (`npm run build`) with `/api` forwarded to the backend.
If behind a proxy, set Express `trust proxy` so rate limits apply per visitor.

## Accounts and access

- Visitors can read the menu. Ordering, booking and the dashboard need a customer account.
- Customers see only their own orders and bookings. The `/api/admin` routes need the owner role.
- Customer sessions last 7 days, the owner's 8 hours. There is no password reset or email verification yet.
