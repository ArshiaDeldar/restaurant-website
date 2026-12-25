import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useCart } from '../cart.jsx';
import { money } from '../format.js';

const EMPTY = {
  customerName: '',
  phone: '',
  email: '',
  notes: '',
  fulfillment: 'pickup',
  address: '',
};

export default function OrderPage() {
  const cart = useCart();
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function setField(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await api('/api/orders', {
        method: 'POST',
        body: {
          ...form,
          items: cart.items.map((item) => ({ menuItemId: item.id, quantity: item.quantity })),
        },
      });
      cart.clear();
      navigate(`/ticket?code=${data.ticket.code}`, { state: { fresh: true } });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <header className="page-head">
        <p className="scribble">the ticket stays in your pocket</p>
        <h1>Place an order</h1>
        <p className="lede">
          Orders are private. We do not post names or dishes anywhere a stranger can scroll.
          You get a code. The kitchen gets the ticket. That is the whole audience.
        </p>
      </header>

      <div className="split">
        <div className="receipt">
          <p className="kicker">The bag</p>
          {cart.items.length === 0 ? (
            <div className="empty-bag">
              <p>Nothing in here but a crumb.</p>
              <Link className="btn tomato" to="/menu">Go read the menu</Link>
            </div>
          ) : (
            <ul className="lines">
              {cart.items.map((item) => (
                <li key={item.id}>
                  <div>
                    <strong>{item.name}</strong>
                    <span>{money(item.priceCents)}</span>
                  </div>
                  <div className="stepper">
                    <button type="button" onClick={() => cart.setQty(item.id, item.quantity - 1)} aria-label={`Remove one ${item.name}`}>−</button>
                    <span>{item.quantity}</span>
                    <button type="button" onClick={() => cart.setQty(item.id, Math.min(12, item.quantity + 1))} aria-label={`Add one ${item.name}`}>+</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <p className="receipt-total">
            <span>To pay at the window</span>
            <strong>{money(cart.totalCents)}</strong>
          </p>
          <p className="fine">We take the card or the cash when the food is in your hands. This page does not charge you.</p>
        </div>

        <form className="form-card" onSubmit={submit}>
          <div className="switch" role="group" aria-label="Pickup or delivery">
            <button type="button" className={form.fulfillment === 'pickup' ? 'on' : ''} onClick={() => setField('fulfillment', 'pickup')}>
              Pickup
            </button>
            <button type="button" className={form.fulfillment === 'delivery' ? 'on' : ''} onClick={() => setField('fulfillment', 'delivery')}>
              Delivery
            </button>
          </div>
          <p className="fine">
            {form.fulfillment === 'pickup'
              ? 'Calder Street window. Check the ticket code when you want to know if it is ready.'
              : 'Inside Calder, 8th, the river, and the laundromat. Plan on about forty minutes.'}
          </p>
          <label>
            Name
            <input value={form.customerName} onChange={(event) => setField('customerName', event.target.value)} autoComplete="name" required />
          </label>
          <label>
            Phone
            <input value={form.phone} onChange={(event) => setField('phone', event.target.value)} autoComplete="tel" required />
          </label>
          <label>
            Email <span>optional, for a copy of the code</span>
            <input type="email" value={form.email} onChange={(event) => setField('email', event.target.value)} autoComplete="email" />
          </label>
          {form.fulfillment === 'delivery' && (
            <label>
              Address
              <input value={form.address} onChange={(event) => setField('address', event.target.value)} autoComplete="street-address" required />
            </label>
          )}
          <label>
            Note for the kitchen <span>allergies, no cheese, extra bread</span>
            <textarea value={form.notes} onChange={(event) => setField('notes', event.target.value)} maxLength={400} rows={3} />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn tomato" type="submit" disabled={busy || cart.items.length === 0}>
            {busy ? 'Writing the ticket…' : 'Send it to the kitchen'}
          </button>
        </form>
      </div>
    </section>
  );
}
