import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api, clearToken, getToken, saveToken, setUnauthorizedHandler } from '../api';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(Boolean(getToken()));
  const [authError, setAuthError] = useState('');
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      setAuthError('');
      setAuthLoading(false);
      navigate('/sign-in', { replace: true, state: { from: location.pathname } });
    });
    return () => setUnauthorizedHandler(null);
  }, [navigate, location.pathname]);

  const refreshUser = useCallback(async () => {
    setAuthError('');
    try {
      const current = await api.me();
      if (!current || !['student', 'maintenance', 'admin'].includes(current.role)) {
        throw new Error('The server did not return a valid user role.');
      }
      setUser(current);
      return current;
    } catch (error) {
      if (error.status !== 401) setAuthError(error.message);
      throw error;
    }
  }, []);

  useEffect(() => {
    let active = true;
    if (!getToken()) {
      setAuthLoading(false);
      return () => { active = false; };
    }
    // Bootstrap uses /auth/me; non-401 failures keep the JWT for an explicit retry.
    api.me()
      .then(current => {
        if (!active) return;
        if (!current || !['student', 'maintenance', 'admin'].includes(current.role)) {
          setAuthError('The server did not return a valid user role.');
        } else {
          setUser(current);
        }
      })
      .catch(error => {
        if (active && error.status !== 401) setAuthError(error.message);
      })
      .finally(() => { if (active) setAuthLoading(false); });
    return () => { active = false; };
  }, []);

  const authenticate = async (details, method) => {
    const result = await method(details);
    if (!result?.token) throw new Error('The server did not return a sign-in token.');
    saveToken(result.token);
    // The signed-in role comes from the authoritative /auth/me endpoint.
    return refreshUser();
  };

  const signIn = credentials => authenticate(credentials, api.signIn);
  const signUp = details => authenticate(details, api.signUp);

  const signOut = () => {
    clearToken();
    setUser(null);
    setAuthError('');
    navigate('/', { replace: true });
  };

  return <AuthContext.Provider value={{
    user, authLoading, authError, refreshUser, signIn, signUp, signOut
  }}>{children}</AuthContext.Provider>;
}
