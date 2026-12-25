import { createContext, useContext, useEffect, useMemo, useState } from 'react';

const CartContext = createContext(null);
const KEY = 'rosa_bag';

export function CartProvider({ children }) {
  const [items, setItems] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(items));
  }, [items]);

  const api = useMemo(() => {
    const count = items.reduce((sum, item) => sum + item.quantity, 0);
    const totalCents = items.reduce((sum, item) => sum + item.priceCents * item.quantity, 0);
    return {
      items,
      count,
      totalCents,
      add(dish) {
        setItems((prev) => {
          const found = prev.find((item) => item.id === dish.id);
          if (found) {
            return prev.map((item) => (
              item.id === dish.id ? { ...item, quantity: Math.min(12, item.quantity + 1) } : item
            ));
          }
          return [...prev, { id: dish.id, name: dish.name, priceCents: dish.priceCents, quantity: 1 }];
        });
      },
      setQty(id, quantity) {
        setItems((prev) => prev
          .map((item) => (item.id === id ? { ...item, quantity } : item))
          .filter((item) => item.quantity > 0));
      },
      clear() {
        setItems([]);
      },
    };
  }, [items]);

  return <CartContext.Provider value={api}>{children}</CartContext.Provider>;
}

export function useCart() {
  const cart = useContext(CartContext);
  if (!cart) throw new Error('Cart is missing');
  return cart;
}
