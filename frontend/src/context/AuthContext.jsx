import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api, clearToken, getToken, saveToken, setUnauthorizedHandler } from '../api';

const AuthContext = createContext(null);
const IDLE_TIMEOUT_MS = 3 * 60 * 1000;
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

  useEffect(() => {
    if (!user) return undefined;

    let idleTimer;
    let expired = false;
    let lastActivityAt = Date.now();
    const expireSession = () => {
      if (expired) return;
      expired = true;
      clearToken();
      setUser(null);
      setAuthError('');
      navigate('/sign-in', { replace: true });
    };
    const scheduleExpiry = () => {
      window.clearTimeout(idleTimer);
      const remaining = IDLE_TIMEOUT_MS - (Date.now() - lastActivityAt);
      if (remaining <= 0) {
        expireSession();
        return;
      }
      idleTimer = window.setTimeout(expireSession, remaining);
    };
    const recordActivity = () => {
      lastActivityAt = Date.now();
      scheduleExpiry();
    };
    const checkAfterVisibilityChange = () => {
      if (document.visibilityState === 'visible') scheduleExpiry();
    };
    const activityEvents = ['pointerdown', 'keydown', 'mousemove', 'touchstart', 'scroll'];

    activityEvents.forEach(eventName =>
      window.addEventListener(eventName, recordActivity, { passive: true })
    );
    document.addEventListener('visibilitychange', checkAfterVisibilityChange);
    scheduleExpiry();

    return () => {
      window.clearTimeout(idleTimer);
      activityEvents.forEach(eventName =>
        window.removeEventListener(eventName, recordActivity)
      );
      document.removeEventListener('visibilitychange', checkAfterVisibilityChange);
    };
  }, [user, navigate]);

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
