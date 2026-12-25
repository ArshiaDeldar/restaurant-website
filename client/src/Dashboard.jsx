import { useEffect, useState } from "react";
import { api, money } from "./api.js";

const STEPS = ["new", "cooking", "ready", "done"];
const LABELS = {
  new: "Received",
  cooking: "Cooking",
  ready: "Ready for pickup",
  done: "Picked up",
};

export default function Dashboard({ user, onExpired }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const load = () =>
      api("/me/dashboard", { token: user.token })
        .then((d) => {
          setData(d);
          setError("");
        })
        .catch((e) => (e.status === 401 ? onExpired() : setError(e.message)));
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [user.token]);

  return (
    <>
      <h1>Hello, {user.name}</h1>
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      {!data && !error && <p>Loading your dashboard…</p>}
      {data && (
        <>
          <h2>Your orders</h2>
          {!data.orders.length && (
            <p>
              No orders yet. <a href="#menu">See the menu</a>
            </p>
          )}
          {data.orders.map((o) => (
            <div className="ticket" key={o.id}>
              <b>
                Order #{o.id}, {money(o.total_cents)}
              </b>
              <p>
                {new Date(o.created_at).toLocaleString()}
                <br />
                {o.items.map((i) => `${i.qty} × ${i.name}`).join(", ")}
              </p>
              {o.status === "cancelled" ? (
                <b>Cancelled</b>
              ) : (
                <ol className="steps">
                  {STEPS.map((s, n) => (
                    <li
                      key={s}
                      className={n <= STEPS.indexOf(o.status) ? "on" : ""}
                      aria-current={s === o.status ? "step" : undefined}
                    >
                      {LABELS[s]}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          ))}
          <h2>Your bookings</h2>
          {!data.bookings.length && (
            <p>
              No bookings yet. <a href="#book">Book a table</a>
            </p>
          )}
          {data.bookings.map((b) => (
            <div className="ticket" key={b.id}>
              <b>
                {b.date} at {b.time}
              </b>
              <p>
                {b.guests} guests. Status: {b.status}
              </p>
            </div>
          ))}
        </>
      )}
    </>
  );
}
