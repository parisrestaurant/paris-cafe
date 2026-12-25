'use client';

import { useEffect, useId, useRef } from 'react';

let skipNextBackCloseUntil = 0;

/**
 * Call before closing a drawer/popover/sheet because the user clicked a navigation link.
 * Prevents the synthetic `history.back()` cleanup from cancelling the route transition on mobile.
 */
export function markBackCloseNavigating() {
  skipNextBackCloseUntil = Date.now() + 800;
}

/**
 * Closes a bottom sheet or slide-out drawer when the user presses Escape
 * or uses the Android system / browser Back gesture.
 */
export function useBackClose(isOpen: boolean, onClose: () => void) {
  const sheetId = useId();
  const pushedRef = useRef(false);
  const pushedHrefRef = useRef<string | null>(null);
  const closedByPopRef = useRef(false);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;

    closedByPopRef.current = false;
    pushedHrefRef.current = window.location.href;
    const marker = { __parisSheet: sheetId };
    try {
      window.history.pushState(marker, '');
      pushedRef.current = true;
    } catch {
      pushedRef.current = false;
    }

    const handlePopState = () => {
      if (pushedRef.current) {
        pushedRef.current = false;
        closedByPopRef.current = true;
        onCloseRef.current();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
      }
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('keydown', handleKeyDown);

      const wasPushed = pushedRef.current;
      const wasPopped = closedByPopRef.current;
      const pushedHref = pushedHrefRef.current;
      pushedRef.current = false;
      pushedHrefRef.current = null;

      if (!wasPushed || wasPopped) return;
      if (Date.now() < skipNextBackCloseUntil) return;

      // Defer so Next.js <Link> navigation can update history state/URL first
      window.setTimeout(() => {
        if (Date.now() < skipNextBackCloseUntil) return;
        if (
          window.location.href === pushedHref &&
          window.history.state?.__parisSheet === sheetId
        ) {
          window.history.back();
        }
      }, 0);
    };
  }, [isOpen, sheetId]);
}
