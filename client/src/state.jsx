import { createContext, useContext, useEffect, useState } from 'react';

const AuthContext = createContext(null);
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

export async function api(path, options = {}) {
  const token = localStorage.getItem('commonplace-token');
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers
    }
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.message || 'The request could not be completed.');
  }
  return response.status === 204 ? null : response.json();
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!localStorage.getItem('commonplace-token')) {
      setLoading(false);
      return;
    }
    api('/auth/me').then(({ user: current }) => setUser(current)).catch(() => {
      localStorage.removeItem('commonplace-token');
    }).finally(() => setLoading(false));
  }, []);

  async function authenticate(path, values) {
    const result = await api(path, { method: 'POST', body: JSON.stringify(values) });
    localStorage.setItem('commonplace-token', result.token);
    setUser(result.user);
  }

  function signOut() {
    localStorage.removeItem('commonplace-token');
    setUser(null);
  }

  return <AuthContext.Provider value={{ user, loading, login: (values) => authenticate('/auth/login', values), register: (values) => authenticate('/auth/register', values), signOut }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}