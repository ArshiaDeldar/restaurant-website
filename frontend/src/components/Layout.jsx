import { NavLink, Outlet } from 'react-router-dom';
import { useCart } from '../cart.jsx';

export default function Layout() {
  const { count } = useCart();
  return (
    <>
      <div className="top">
        <div className="checker" aria-hidden="true" />
        <header className="site-header">
          <NavLink to="/" className="brand" end>
            <span className="brand-mark" aria-hidden="true">R</span>
            <span>
              <strong>Rosa's Kitchen</strong>
              <em>Calder Street</em>
            </span>
          </NavLink>
          <nav className="nav">
            <NavLink to="/menu">Menu</NavLink>
            <NavLink to="/reserve">Tables</NavLink>
            <NavLink to="/order">
              The bag
              {count > 0 && <span className="bag-count">{count}</span>}
            </NavLink>
            <NavLink to="/ticket">Find a ticket</NavLink>
          </nav>
        </header>
      </div>
      <main>
        <Outlet />
      </main>
      <footer className="site-footer">
        <div className="checker" aria-hidden="true" />
        <div className="footer-grid">
          <div>
            <p className="brand-name">Rosa's Kitchen</p>
            <p>418 Calder Street<br />Between the laundromat and the violin shop</p>
            <p><a href="tel:+15550141998">(555) 014-1998</a></p>
          </div>
          <div>
            <p className="kicker">Hours</p>
            <p>Tue–Thu, 11:30–9:30</p>
            <p>Fri–Sat, 11:30–10:30</p>
            <p>Sunday, 12–8</p>
            <p>Monday, burners off</p>
          </div>
          <div>
            <p className="kicker">Last seating</p>
            <p>Ninety minutes before close. The room holds 36, and a table is yours for about two hours.</p>
            <NavLink to="/admin" className="staff-link">Staff door</NavLink>
          </div>
        </div>
      </footer>
    </>
  );
}
