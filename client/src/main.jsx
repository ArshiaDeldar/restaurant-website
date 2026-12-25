import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import Auth from "./Auth.jsx";
import Dashboard from "./Dashboard.jsx";
import Admin from "./Admin.jsx";
import { api, money } from "./api.js";
import "./style.css";

const fields = (e) => Object.fromEntries(new FormData(e.target));

function App() {
  const [page, setPage] = useState(location.hash.slice(1) || "menu");
  const [menu, setMenu] = useState([]);
  const [cart, setCart] = useState({});
  const [msg, setMsg] = useState("");
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("rosa-user"));
    } catch {
      return null;
    }
  });
  const signIn = (u) => {
    setUser(u);
    setMsg("");
    try {
      u
        ? localStorage.setItem("rosa-user", JSON.stringify(u))
        : localStorage.removeItem("rosa-user");
    } catch {}
  };
  const signOut = () => {
    signIn(null);
    setCart({});
  };

  useEffect(() => {
    const go = () => {
      setPage(location.hash.slice(1) || "menu");
      setMsg("");
    };
    addEventListener("hashchange", go);
    return () => removeEventListener("hashchange", go);
  }, []);
  useEffect(() => {
    if (page === "menu")
      api("/menu")
        .then(setMenu)
        .catch((e) => setMsg(e.message));
  }, [page]);

  const add = (id, n) =>
    setCart((c) => ({
      ...c,
      [id]: Math.min(20, Math.max(0, (c[id] || 0) + n)),
    }));
  const lines = menu.filter((d) => cart[d.id]);
  const total = lines.reduce((s, d) => s + d.price_cents * cart[d.id], 0);
  const run = (fn) => async (e) => {
    e.preventDefault();
    setMsg("");
    try {
      await fn(e);
    } catch (x) {
      if (x.status === 401) signIn(null);
      setMsg(x.message);
    }
  };

  const sendOrder = run(async (e) => {
    const r = await api("/orders", {
      token: user.token,
      body: {
        ...fields(e),
        items: lines.map((d) => ({ id: d.id, qty: cart[d.id] })),
      },
    });
    setCart({});
    setMsg(`Order #${r.id} sent. Follow it on your dashboard.`);
    e.target.reset();
  });
  const book = run(async (e) => {
    const f = fields(e);
    await api("/bookings", {
      token: user.token,
      body: { ...f, guests: Number(f.guests) },
    });
    e.target.reset();
    setMsg("Your table is booked. See you soon!");
  });
  return (
    <>
      <header>
        <a className="logo" href="#menu">
          Rosa’s Kitchen
        </a>
        <nav>
          {[
            ["menu", "Menu"],
            ["book", "Book a table"],
            ["account", "My dashboard"],
          ].map(([k, label]) => (
            <a
              key={k}
              href={"#" + k}
              aria-current={page === k ? "page" : undefined}
            >
              {label}
            </a>
          ))}
          {user && <button onClick={signOut}>Sign out</button>}
        </nav>
      </header>
      <div className="awning" />
      <main>
        {msg && (
          <p className="notice" role="status">
            {msg}
          </p>
        )}
        {page === "menu" && (
          <>
            <h1>Come hungry.</h1>
            <div className="split">
              <div>
                {[...new Set(menu.map((d) => d.category))].map((cat) => (
                  <section key={cat}>
                    <h2>{cat}</h2>
                    {menu
                      .filter((d) => d.category === cat)
                      .map((d) => (
                        <div className="dish" key={d.id}>
                          <div>
                            <strong>{d.name}</strong>
                            <p>{d.description}</p>
                          </div>
                          <span>{money(d.price_cents)}</span>
                          <button
                            onClick={() => add(d.id, 1)}
                            aria-label={"Add " + d.name}
                          >
                            Add
                          </button>
                        </div>
                      ))}
                  </section>
                ))}
              </div>
              <aside>
                <h2>Your order</h2>
                {!lines.length && <p>Add a dish to start an order.</p>}
                {lines.map((d) => (
                  <p className="line" key={d.id}>
                    {cart[d.id]} × {d.name}
                    <button
                      onClick={() => add(d.id, -1)}
                      aria-label={"Remove one " + d.name}
                    >
                      −
                    </button>
                  </p>
                ))}
                {!!lines.length && !user && (
                  <>
                    <b>Total {money(total)}</b>
                    <p>
                      <a href="#account">Sign in to place your order</a>
                    </p>
                  </>
                )}
                {!!lines.length && user && (
                  <form onSubmit={sendOrder}>
                    <b>Total {money(total)}</b>
                    <input
                      name="name"
                      defaultValue={user?.name}
                      placeholder="Your name"
                      aria-label="Your name"
                      required
                    />
                    <input
                      name="phone"
                      type="tel"
                      defaultValue={user?.phone}
                      placeholder="Phone"
                      aria-label="Phone"
                      required
                    />
                    <textarea
                      name="notes"
                      placeholder="Allergies or notes"
                      aria-label="Allergies or notes"
                      maxLength="300"
                    />
                    <button>Send pickup order</button>
                  </form>
                )}
              </aside>
            </div>
          </>
        )}
        {(page === "book" || page === "account") && !user && (
          <Auth onSignIn={signIn} />
        )}
        {page === "book" && user && (
          <form className="card" onSubmit={book}>
            <h1>Save a seat</h1>
            <label>
              Name
              <input name="name" defaultValue={user.name} required />
            </label>
            <label>
              Phone
              <input
                name="phone"
                type="tel"
                defaultValue={user.phone}
                required
              />
            </label>
            <label>
              Date
              <input
                name="date"
                type="date"
                min={new Date().toLocaleDateString("en-CA")}
                required
              />
            </label>
            <label>
              Time
              <select name="time">
                {["12:00", "13:30", "17:30", "19:00", "20:30"].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label>
              Guests (up to 8)
              <input
                name="guests"
                type="number"
                min="1"
                max="8"
                defaultValue="2"
                required
              />
            </label>
            <button>Book table</button>
          </form>
        )}
        {page === "account" && user && (
          <Dashboard key={user.token} user={user} onExpired={signOut} />
        )}
        {page === "admin" && <Admin />}
      </main>
      <footer>
        Rosa’s Kitchen. <a href="#admin">Owner sign in</a>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
