import { createContext, useContext, useState, useEffect } from 'react';
import { jwtDecode } from 'jwt-decode';
import { apiPost, apiGet } from '../api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('ocotillio_token');
    if (token) {
      try {
        const decoded = jwtDecode(token);
        if (decoded.exp * 1000 < Date.now()) {
          localStorage.removeItem('ocotillio_token');
          localStorage.removeItem('ocotillio_user');
        } else {
          const stored = localStorage.getItem('ocotillio_user');
          if (stored) setUser(JSON.parse(stored));
        }
      } catch {
        localStorage.removeItem('ocotillio_token');
        localStorage.removeItem('ocotillio_user');
      }
    }
    setLoading(false);
  }, []);

  async function login(email, password) {
    const data = await apiPost('/auth/login', { email, password });
    localStorage.setItem('ocotillio_token', data.token);
    localStorage.setItem('ocotillio_user', JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  }

  function logout() {
    localStorage.removeItem('ocotillio_token');
    localStorage.removeItem('ocotillio_user');
    setUser(null);
  }

  async function refreshUser() {
    const data = await apiGet('/client/me');
    const updated = {
      ...user,
      ...data,
    };
    localStorage.setItem('ocotillio_user', JSON.stringify(updated));
    setUser(updated);
    return updated;
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
