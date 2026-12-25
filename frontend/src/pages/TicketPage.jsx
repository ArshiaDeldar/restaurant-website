import { useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { BOOKING_FLOW, ORDER_FLOW, labelTime, money, prettyCode, prettyDate, prettyWhen } from '../format.js';

export default function TicketPage() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const initial = (params.get('code') || '').toUpperCase();
  const [code, setCode] = useState(initial);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(Boolean(initial));
  const fresh = Boolean(location.state?.fresh);

  useEffect(() => {
    const query = (params.get('code') || '').trim();
    if (!query) {
      setResult(null);
      setLoading(false);
      return undefined;
    }
    let live = true;
    setLoading(true);
    setError('');
    api(`/api/tickets/${encodeURIComponent(query)}`)
      .then((data) => {
        if (live) setResult(data);
      })
      .catch((err) => {
        if (!live) return;
        setResult(null);
        setError(err.message);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [params]);

  function lookup(event) {
    event.preventDefault();
    const next = code.trim().toUpperCase();
    if (!next) return;
    setParams({ code: next });
  }

  return (
    <section>
      <header className="page-head">
        <p className="scribble">codes start with R for supper, T for a table</p>
        <h1>Find a ticket</h1>
        <p className="lede">
          Orders and reservations stay off the public site. If you have the code, you can see the ticket.
          If you do not, the kitchen will not read it out to a stranger.
        </p>
      </header>

      <form className="lookup" onSubmit={lookup}>
        <label>
          Ticket code
          <input
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            placeholder="R-7K2MQ"
            autoCapitalize="characters"
            spellCheck="false"
          />
        </label>
        <button className="btn cobalt" type="submit">Look it up</button>
      </form>

      {loading && <p className="waiting">Flipping through the spindle…</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {result?.kind === 'order' && <OrderTicket ticket={result.ticket} fresh={fresh} />}
      {result?.kind === 'booking' && <BookingTicket ticket={result.ticket} fresh={fresh} />}
    </section>
  );
}

function OrderTicket({ ticket, fresh }) {
  const label = ORDER_FLOW.find(([status]) => status === ticket.status)?.[1] || ticket.status;
  return (
    <article className={`ticket status-${ticket.status}`}>
      {fresh && <p className="fresh-note">Write this down. It is the only key to the order.</p>}
      <header>
        <p>Order {prettyCode(ticket.code)}</p>
        <strong>{label}</strong>
      </header>
      <p className="ticket-who">{ticket.customerName} · {ticket.phone}</p>
      <p className="ticket-meta">
        {ticket.fulfillment === 'delivery' ? `Delivery · ${ticket.address}` : 'Pickup at the Calder Street window'}
        {' · '}
        {prettyWhen(ticket.createdAt)}
      </p>
      <ul>
        {ticket.items.map((item) => (
          <li key={`${item.name}-${item.quantity}`}>
            <span>{item.quantity} × {item.name}</span>
            <span>{money(item.priceCents * item.quantity)}</span>
          </li>
        ))}
      </ul>
      <p className="receipt-total"><span>Total</span><strong>{money(ticket.totalCents)}</strong></p>
      {ticket.notes && <p className="ticket-note">Note: {ticket.notes}</p>}
      <button type="button" className="btn ghost no-print" onClick={() => window.print()}>Print ticket</button>
    </article>
  );
}

function BookingTicket({ ticket, fresh }) {
  const label = BOOKING_FLOW.find(([status]) => status === ticket.status)?.[1] || ticket.status;
  return (
    <article className={`ticket booking status-${ticket.status}`}>
      {fresh && <p className="fresh-note">The table is on the book. Keep this code.</p>}
      <header>
        <p>Table {prettyCode(ticket.code)}</p>
        <strong>{label}</strong>
      </header>
      <p className="ticket-who">{ticket.customerName} · party of {ticket.partySize}</p>
      <p className="ticket-meta">
        {prettyDate(ticket.date)} · {labelTime(ticket.time)} · about {ticket.holdMinutes} minutes
      </p>
      <p className="ticket-meta">{ticket.phone}{ticket.occasion ? ` · ${ticket.occasion}` : ''}</p>
      {ticket.notes && <p className="ticket-note">Note: {ticket.notes}</p>}
      <button type="button" className="btn ghost no-print" onClick={() => window.print()}>Print ticket</button>
    </article>
  );
}
