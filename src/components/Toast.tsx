'use client';

import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

type ToastVariant = 'success' | 'error' | 'info';

interface ToastMessage {
  id: string;
  message: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  showToast: (message: string, variant?: ToastVariant, durationMs?: number) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, variant: ToastVariant = 'info', durationMs = 4200) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-2), { id, message, variant }]);
      setTimeout(() => dismiss(id), durationMs);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {/* Material-style top-floating Snackbar on mobile (clear of bottom nav & FloatingCartBar), top-right on desktop */}
      <div
        className="no-print fixed top-[68px] inset-x-3 md:inset-x-auto md:top-4 md:right-4 z-50 flex flex-col items-center md:items-end gap-2 md:max-w-sm pointer-events-none"
        aria-live="polite"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`animate-app-enter pointer-events-auto flex w-full max-w-md items-center gap-2.5 rounded-2xl border px-4 py-3 shadow-xl backdrop-blur-md text-xs sm:text-sm transition-all ${
              toast.variant === 'error'
                ? 'bg-[#FDF4F2]/96 border-red-300 text-red-900'
                : toast.variant === 'success'
                ? 'bg-[#2B0E12]/95 md:bg-[#FCF5EB]/96 border-[#45030D]/40 md:border-[#45030D]/30 text-[#FCF5EB] md:text-[#2B0E12]'
                : 'bg-[#2B0E12]/92 md:bg-[#FCF5EB]/96 border-[#8C5214]/35 md:border-[#8C5214]/25 text-[#FCF5EB] md:text-[#2B0E12]'
            }`}
          >
            {toast.variant === 'success' && (
              <CheckCircle2 className="w-4 h-4 text-[#E2AA58] md:text-[#45030D] shrink-0" />
            )}
            {toast.variant === 'error' && (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            {toast.variant === 'info' && (
              <Info className="w-4 h-4 text-[#E2AA58] md:text-[#8C5214] shrink-0" />
            )}
            <p className="flex-1 leading-snug font-medium">{toast.message}</p>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              className="rounded-full p-1 opacity-70 hover:opacity-100"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used inside ToastProvider');
  }
  return ctx;
}
