'use client';

import { useEffect, useId, useRef } from 'react';

/**
 * Closes a bottom sheet or slide-out drawer when the user presses Escape
 * or uses the Android system / browser Back gesture.
 */
export function useBackClose(isOpen: boolean, onClose: () => void) {
  const sheetId = useId();
  const pushedRef = useRef(false);
  const closedByPopRef = useRef(false);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;

    closedByPopRef.current = false;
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
      if (
        pushedRef.current &&
        !closedByPopRef.current &&
        window.history.state?.__parisSheet === sheetId
      ) {
        pushedRef.current = false;
        window.history.back();
      }
    };
  }, [isOpen, sheetId]);
}
