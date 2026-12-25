import { useEffect, useState } from 'react';
import { api, clearToken, getToken, setToken } from '../api.js';
import { BOOKING_FLOW, GLAZES, ORDER_FLOW, labelTime, money, prettyCode, prettyDate, prettyWhen } from '../format.js';

export default function AdminPage() {
  const [unlocked, setUnlocked] = useState(Boolean(getToken()));
  if (!unlocked) return <Login onIn={() => setUnlocked(true)} />;
  return <Desk onLock={() => { clearToken(); setUnlocked(false); }} />;
}

function Login({ onIn }) {
  const [email, setEmail] = useState('rosa@rosaskitchen.local');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await api('/api/auth/login', { method: 'POST', body: { email, password } });
      setToken(data.token);
      onIn();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="door">
      <p className="scribble">staff only · wipe your feet</p>
      <h1>The kitchen door.</h1>
      <p className="lede">Orders, the book, and the menu live back here. Guests do not get a key.</p>
      <form className="form-card" onSubmit={submit}>
        <label>
          Email
          <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" required />
        </label>
        <label>
          Password
          <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn tomato" type="submit" disabled={busy}>{busy ? 'Checking the book…' : 'Unlock'}</button>
        <p className="fine">Local owner login ships as rosa@rosaskitchen.local / SundayGravy! Change it in backend/.env before the first boot if you want a different one.</p>
      </form>
    </section>
  );
}

