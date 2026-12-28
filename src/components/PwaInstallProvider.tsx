'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { usePathname } from 'next/navigation';
import { Download, PlusSquare, Share, Sparkles, X } from 'lucide-react';
import { BrandMark } from './BrandMark';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface PwaInstallContextValue {
  isInstalled: boolean;
  isIos: boolean;
  canPromptNatively: boolean;
  promptInstall: () => Promise<'accepted' | 'dismissed' | 'ios' | 'unavailable'>;
}

const PwaInstallContext = createContext<PwaInstallContextValue>({
  isInstalled: false,
  isIos: false,
  canPromptNatively: false,
  promptInstall: async () => 'unavailable',
});

export function usePwaInstall() {
  return useContext(PwaInstallContext);
}

const DISMISS_KEY = 'paris_cafe_pwa_dismissed_at';
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function PwaInstallProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/';
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [bannerVisible, setBannerVisible] = useState(false);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  const [manualTipOpen, setManualTipOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const nav = window.navigator as Navigator & { standalone?: boolean };
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean(nav.standalone);
    const iosDevice =
      /iPad|iPhone|iPod/.test(window.navigator.userAgent) &&
      !('MSStream' in window);

    const isDismissedRecently = () => {
      try {
        const raw = window.localStorage.getItem(DISMISS_KEY);
        if (!raw) return false;
        const ts = Number(raw);
        return Number.isFinite(ts) && Date.now() - ts < DISMISS_TTL_MS;
      } catch {
        return false;
      }
    };

    const initTimer = window.setTimeout(() => {
      setIsInstalled(standalone);
      setIsIos(iosDevice);
    }, 0);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      if (!standalone && !isDismissedRecently()) {
        // Show the 1-click install popup only when the browser guarantees a native install prompt
        window.setTimeout(() => {
          setBannerVisible(true);
        }, 2500);
      }
    };

    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setBannerVisible(false);
      setIosGuideOpen(false);
      setManualTipOpen(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      window.clearTimeout(initTimer);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const dismissBanner = useCallback(() => {
    setBannerVisible(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }
  }, []);

  const promptInstall = useCallback(async () => {
    if (isInstalled) return 'accepted';

    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setIsInstalled(true);
          setBannerVisible(false);
        } else {
          dismissBanner();
        }
        setDeferredPrompt(null);
        return choice.outcome;
      } catch {
        setDeferredPrompt(null);
      }
    }

    if (isIos) {
      setBannerVisible(false);
      setIosGuideOpen(true);
      return 'ios';
    }

    setBannerVisible(false);
    setManualTipOpen(true);
    return 'unavailable';
  }, [deferredPrompt, dismissBanner, isInstalled, isIos]);

  const value = useMemo<PwaInstallContextValue>(
    () => ({
      isInstalled,
      isIos,
      canPromptNatively: Boolean(deferredPrompt),
      promptInstall,
    }),
    [deferredPrompt, isInstalled, isIos, promptInstall]
  );

  const isExcludedRoute =
    pathname.startsWith('/admin') ||
    pathname.startsWith('/kot') ||
    pathname.startsWith('/pos') ||
    pathname.startsWith('/staff') ||
    pathname === '/cart';

  const showPopup =
    bannerVisible &&
    Boolean(deferredPrompt) &&
    !isInstalled &&
    !isExcludedRoute;

  return (
    <PwaInstallContext.Provider value={value}>
      {children}

      {/* Friendly "Regular Customer" PWA Install Popup */}
      {showPopup && (
        <div
          role="dialog"
          aria-label="Install Paris Cafe app"
          className="no-print animate-app-enter fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:inset-x-auto md:right-5 md:bottom-5 z-40 mx-auto max-w-sm rounded-3xl border border-[#E2AA58]/40 bg-[#45030D] p-4 text-[#FCF5EB] shadow-[0_18px_46px_-12px_rgba(43,14,18,0.55)]"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FCF5EB] p-1.5 shadow-xs">
              <BrandMark className="h-8 w-8" />
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#E2AA58]">
                    <Sparkles className="w-3 h-3" />
                    Regular Customer?
                  </p>
                  <p className="font-display text-lg font-semibold leading-tight text-[#FCF5EB]">
                    Install Paris Café App
                  </p>
                </div>
                <button
                  type="button"
                  onClick={dismissBanner}
                  aria-label="Dismiss install prompt"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#F5DFC2]/75 hover:bg-white/10 hover:text-[#FCF5EB]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[11px] leading-relaxed text-[#F5DFC2]/85">
                Get one-tap access to our menu, loyalty stamps, and instant Order Ready alerts right from your home screen.
              </p>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    promptInstall();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#E2AA58] px-4 py-2 text-xs font-bold text-[#2B0E12] hover:bg-[#F5DFC2] transition-colors tap-press"
                >
                  <Download className="w-3.5 h-3.5" />
                  Install App
                </button>
                <button
                  type="button"
                  onClick={dismissBanner}
                  className="rounded-full px-3 py-2 text-xs font-semibold text-[#F5DFC2]/80 hover:text-[#FCF5EB]"
                >
                  Not now
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* iOS Safari Add-to-Home-Screen Guide */}
      {iosGuideOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#2B0E12]/50 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setIosGuideOpen(false)}
        >
          <div
            role="dialog"
            aria-label="Install Paris Cafe on iPhone or iPad"
            className="w-full max-w-sm rounded-t-[28px] sm:rounded-3xl border border-[#8C5214]/25 bg-[#FCF5EB] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold text-[#2B0E12]">
                Add to Home Screen
              </h2>
              <button
                type="button"
                onClick={() => setIosGuideOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full text-[#6A4B42] hover:bg-[#F5DFC2]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ol className="space-y-3 text-xs sm:text-sm text-[#4A322C]">
              <li className="flex items-center gap-3 rounded-2xl bg-[#F5DFC2]/55 p-3">
                <Share className="w-5 h-5 text-[#45030D] shrink-0" />
                <span>
                  Tap the <strong>Share</strong> button in Safari&apos;s toolbar.
                </span>
              </li>
              <li className="flex items-center gap-3 rounded-2xl bg-[#F5DFC2]/55 p-3">
                <PlusSquare className="w-5 h-5 text-[#45030D] shrink-0" />
                <span>
                  Scroll down and choose <strong>Add to Home Screen</strong>.
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setIosGuideOpen(false)}
              className="w-full rounded-full bg-[#45030D] py-3 text-xs font-semibold text-[#FCF5EB] hover:bg-[#2B0E12]"
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {/* Fallback guide when browser menu install is required */}
      {manualTipOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#2B0E12]/50 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setManualTipOpen(false)}
        >
          <div
            role="dialog"
            aria-label="Install Paris Cafe App"
            className="w-full max-w-sm rounded-t-[28px] sm:rounded-3xl border border-[#8C5214]/25 bg-[#FCF5EB] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold text-[#2B0E12]">
                Install Paris Café
              </h2>
              <button
                type="button"
                onClick={() => setManualTipOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full text-[#6A4B42] hover:bg-[#F5DFC2]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs sm:text-sm text-[#4A322C] leading-relaxed">
              Open your browser menu (<strong>⋮</strong>) and tap{' '}
              <strong>Install app</strong> or <strong>Add to Home screen</strong> to keep Paris Café one tap away.
            </p>
            <button
              type="button"
              onClick={() => setManualTipOpen(false)}
              className="w-full rounded-full bg-[#45030D] py-3 text-xs font-semibold text-[#FCF5EB] hover:bg-[#2B0E12]"
            >
              Okay
            </button>
          </div>
        </div>
      )}
    </PwaInstallContext.Provider>
  );
}
