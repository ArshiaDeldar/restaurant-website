# Rosa's Kitchen

A small restaurant site for Rosa's on Calder Street: the public menu, private order tickets, table bookings, and an owner-only staff door.

- Frontend: React and Vite
- Backend: Node.js, Express, and PostgreSQL

If `DATABASE_URL` is empty, the API boots a real PostgreSQL cluster in `backend/data/pg` (localhost only). Point `DATABASE_URL` at your own server when you want that instead.

## Run it

```powershell
npm install
npm run setup
npm run dev
```

- Site: http://localhost:5173
- API: http://localhost:4000

The first start downloads PostgreSQL binaries and can take a minute.

## Staff door

Open http://localhost:5173/admin

The owner account is created on first boot from `backend/.env`:

- Email: `rosa@rosaskitchen.local`
- Password: `SundayGravy!`

Change `OWNER_EMAIL` and `OWNER_PASSWORD` before the first boot if you want different credentials. Later edits to the password do not reset an account that already exists. Delete `backend/data/pg` to start the database over.

## What guests can do

- Read the menu and add dishes to a bag
- Place a pickup or delivery order and receive a private code (orders are not listed publicly)
- Book a table up to 45 days out, for parties of 1–8, when the room still has seats
- Look up an order or a reservation with its code

Monday is closed. A table is held for about two hours, and the room seats 36.
