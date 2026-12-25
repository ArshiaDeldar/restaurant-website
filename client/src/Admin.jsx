import { useEffect, useState } from 'react';
import { api, money } from './api.js';

export default function Admin() {
  const [token, setToken] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [edit, setEdit] = useState(null);

  const call = async (path, opts = {}) => {
    try { setError(''); return await api('/admin' + path, { ...opts, token }); }
    catch (e) { setError(e.message); if (e.status === 401) setToken(''); }
  };
  const load = async () => { const d = await call('/data'); if (d) setData(d); };
  useEffect(() => {
    if (!token) return;
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, [token]);

  const login = async e => {
    e.preventDefault();
    try { setToken((await api('/admin/login', { body: { password: e.target.password.value } })).token); setError(''); }
    catch (x) { setError(x.message); }
  };
  if (!token) return <form className="card" onSubmit={login}>
    <h1>Owner sign in</h1>{error && <p className="notice">{error}</p>}
    <label>Password<input name="password" type="password" required /></label><button>Sign in</button>
  </form>;

  const status = (kind, row, options) => <select value={row.status} aria-label="Status"
    onChange={async e => { await call(`/${kind}/${row.id}`, { method: 'PATCH', body: { status: e.target.value } }); load(); }}>
    {options.map(o => <option key={o}>{o}</option>)}</select>;

  const save = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const body = { ...f, price_cents: Math.round(f.price * 100), available: f.available === 'on' };
    const ok = await call(edit ? '/menu/' + edit.id : '/menu', { method: edit ? 'PUT' : 'POST', body });
    if (ok) { setEdit(null); e.target.reset(); load(); }
  };

  return <div className="admin">
    <h1>Today in the kitchen</h1>{error && <p className="notice">{error}</p>}
    <button onClick={() => { setToken(''); setData(null); }}>Sign out</button>
    <h2>Orders</h2>
    {data?.orders.map(o => <div className="row" key={o.id}>
      <span><b>#{o.id} {o.name}</b>, {o.phone}<br />{o.items.map(i => `${i.qty} × ${i.name}`).join(', ')} ({money(o.total_cents)}){o.notes && <><br />Note: {o.notes}</>}</span>
      {status('orders', o, ['new', 'cooking', 'ready', 'done', 'cancelled'])}
    </div>)}
    <h2>Upcoming bookings</h2>
    {data?.bookings.map(b => <div className="row" key={b.id}>
      <span><b>{b.date} at {b.time}</b><br />{b.name}, {b.guests} guests, {b.phone}</span>
      {status('bookings', b, ['confirmed', 'seated', 'cancelled'])}
    </div>)}
    <h2>Menu</h2>
    {data?.menu.map(d => <div className="row" key={d.id}>
      <span>{d.name}, {money(d.price_cents)}{!d.available && ' (hidden)'}</span><button onClick={() => setEdit(d)}>Edit</button>
    </div>)}
    <form className="card" key={edit?.id || 'new'} onSubmit={save}>
      <h2>{edit ? 'Edit dish' : 'Add a dish'}</h2>
      <label>Name<input name="name" defaultValue={edit?.name} required /></label>
      <label>Description<input name="description" defaultValue={edit?.description} /></label>
      <label>Category<input name="category" defaultValue={edit?.category} required /></label>
      <label>Price ($)<input name="price" type="number" step="0.01" min="0.01" defaultValue={edit && edit.price_cents / 100} required /></label>
      <label className="check"><input name="available" type="checkbox" defaultChecked={edit?.available ?? true} />Show on menu</label>
      <button>Save dish</button>
      {edit && <button type="button" onClick={() => setEdit(null)}>Cancel</button>}
    </form>
  </div>;
}
