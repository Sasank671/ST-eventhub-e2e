import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TOKEN_KEY, USER_KEY, api, onUnauthorized } from './api.js';

const AuthContext = createContext(null);

function readStoredUser() {
  try {
    return localStorage.getItem(TOKEN_KEY) ? JSON.parse(localStorage.getItem(USER_KEY)) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser);
  const navigate = useNavigate();

  const clear = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setUser(null);
  }, []);

  useEffect(() => {
    onUnauthorized(() => {
      clear();
      navigate('/login?expired=1', { replace: true });
    });
  }, [clear, navigate]);

  // Re-check a stored session once on load; a rejected token logs the user out via onUnauthorized.
  useEffect(() => {
    if (localStorage.getItem(TOKEN_KEY)) api('/auth/me').catch(() => {});
  }, []);

  const signIn = useCallback(({ token, user: u }) => {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(u));
    setUser(u);
  }, []);

  return <AuthContext.Provider value={{ user, signIn, signOut: clear }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
