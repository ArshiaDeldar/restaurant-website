import { Link, Route, Routes } from 'react-router-dom';
import { CartProvider } from './cart.jsx';
import Layout from './components/Layout.jsx';
import Home from './pages/Home.jsx';
import MenuPage from './pages/MenuPage.jsx';
import OrderPage from './pages/OrderPage.jsx';
import ReservePage from './pages/ReservePage.jsx';
import TicketPage from './pages/TicketPage.jsx';
import AdminPage from './pages/AdminPage.jsx';

export default function App() {
  return (
    <CartProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="menu" element={<MenuPage />} />
          <Route path="order" element={<OrderPage />} />
          <Route path="reserve" element={<ReservePage />} />
          <Route path="ticket" element={<TicketPage />} />
          <Route path="admin" element={<AdminPage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </CartProvider>
  );
}

function NotFound() {
  return (
    <section className="missing">
      <p className="scribble">86'd</p>
      <h1>That page is not on the menu.</h1>
      <Link className="btn tomato" to="/">Back to the door</Link>
    </section>
  );
}
