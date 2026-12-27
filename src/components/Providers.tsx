'use client';

import React, { useEffect } from 'react';
import { AuthProvider } from '@/context/AuthContext';
import { CatalogProvider } from '@/context/CatalogContext';
import { CartProvider } from '@/context/CartContext';
import { ToastProvider } from '@/components/Toast';
import { DialogProvider } from '@/components/ConfirmDialog';
import { PwaInstallProvider } from '@/components/PwaInstallProvider';

export function Providers({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    if (process.env.NODE_ENV === 'production') {
      navigator.serviceWorker
        .register('/sw.js')
        .then((reg) => reg.update().catch(() => {}))
        .catch(() => {});
    } else {
      // Unregister stale dev service workers and clear old caches so localhost always shows fresh assets
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((r) => r.unregister().catch(() => {}));
      });
      if ('caches' in window) {
        caches.keys().then((keys) => {
          keys.forEach((k) => caches.delete(k).catch(() => {}));
        });
      }
    }
  }, []);

  return (
    <ToastProvider>
      <DialogProvider>
        <AuthProvider>
          <CatalogProvider>
            <CartProvider>
              <PwaInstallProvider>{children}</PwaInstallProvider>
            </CartProvider>
          </CatalogProvider>
        </AuthProvider>
      </DialogProvider>
    </ToastProvider>
  );
}
