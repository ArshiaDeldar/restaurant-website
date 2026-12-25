import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { labelTime, todayInput } from '../format.js';

const EMPTY = {
  customerName: '',
  phone: '',
  email: '',
  partySize: 2,
  date: todayInput(),
  time: '',
  occasion: '',
  notes: '',
};

export default function ReservePage() {
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [day, setDay] = useState({ loading: true, closed: false, message: '', slots: [] });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function setField(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  useEffect(() => {
    let live = true;
    setDay((current) => ({ ...current, loading: true }));
    api(`/api/bookings/availability?date=${form.date}`)
      .then((data) => {
        if (!live) return;
        setDay({ loading: false, closed: data.closed, message: data.message || '', slots: data.slots || [] });
      })
      .catch((err) => {
        if (!live) return;
        setDay({ loading: false, closed: false, message: '', slots: [] });
        setError(err.message);
      });
    return () => {
      live = false;
    };
  }, [form.date]);

  useEffect(() => {
    const selected = day.slots.find((slot) => slot.time === form.time);
    if (form.time && (!selected || selected.past || selected.seatsLeft < form.partySize)) {
      setForm((current) => ({ ...current, time: '' }));
    }
  }, [day.slots, form.partySize, form.time]);

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (!form.time) {
      setError('Pick a time that still has room.');
      return;
    }
    setBusy(true);
    try {
      const data = await api('/api/bookings', { method: 'POST', body: form });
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
        <p className="scribble">the book by the host stand</p>
        <h1>Book a table</h1>
        <p className="lede">
          Up to eight people, held for about two hours. More than that, call (555) 014-1998 and ask Rosa.
          Your reservation code is private. It is not a public waitlist.
        </p>
      </header>

      <form className="form-card reserve-card" onSubmit={submit}>
        <div className="reserve-top">
          <label>
            Date
            <input type="date" value={form.date} min={todayInput()} onChange={(event) => setField('date', event.target.value)} required />
          </label>
          <label>
            Party
            <input
              type="number"
              min="1"
              max="8"
              value={form.partySize}
              onChange={(event) => setField('partySize', Number(event.target.value))}
              required
            />
          </label>
        </div>

        <fieldset className="slot-field">
          <legend>Time</legend>
          {day.loading && <p className="waiting">Checking the book…</p>}
          {!day.loading && day.closed && <p className="closed-note">{day.message}</p>}
          {!day.loading && !day.closed && (
            <div className="slot-grid">
              {day.slots.map((slot) => {
                const blocked = slot.past || slot.seatsLeft < form.partySize;
                const tight = !blocked && slot.seatsLeft <= 8;
                return (
                  <button
                    type="button"
                    key={slot.time}
                    className={`slot${form.time === slot.time ? ' on' : ''}${tight ? ' tight' : ''}`}
                    disabled={blocked}
                    onClick={() => setField('time', slot.time)}
                  >
                    <span>{labelTime(slot.time)}</span>
                    <small>{slot.past ? 'too soon' : blocked ? 'full' : `${slot.seatsLeft} seats`}</small>
                  </button>
                );
              })}
            </div>
          )}
        </fieldset>

        <div className="occasion-row">
          {[
            ['', 'Just supper'],
            ['date', 'A date'],
            ['birthday', 'Birthday'],
            ['anniversary', 'Anniversary'],
          ].map(([value, label]) => (
            <button
              type="button"
              key={label}
              className={form.occasion === value ? 'on' : ''}
              onClick={() => setField('occasion', value)}
            >
              {label}
            </button>
          ))}
        </div>

        <label>
          Name
          <input value={form.customerName} onChange={(event) => setField('customerName', event.target.value)} autoComplete="name" required />
        </label>
        <div className="reserve-top">
          <label>
            Phone
            <input value={form.phone} onChange={(event) => setField('phone', event.target.value)} autoComplete="tel" required />
          </label>
          <label>
            Email <span>optional</span>
            <input type="email" value={form.email} onChange={(event) => setField('email', event.target.value)} autoComplete="email" />
          </label>
        </div>
        <label>
          Note <span>high chair, a quiet corner, the wobbly chair on purpose</span>
          <textarea value={form.notes} onChange={(event) => setField('notes', event.target.value)} maxLength={400} rows={3} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn basil" type="submit" disabled={busy || day.closed || day.loading}>
          {busy ? 'Saving the table…' : 'Hold the table'}
        </button>
      </form>
    </section>
  );
}
