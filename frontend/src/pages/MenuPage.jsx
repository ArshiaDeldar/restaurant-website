import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useCart } from '../cart.jsx';
import { GLAZES, money } from '../format.js';
import { useMenu } from '../useMenu.js';

export default function MenuPage() {
  const { categories, loading, error } = useMenu();
  const { add, count } = useCart();
  const [justAdded, setJustAdded] = useState(null);
  const eightySixed = categories.flatMap((category) => category.items).filter((item) => !item.available);

  function addDish(dish) {
    add(dish);
    setJustAdded(dish.id);
    window.setTimeout(() => setJustAdded((current) => (current === dish.id ? null : current)), 900);
  }

  return (
    <section>
      <header className="page-head">
        <p className="scribble">written in pencil, priced in ink</p>
        <h1>The menu</h1>
        <p className="lede">
          Pasta is sauced when you order it. If a dish wears an 86, the kitchen is out. It will be back when it is back.
        </p>
      </header>

      {loading && <p className="waiting">The menu is walking over.</p>}
      {error && <p className="error">{error}</p>}

      {categories.length > 0 && (
        <nav className="catbar" aria-label="Menu categories">
          {categories.map((category, index) => (
            <a key={category.id} className={`chip glaze-${GLAZES[index % GLAZES.length]}`} href={`#${category.slug}`}>
              {category.name}
            </a>
          ))}
        </nav>
      )}

      {eightySixed.length > 0 && (
        <p className="eighty-six">
          <strong>86 today:</strong> {eightySixed.map((item) => item.name).join(' · ')}
        </p>
      )}

      {categories.map((category, index) => (
        <section key={category.id} id={category.slug} className={`menu-block glaze-${GLAZES[index % GLAZES.length]}`}>
          <header className="menu-head">
            <h2>{category.name}</h2>
            <p>{category.blurb}</p>
          </header>
          <ul className="dishes">
            {category.items.map((item) => (
              <li key={item.id} className={item.available ? 'dish' : 'dish is-out'}>
                <div className="dish-main">
                  <h3>{item.name}</h3>
                  <p>{item.description}</p>
                  {item.tags.length > 0 && (
                    <p className="tags">{item.tags.join(' · ')}</p>
                  )}
                </div>
                <div className="dish-side">
                  <span className="price">{money(item.priceCents)}</span>
                  {item.available ? (
                    <button type="button" className="add-btn" onClick={() => addDish(item)}>
                      {justAdded === item.id ? 'In the bag' : 'Add'}
                    </button>
                  ) : (
                    <span className="stamp-86">86</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {count > 0 && (
        <Link className="bag-dock" to="/order">
          Bag is ready · {count} {count === 1 ? 'dish' : 'dishes'}
        </Link>
      )}
    </section>
  );
}
