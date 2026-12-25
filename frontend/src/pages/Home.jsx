import { Link } from 'react-router-dom';
import { money } from '../format.js';
import { useMenu } from '../useMenu.js';

export default function Home() {
  const { categories, loading, error } = useMenu();
  const featured = categories
    .flatMap((category) => category.items)
    .filter((item) => item.featured && item.available)
    .slice(0, 4);

  return (
    <>
      <section className="hero">
        <div>
          <p className="scribble">open since '98 · one sauce, plenty of noise</p>
          <h1>Come in. The <em>garlic</em> is already going.</h1>
          <p className="lede">
            Rosa cooks a short menu in a 38-seat room on Calder Street. Order a private ticket
            for the window, or put your name on a table. Nothing you order shows up on a public board.
          </p>
          <div className="hero-actions">
            <Link className="btn tomato" to="/menu">Read the menu</Link>
            <Link className="btn basil" to="/reserve">Book a table</Link>
          </div>
          <ul className="facts">
            <li>
              <strong>The dented pot</strong>
              <span>Sunday gravy starts before the lunch tickets.</span>
            </li>
            <li>
              <strong>Private tickets</strong>
              <span>Only the kitchen, and whoever holds the code, can see an order.</span>
            </li>
            <li>
              <strong>The wobbly chair</strong>
              <span>Window two. People ask for it anyway.</span>
            </li>
          </ul>
        </div>
        <aside className="board">
          <p className="board-kicker">on the pass tonight</p>
          {loading && <p className="board-note">Wiping the board…</p>}
          {error && <p className="board-note">{error}</p>}
          <ul>
            {featured.map((item) => (
              <li key={item.id}>
                <span>{item.name}</span>
                <b>{money(item.priceCents)}</b>
              </li>
            ))}
          </ul>
          <Link to="/menu" className="board-link">The whole card</Link>
        </aside>
      </section>

      <section className="trio">
        <article className="info-card glaze-tomato">
          <p className="kicker">The room</p>
          <h2>Blue tile by the door, red cloths on the tables.</h2>
          <p>
            Thirty-six seats, a pass you can see, and a radio that only plays songs with a horn section.
            Big parties over eight: call. We would rather say no than squeeze you.
          </p>
        </article>
        <article className="info-card glaze-saffron">
          <p className="kicker">Ordering</p>
          <h2>Pickup at the window, or a short ride.</h2>
          <p>
            Build a bag, leave your name, and we hand you a code. Delivery stays inside Calder, 8th,
            the river, and the laundromat. About forty minutes, and we do not pretend otherwise.
          </p>
          <Link className="text-link" to="/order">Open the bag</Link>
        </article>
        <article className="info-card glaze-cobalt">
          <p className="kicker">Tables</p>
          <h2>Half-hour seatings, held for two hours.</h2>
          <p>
            Tuesday through Sunday. Monday the burners stay off and the dough rests.
            If a time says full, it is full. The book does not take walk-up promises online.
          </p>
          <Link className="text-link" to="/reserve">See open tables</Link>
        </article>
      </section>
    </>
  );
}