function Desk({ onLock }) {
  const [tab, setTab] = useState('orders');
  const [stats, setStats] = useState(null);
  const [orders, setOrders] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [categories, setCategories] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function reload() {
    try {
      const [nextStats, nextOrders, nextBookings, nextMenu] = await Promise.all([
        api('/api/admin/stats', { auth: true }),
        api('/api/admin/orders', { auth: true }),
        api('/api/admin/bookings', { auth: true }),
        api('/api/admin/menu', { auth: true }),
      ]);
      setStats(nextStats);
      setOrders(nextOrders.orders);
      setBookings(nextBookings.bookings);
      setCategories(nextMenu.categories);
      setError('');
    } catch (err) {
      if (err.status === 401) onLock();
      else setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    reload();
  }, []);

  async function setOrderStatus(id, status) {
    await api(`/api/admin/orders/${id}`, { method: 'PATCH', auth: true, body: { status } });
    await reload();
  }

  async function setBookingStatus(id, status) {
    await api(`/api/admin/bookings/${id}`, { method: 'PATCH', auth: true, body: { status } });
    await reload();
  }

  return (
    <section className="desk">
      <header className="desk-head">
        <div>
          <p className="scribble">owner's desk</p>
          <h1>Tonight's paper</h1>
        </div>
        <button type="button" className="btn ghost" onClick={onLock}>Lock the door</button>
      </header>
      {error && <p className="error" role="alert">{error}</p>}
      {loading && <p className="waiting">Counting tickets…</p>}
      {stats && (
        <div className="stat-row">
          <article className="glaze-tomato"><strong>{stats.open_orders}</strong><span>open orders</span></article>
          <article className="glaze-basil"><strong>{stats.upcoming_bookings}</strong><span>tables still coming</span></article>
          <article className="glaze-saffron"><strong>{money(stats.today_cents)}</strong><span>written today</span></article>
          <article className="glaze-plum"><strong>{stats.eighty_sixed}</strong><span>dishes 86'd</span></article>
        </div>
      )}
      <div className="tabs" role="tablist">
        <button type="button" className={tab === 'orders' ? 'on' : ''} onClick={() => setTab('orders')}>Kitchen tickets</button>
        <button type="button" className={tab === 'bookings' ? 'on' : ''} onClick={() => setTab('bookings')}>The book</button>
        <button type="button" className={tab === 'menu' ? 'on' : ''} onClick={() => setTab('menu')}>Menu</button>
      </div>

      {tab === 'orders' && (
        <div className="ticket-grid">
          {orders.length === 0 && <p className="waiting">No orders yet. The spindle is empty.</p>}
          {orders.map((order) => (
            <article key={order.id} className={`kticket status-${order.status}`}>
              <header>
                <strong>{prettyCode(order.code)}</strong>
                <span>{prettyWhen(order.createdAt)}</span>
              </header>
              <p className="ticket-who">{order.customerName} · {order.phone}</p>
              <p className="ticket-meta">{order.fulfillment === 'delivery' ? `Delivery · ${order.address}` : 'Pickup'}</p>
              <ul>
                {order.items.map((item) => (
                  <li key={`${order.id}-${item.name}`}>{item.quantity} × {item.name}</li>
                ))}
              </ul>
              {order.notes && <p className="ticket-note">{order.notes}</p>}
              <p className="price">{money(order.totalCents)}</p>
              <div className="flow">
                {ORDER_FLOW.map(([status, label]) => (
                  <button
                    type="button"
                    key={status}
                    className={order.status === status ? 'on' : ''}
                    onClick={() => setOrderStatus(order.id, status).catch((err) => setError(err.message))}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}

      {tab === 'bookings' && (
        <div className="ticket-grid">
          {bookings.length === 0 && <p className="waiting">No tables on the book for today or ahead.</p>}
          {bookings.map((booking) => (
            <article key={booking.id} className={`kticket booking status-${booking.status}`}>
              <header>
                <strong>{prettyCode(booking.code)}</strong>
                <span>{prettyDate(booking.date)} · {labelTime(booking.time)}</span>
              </header>
              <p className="ticket-who">{booking.customerName} · party of {booking.partySize}</p>
              <p className="ticket-meta">{booking.phone}{booking.occasion ? ` · ${booking.occasion}` : ''}</p>
              {booking.notes && <p className="ticket-note">{booking.notes}</p>}
              <div className="flow">
                {BOOKING_FLOW.map(([status, label]) => (
                  <button
                    type="button"
                    key={status}
                    className={booking.status === status ? 'on' : ''}
                    onClick={() => setBookingStatus(booking.id, status).catch((err) => setError(err.message))}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}

      {tab === 'menu' && (
        <MenuEditor categories={categories} onChange={reload} onError={setError} />
      )}
    </section>
  );
}

function MenuEditor({ categories, onChange, onError }) {
  const [categoryName, setCategoryName] = useState('');
  const [categoryBlurb, setCategoryBlurb] = useState('');
  const [draft, setDraft] = useState(blankItem(categories[0]?.id || ''));
  const [editing, setEditing] = useState(null);

  useEffect(() => {
    if (!draft.categoryId && categories[0]) {
      setDraft((current) => ({ ...current, categoryId: categories[0].id }));
    }
  }, [categories, draft.categoryId]);

  async function addCategory(event) {
    event.preventDefault();
    try {
      await api('/api/admin/categories', {
        method: 'POST',
        auth: true,
        body: { name: categoryName, blurb: categoryBlurb },
      });
      setCategoryName('');
      setCategoryBlurb('');
      await onChange();
    } catch (err) {
      onError(err.message);
    }
  }

  async function saveItem(event) {
    event.preventDefault();
    const body = {
      ...draft,
      categoryId: Number(draft.categoryId),
      priceCents: Math.round(Number(draft.price) * 100),
      tags: draft.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
    };
    try {
      if (editing) {
        await api(`/api/admin/items/${editing}`, { method: 'PATCH', auth: true, body });
      } else {
        await api('/api/admin/items', { method: 'POST', auth: true, body });
      }
      setEditing(null);
      setDraft(blankItem(draft.categoryId));
      await onChange();
    } catch (err) {
      onError(err.message);
    }
  }

  function editItem(item, categoryId) {
    setEditing(item.id);
    setDraft({
      categoryId,
      name: item.name,
      description: item.description,
      price: (item.priceCents / 100).toFixed(2),
      tags: item.tags.join(', '),
      available: item.available,
      featured: item.featured,
    });
  }

  async function toggle(item, patch) {
    try {
      await api(`/api/admin/items/${item.id}`, { method: 'PATCH', auth: true, body: patch });
      await onChange();
    } catch (err) {
      onError(err.message);
    }
  }

  async function removeItem(item) {
    try {
      await api(`/api/admin/items/${item.id}`, { method: 'DELETE', auth: true });
      await onChange();
    } catch (err) {
      onError(err.message);
    }
  }

  return (
    <div className="menu-admin">
      <form className="form-card" onSubmit={saveItem}>
        <h2>{editing ? 'Rewrite a dish' : 'Add a dish'}</h2>
        <label>
          Category
          <select value={draft.categoryId} onChange={(event) => setDraft({ ...draft, categoryId: event.target.value })}>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>{category.name}</option>
            ))}
          </select>
        </label>
        <label>
          Name
          <input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} required />
        </label>
        <label>
          Description
          <textarea value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} rows={3} required />
        </label>
        <div className="reserve-top">
          <label>
            Price (USD)
            <input value={draft.price} onChange={(event) => setDraft({ ...draft, price: event.target.value })} inputMode="decimal" required />
          </label>
          <label>
            Tags <span>comma separated</span>
            <input value={draft.tags} onChange={(event) => setDraft({ ...draft, tags: event.target.value })} />
          </label>
        </div>
        <div className="check-row">
          <label className="check"><input type="checkbox" checked={draft.available} onChange={(event) => setDraft({ ...draft, available: event.target.checked })} /> On the menu</label>
          <label className="check"><input type="checkbox" checked={draft.featured} onChange={(event) => setDraft({ ...draft, featured: event.target.checked })} /> On tonight's board</label>
        </div>
        <div className="hero-actions">
          <button className="btn tomato" type="submit">{editing ? 'Save the rewrite' : 'Add the dish'}</button>
          {editing && (
            <button
              className="btn ghost"
              type="button"
              onClick={() => { setEditing(null); setDraft(blankItem(draft.categoryId)); }}
            >
              Cancel edit
            </button>
          )}
        </div>
      </form>

      {categories.map((category, index) => (
        <section key={category.id} className={`menu-block glaze-${GLAZES[index % GLAZES.length]}`}>
          <header className="menu-head">
            <h2>{category.name}</h2>
            <p>{category.blurb}</p>
          </header>
          <ul className="admin-dishes">
            {category.items.map((item) => (
              <li key={item.id}>
                <div>
                  <strong>{item.name}</strong>
                  <span>{money(item.priceCents)}{item.featured ? ' · board' : ''}{item.available ? '' : ' · 86'}</span>
                </div>
                <div className="flow">
                  <button type="button" onClick={() => editItem(item, category.id)}>Edit</button>
                  <button type="button" onClick={() => toggle(item, { available: !item.available })}>
                    {item.available ? '86 it' : 'Bring it back'}
                  </button>
                  <button type="button" onClick={() => removeItem(item)}>Delete</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <form className="form-card" onSubmit={addCategory}>
        <h2>New category</h2>
        <label>
          Name
          <input value={categoryName} onChange={(event) => setCategoryName(event.target.value)} required />
        </label>
        <label>
          Blurb
          <input value={categoryBlurb} onChange={(event) => setCategoryBlurb(event.target.value)} />
        </label>
        <button className="btn cobalt" type="submit">Add category</button>
      </form>
    </div>
  );
}

function blankItem(categoryId) {
  return {
    categoryId,
    name: '',
    description: '',
    price: '',
    tags: '',
    available: true,
    featured: false,
  };
}
