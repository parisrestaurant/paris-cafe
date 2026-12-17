'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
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
import {
  playOrderReadyChime,
  requestBrowserNotificationPermission,
  showOrderBrowserNotification,
  unlockOrderReadyAudio,
} from '@/lib/orderAlerts';
import { useToast } from '@/components/Toast';
import { OrderReadyPopup } from '@/components/OrderReadyPopup';
import { AppNotification, CafeOrder, LoyaltyAccount, UserProfile } from '@/types';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  loyalty: LoyaltyAccount | null;
  latestOrder: CafeOrder | null;
  notifications: AppNotification[];
  potentialNotifications: AppNotification[];
  unreadNotificationCount: number;
  alertsEnabled: boolean;
  loading: boolean;
  signingIn: boolean;
  syncingProfile: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<UserProfile | null>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  markNotificationRead: (id?: string) => Promise<void>;
  clearNotifications: (id?: string) => Promise<void>;
  toggleAlerts: () => Promise<void>;
  retrySync: () => Promise<UserProfile | null>;
  getToken: (forceRefresh?: boolean) => Promise<string | null>;
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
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
  const { showToast } = useToast();
  const pathname = usePathname();
  const isOperationalRoute = Boolean(
    pathname?.startsWith('/admin') ||
      pathname?.startsWith('/kot') ||
      pathname?.startsWith('/staff')
  );
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loyalty, setLoyalty] = useState<LoyaltyAccount | null>(null);
  const [latestOrder, setLatestOrder] = useState<CafeOrder | null>(null);
  const [readyPopupOrder, setReadyPopupOrder] = useState<CafeOrder | null>(null);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [potentialNotifications, setPotentialNotifications] = useState<AppNotification[]>([]);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const [alertsEnabled, setAlertsEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [syncingProfile, setSyncingProfile] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const syncingRef = useRef(false);
  const prevOrderStatusesRef = useRef<Map<string, string>>(new Map());
  const ordersInitializedRef = useRef(false);
  const readyAlertedIdsRef = useRef<Set<string>>(new Set());
  const alertsEnabledRef = useRef(true);
  const isOperationalRouteRef = useRef(isOperationalRoute);
  const readyPopupOrderRef = useRef<CafeOrder | null>(null);
  const notificationsRef = useRef<AppNotification[]>([]);
  const potentialNotificationsRef = useRef<AppNotification[]>([]);
  const showToastRef = useRef(showToast);

  useEffect(() => {
    alertsEnabledRef.current = alertsEnabled;
  }, [alertsEnabled]);

  useEffect(() => {
    isOperationalRouteRef.current = isOperationalRoute;
  }, [isOperationalRoute]);

  useEffect(() => {
    readyPopupOrderRef.current = readyPopupOrder;
  }, [readyPopupOrder]);

  useEffect(() => {
    notificationsRef.current = notifications;
  }, [notifications]);

  useEffect(() => {
    potentialNotificationsRef.current = potentialNotifications;
  }, [potentialNotifications]);

  useEffect(() => {
    showToastRef.current = showToast;
  }, [showToast]);

  useEffect(() => {
    const handleUnlock = () => {
      unlockOrderReadyAudio();
    };
    window.addEventListener('pointerdown', handleUnlock, { once: true, passive: true });
    window.addEventListener('keydown', handleUnlock, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        if (window.localStorage.getItem('paris_cafe_order_alerts') === 'off') {
          setAlertsEnabled(false);
        }
      } catch {
        // ignore storage errors
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const processOrderAlerts = useCallback((orders: CafeOrder[]) => {
    const triggerReadyAlert = (order: CafeOrder) => {
      if (readyAlertedIdsRef.current.has(order.id)) return;
      const seenKey = `paris_cafe_ready_seen_${order.id}_${order.updatedAt || ''}`;
      try {
        if (window.sessionStorage.getItem(seenKey) === '1') {
          readyAlertedIdsRef.current.add(order.id);
          return;
        }
        window.sessionStorage.setItem(seenKey, '1');
      } catch {
        // ignore storage restrictions
      }

      readyAlertedIdsRef.current.add(order.id);
      if (!isOperationalRouteRef.current) {
        setReadyPopupOrder(order);
      }
      showToastRef.current(
        `Order ${order.orderNumber} is Ready! Please collect from the counter.`,
        'success',
        8000
      );
      if (alertsEnabledRef.current) {
        playOrderReadyChime();
        showOrderBrowserNotification({
          title: `Order ${order.orderNumber} Is Ready!`,
          body: 'Freshly prepared and waiting for you at Paris Cafe, Madikeri.',
          url: `/orders/${order.id}`,
          tag: `order-ready-${order.id}`,
        });
      }
    };

    const isInitialLoad = !ordersInitializedRef.current;
    const nowMs = Date.now();

    orders.forEach((o) => {
      const prev = prevOrderStatusesRef.current.get(o.id);
      if (readyPopupOrderRef.current?.id === o.id && o.status !== 'Ready') {
        setReadyPopupOrder(null);
      }

      if (o.status === 'Ready') {
        const transitionedToReady = !isInitialLoad && prev && prev !== 'Ready';
        const updatedMs = Date.parse(o.updatedAt || o.createdAt || '');
        const recentlyReadyOnResume =
          isInitialLoad && Number.isFinite(updatedMs) && nowMs - updatedMs < 180_000;

        if (transitionedToReady || recentlyReadyOnResume) {
          triggerReadyAlert(o);
        }
      }
      prevOrderStatusesRef.current.set(o.id, o.status);
    });

    ordersInitializedRef.current = true;
  }, []);

  const fetchUserNotifications = useCallback(async (userObj: User) => {
    try {
      let token = await userObj.getIdToken();
      let res = await fetch('/api/notifications', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (res.status === 401) {
        token = await userObj.getIdToken(true);
        res = await fetch('/api/notifications', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
      }
      if (!res.ok) return;
      const data = await res.json().catch(() => ({}));
      setNotifications((data.notifications || []) as AppNotification[]);
      setPotentialNotifications((data.potential || []) as AppNotification[]);
      setUnreadNotificationCount(Number(data.unreadCount || 0));
    } catch {
      // ignore transient notification errors
    }
  }, []);

  const pickDisplayOrder = useCallback((orders: CafeOrder[]): CafeOrder | null => {
    if (!orders.length) return null;
    const activeOrder = orders.find(
      (o) => !['Completed', 'Cancelled'].includes(o.status)
    );
    return activeOrder || orders[0];
  }, []);

  const syncWithServer = useCallback(
    async (user: User, throwOnError = false): Promise<UserProfile | null> => {
      syncingRef.current = true;
      setSyncingProfile(true);
      let lastError = 'Unable to sync your Paris Cafe account. Please retry.';

      try {
        for (let attempt = 0; attempt < 3; attempt++) {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 15000);
          try {
            const forceRefresh = attempt > 0;
            const token = await user.getIdToken(forceRefresh);
            const res = await fetch('/api/auth/me', {
              headers: { Authorization: `Bearer ${token}` },
              cache: 'no-store',
              signal: controller.signal,
            });
            const data = await res.json().catch(() => ({}));

            if (res.ok && data.user) {
              setAuthError(null);
              setProfile(data.user as UserProfile);
              setLoyalty((data.loyalty as LoyaltyAccount | null) ?? null);
              return data.user as UserProfile;
            }

            lastError = data.error || `Authentication failed (${res.status}).`;
            // Suspended or permanent rejection shouldn't retry
            if (res.status === 403) {
              setAuthError(lastError);
              setProfile(null);
              setLoyalty(null);
              if (throwOnError) throw new Error(lastError);
              return null;
            }
          } catch (err) {
            if (err instanceof Error && err.message === lastError) {
              throw err;
            }
            if ((err as { name?: string })?.name === 'AbortError') {
              lastError = 'Login verification timed out on this connection. Tap Retry to finish signing in.';
            } else {
              lastError = 'Unable to reach Paris Cafe authentication service.';
            }
          } finally {
            clearTimeout(timer);
          }

          if (attempt < 2) {
            await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
          }
        }

        setAuthError(lastError);
        if (throwOnError) {
          throw new Error(lastError);
        }
        return null;
      } finally {
        syncingRef.current = false;
        setSyncingProfile(false);
      }
    },
    []
  );

  useEffect(() => {
    const auth = getClientAuth();
    const db = getClientDb();
    let active = true;
    let unsubUser: (() => void) | null = null;
    let unsubLoyalty: (() => void) | null = null;
    let unsubOrders: (() => void) | null = null;
    let unsubNotifications: (() => void) | null = null;
    let ordersPoll: ReturnType<typeof setInterval> | null = null;

    // Safety net so mobile views never hang forever in initial loading state
    const safetyTimer = setTimeout(() => {
      if (active && !syncingRef.current) {
        setLoading(false);
      }
    }, 20000);

    // Wait for Firebase Auth persistence + any Google redirect return before declaring logged out
    const bootstrapPromise = (async () => {
      try {
        if (typeof auth.authStateReady === 'function') {
          await auth.authStateReady();
        }
      } catch {
        // continue with onAuthStateChanged
      }
      try {
        const result = await getRedirectResult(auth);
        if (result?.user && active) {
          setFirebaseUser(result.user);
          await syncWithServer(result.user);
        }
      } catch (err) {
        if (err && active) setAuthError(mapFirebaseAuthError(err));
      }
    })();

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      await bootstrapPromise.catch(() => {});
      if (!active) return;

      const resolvedUser = user || auth.currentUser;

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
      if (unsubNotifications) {
        unsubNotifications();
        unsubNotifications = null;
      }
      if (ordersPoll) {
        clearInterval(ordersPoll);
        ordersPoll = null;
      }

      setFirebaseUser(resolvedUser);
      if (!resolvedUser) {
        setProfile(null);
        setLoyalty(null);
        setLatestOrder(null);
        setReadyPopupOrder(null);
        setNotifications([]);
        setPotentialNotifications([]);
        setUnreadNotificationCount(0);
        ordersInitializedRef.current = false;
        prevOrderStatusesRef.current.clear();
        readyAlertedIdsRef.current.clear();
        setLoading(false);
        clearTimeout(safetyTimer);
        return;
      }

      try {
        await syncWithServer(resolvedUser);
        if (!active) return;

        unsubUser = onSnapshot(
          doc(db, 'users', resolvedUser.uid),
          (snap) => {
            if (snap.exists() && active) {
              setProfile(snap.data() as UserProfile);
            }
          },
          () => {}
        );

        unsubLoyalty = onSnapshot(
          doc(db, 'loyalty_accounts', resolvedUser.uid),
          (snap) => {
            if (snap.exists() && active) {
              setLoyalty(snap.data() as LoyaltyAccount);
            }
          },
          () => {}
        );

        const fetchLatestOrder = async () => {
          try {
            let token = await resolvedUser.getIdToken();
            let res = await fetch('/api/orders', {
              headers: { Authorization: `Bearer ${token}` },
            });
            if (res.status === 401) {
              token = await resolvedUser.getIdToken(true);
              res = await fetch('/api/orders', {
                headers: { Authorization: `Bearer ${token}` },
              });
            }
            if (res.ok && active) {
              const data = await res.json().catch(() => ({}));
              const orderList = (data.orders || []) as CafeOrder[];
              setLatestOrder(pickDisplayOrder(orderList));
              processOrderAlerts(orderList);
            }
          } catch {
            // ignore transient order lookup error
          }
        };

        fetchLatestOrder();
        fetchUserNotifications(resolvedUser);

        const ordersQ = query(
          collection(db, 'orders'),
          where('customerId', '==', resolvedUser.uid)
        );
        unsubOrders = onSnapshot(
          ordersQ,
          (snap) => {
            if (!active) return;
            const list = snap.docs
              .map((d) => d.data() as CafeOrder)
              .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
            setLatestOrder(pickDisplayOrder(list));
            processOrderAlerts(list);
            fetchUserNotifications(resolvedUser);
          },
          () => {
            if (!ordersPoll && active) {
              ordersPoll = setInterval(() => {
                fetchLatestOrder();
                fetchUserNotifications(resolvedUser);
              }, 8000);
            }
          }
        );

        const notifsQ = query(
          collection(db, 'notifications'),
          where('userId', '==', resolvedUser.uid)
        );
        unsubNotifications = onSnapshot(
          notifsQ,
          () => {
            if (active) {
              fetchUserNotifications(resolvedUser);
            }
          },
          () => {}
        );
      } finally {
        if (active) {
          setLoading(false);
          clearTimeout(safetyTimer);
        }
      }
    });

    return () => {
      active = false;
      clearTimeout(safetyTimer);
      unsubAuth();
      if (unsubUser) unsubUser();
      if (unsubLoyalty) unsubLoyalty();
      if (unsubOrders) unsubOrders();
      if (unsubNotifications) unsubNotifications();
      if (ordersPoll) clearInterval(ordersPoll);
    };
  }, [syncWithServer, pickDisplayOrder, processOrderAlerts, fetchUserNotifications]);

  const dismissReadyPopup = useCallback(() => {
    setReadyPopupOrder(null);
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setSigningIn(true);
    const auth = getClientAuth();
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    try {
      const cred = await signInWithPopup(auth, provider);
      setFirebaseUser(cred.user);
      return await syncWithServer(cred.user, true);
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
    } finally {
      setSigningIn(false);
    }
  }, [syncWithServer]);

  const signOut = useCallback(async () => {
    const auth = getClientAuth();
    await firebaseSignOut(auth);
    setFirebaseUser(null);
    setProfile(null);
    setLoyalty(null);
    setLatestOrder(null);
    setReadyPopupOrder(null);
    setNotifications([]);
    setPotentialNotifications([]);
    setUnreadNotificationCount(0);
    ordersInitializedRef.current = false;
    prevOrderStatusesRef.current.clear();
    readyAlertedIdsRef.current.clear();
    setAuthError(null);
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (firebaseUser) {
      await fetchUserNotifications(firebaseUser);
    }
  }, [firebaseUser, fetchUserNotifications]);

  const markNotificationRead = useCallback(
    async (id?: string) => {
      if (!firebaseUser) return;
      const uid = firebaseUser.uid;
      const potentialIds = potentialNotificationsRef.current.map((p) => p.id);

      if (id) {
        const nextNotifs = notificationsRef.current.filter((n) => n.id !== id);
        const nextPotential = potentialNotificationsRef.current.filter((n) => n.id !== id);
        setNotifications(nextNotifs);
        setPotentialNotifications(nextPotential);
        setUnreadNotificationCount(
          nextNotifs.filter((n) => !(n.readBy || []).includes(uid)).length +
            nextPotential.filter((n) => !(n.readBy || []).includes(uid)).length
        );
      } else {
        setNotifications([]);
        setPotentialNotifications([]);
        setUnreadNotificationCount(0);
      }

      const payload = JSON.stringify(
        id ? { id } : { markAll: true, clearAll: true, potentialIds }
      );

      try {
        let token = await firebaseUser.getIdToken();
        let res = await fetch('/api/notifications', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: payload,
        });
        if (res.status === 401) {
          token = await firebaseUser.getIdToken(true);
          res = await fetch('/api/notifications', {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: payload,
          });
        }
      } catch {
        // ignore network error; optimistic clear already applied
      }
    },
    [firebaseUser]
  );

  const clearNotifications = useCallback(
    async (id?: string) => {
      await markNotificationRead(id);
    },
    [markNotificationRead]
  );

  const toggleAlerts = useCallback(async () => {
    if (alertsEnabled) {
      setAlertsEnabled(false);
      try {
        window.localStorage.setItem('paris_cafe_order_alerts', 'off');
      } catch {
        // ignore
      }
      showToast('Order ready alerts paused', 'info');
      return;
    }

    setAlertsEnabled(true);
    try {
      window.localStorage.setItem('paris_cafe_order_alerts', 'on');
    } catch {
      // ignore
    }
    playOrderReadyChime();
    const perm = await requestBrowserNotificationPermission();
    if (perm === 'granted') {
      showToast('Order Ready sound & browser alerts enabled', 'success');
    } else if (perm === 'denied') {
      showToast('Browser popups blocked — sound & in-app alerts stay active', 'info');
    } else {
      showToast('In-app chime & alerts enabled', 'success');
    }
  }, [alertsEnabled, showToast]);

  const retrySync = useCallback(async (): Promise<UserProfile | null> => {
    const auth = getClientAuth();
    const targetUser = firebaseUser || auth.currentUser;
    if (!targetUser) return null;
    setFirebaseUser(targetUser);
    return syncWithServer(targetUser, true);
  }, [firebaseUser, syncWithServer]);

  const refreshProfile = useCallback(async () => {
    if (firebaseUser) {
      await syncWithServer(firebaseUser);
    }
  }, [firebaseUser, syncWithServer]);

  const getToken = useCallback(
    async (forceRefresh = false) => {
      const targetUser = firebaseUser || getClientAuth().currentUser;
      if (!targetUser) return null;
      return targetUser.getIdToken(forceRefresh);
    },
    [firebaseUser]
  );

  const authFetch = useCallback(
    async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const targetUser = firebaseUser || getClientAuth().currentUser;
      if (!targetUser) {
        throw new Error('Authentication required');
      }
      const makeRequest = async (forceRefresh: boolean) => {
        const token = await targetUser.getIdToken(forceRefresh);
        const headers = new Headers(init.headers);
        headers.set('Authorization', `Bearer ${token}`);
        return fetch(input, { ...init, headers });
      };
      const res = await makeRequest(false);
      if (res.status === 401) {
        return makeRequest(true);
      }
      return res;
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
        notifications,
        potentialNotifications,
        unreadNotificationCount,
        alertsEnabled,
        loading,
        signingIn,
        syncingProfile,
        authError,
        signInWithGoogle,
        signOut,
        refreshProfile,
        refreshNotifications,
        markNotificationRead,
        clearNotifications,
        toggleAlerts,
        retrySync,
        getToken,
        authFetch,
      }}
    >
      {children}
      {!isOperationalRoute && (
        <OrderReadyPopup
          key={readyPopupOrder?.id || 'none'}
          order={readyPopupOrder}
          onClose={dismissReadyPopup}
          durationMs={15000}
        />
      )}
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
