import { useEffect, useState } from 'react';
import { api } from './api';

export function useMenu() {
  const [state, setState] = useState({ loading: true, error: '', categories: [] });

  useEffect(() => {
    let live = true;
    api('/api/menu')
      .then((data) => {
        if (live) setState({ loading: false, error: '', categories: data.categories });
      })
      .catch((error) => {
        if (live) setState({ loading: false, error: error.message, categories: [] });
      });
    return () => {
      live = false;
    };
  }, []);

  return state;
}
