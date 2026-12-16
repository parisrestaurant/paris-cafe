'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  User,
  GoogleAuthProvider,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { getClientAuth, getClientDb } from '@/lib/firebase/client';
import { CafeOrder, LoyaltyAccount, UserProfile } from '@/types';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  loyalty: LoyaltyAccount | null;
  latestOrder: CafeOrder | null;
  loading: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<UserProfile | null>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  getToken: (forceRefresh?: boolean) => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';

  if (code === 'auth/unauthorized-domain') {
    return `Domain "${host}" is not authorized in Firebase Authentication. Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains, or open via localhost.`;
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Google sign-in was cancelled.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while contacting Google Sign-In. Please check your connection.';
  }
  if (err instanceof Error) return err.message;
  return 'Google sign-in failed.';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loyalty, setLoyalty] = useState<LoyaltyAccount | null>(null);
  const [latestOrder, setLatestOrder] = useState<CafeOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const pickDisplayOrder = useCallback((orders: CafeOrder[]): CafeOrder | null => {
    if (!orders.length) return null;
    const activeOrder = orders.find(
      (o) => !['Completed', 'Cancelled'].includes(o.status)
    );
    return activeOrder || orders[0];
  }, []);

  const syncWithServer = useCallback(async (user: User): Promise<UserProfile | null> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Authentication failed.');
        setProfile(null);
        setLoyalty(null);
        return null;
      }
      setAuthError(null);
      setProfile(data.user);
      setLoyalty(data.loyalty);
      return data.user as UserProfile;
    } catch {
      setAuthError('Unable to reach Paris Cafe authentication service.');
      return null;
    } finally {
      clearTimeout(timer);
    }
  }, []);

  useEffect(() => {
    const auth = getClientAuth();
    const db = getClientDb();
    let unsubUser: (() => void) | null = null;
    let unsubLoyalty: (() => void) | null = null;
    let unsubOrders: (() => void) | null = null;
    let ordersPoll: ReturnType<typeof setInterval> | null = null;

    // Safety net so mobile views never hang forever in loading state
    const safetyTimer = setTimeout(() => {
      setLoading(false);
    }, 12000);

    // Handle mobile redirect sign-in result if returning from Google
    getRedirectResult(auth).catch((err) => {
      if (err) setAuthError(mapFirebaseAuthError(err));
    });

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubUser) {
        unsubUser();
        unsubUser = null;
      }
      if (unsubLoyalty) {
        unsubLoyalty();
        unsubLoyalty = null;
      }
      if (unsubOrders) {
        unsubOrders();
        unsubOrders = null;
      }
      if (ordersPoll) {
        clearInterval(ordersPoll);
        ordersPoll = null;
      }

      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setLoyalty(null);
        setLatestOrder(null);
        setLoading(false);
        clearTimeout(safetyTimer);
        return;
      }

      try {
        await syncWithServer(user);

        unsubUser = onSnapshot(
          doc(db, 'users', user.uid),
          (snap) => {
            if (snap.exists()) {
              setProfile(snap.data() as UserProfile);
            }
          },
          () => {}
        );

        unsubLoyalty = onSnapshot(
          doc(db, 'loyalty_accounts', user.uid),
          (snap) => {
            if (snap.exists()) {
              setLoyalty(snap.data() as LoyaltyAccount);
            }
          },
          () => {}
        );

        const fetchLatestOrder = async () => {
          try {
            const token = await user.getIdToken();
            const res = await fetch('/api/orders', {
              headers: { Authorization: `Bearer ${token}` },
            });
            if (res.ok) {
              const data = await res.json();
              setLatestOrder(pickDisplayOrder((data.orders || []) as CafeOrder[]));
            }
          } catch {
            // ignore transient order lookup error
          }
        };

        fetchLatestOrder();

        const ordersQ = query(
          collection(db, 'orders'),
          where('customerId', '==', user.uid)
        );
        unsubOrders = onSnapshot(
          ordersQ,
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as CafeOrder)
              .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
            setLatestOrder(pickDisplayOrder(list));
          },
          () => {
            if (!ordersPoll) {
              ordersPoll = setInterval(fetchLatestOrder, 8000);
            }
          }
        );
      } finally {
        setLoading(false);
        clearTimeout(safetyTimer);
      }
    });

    return () => {
      clearTimeout(safetyTimer);
      unsubAuth();
      if (unsubUser) unsubUser();
      if (unsubLoyalty) unsubLoyalty();
      if (unsubOrders) unsubOrders();
      if (ordersPoll) clearInterval(ordersPoll);
    };
  }, [syncWithServer, pickDisplayOrder]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    const auth = getClientAuth();
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    try {
      const cred = await signInWithPopup(auth, provider);
      return await syncWithServer(cred.user);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        await signInWithRedirect(auth, provider);
        return null;
      }
      const message = mapFirebaseAuthError(err);
      setAuthError(message);
      throw new Error(message);
    }
  }, [syncWithServer]);

  const signOut = useCallback(async () => {
    const auth = getClientAuth();
    await firebaseSignOut(auth);
    setProfile(null);
    setLoyalty(null);
    setLatestOrder(null);
    setAuthError(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (firebaseUser) {
      await syncWithServer(firebaseUser);
    }
  }, [firebaseUser, syncWithServer]);

  const getToken = useCallback(
    async (forceRefresh = false) => {
      if (!firebaseUser) return null;
      return firebaseUser.getIdToken(forceRefresh);
    },
    [firebaseUser]
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        loyalty,
        latestOrder,
        loading,
        authError,
        signInWithGoogle,
        signOut,
        refreshProfile,
        getToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
