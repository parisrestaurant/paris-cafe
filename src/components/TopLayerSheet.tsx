'use client';

import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useBackClose } from '@/lib/useBackClose';

interface TopLayerSheetProps {
  open: boolean;
  onClose: () => void;
  ariaLabel?: string;
  labelledBy?: string;
  dialogClassName?: string;
  panelClassName?: string;
  children: React.ReactNode;
}

/**
 * Renders modals and mobile bottom sheets into the browser's native Top Layer
 * via HTML <dialog>.showModal() + body portal so transforms, page animations,
 * sticky headers, or scroll offsets can never trap or clip fixed positioning.
 */
export function TopLayerSheet({
  open,
  onClose,
  ariaLabel,
  labelledBy,
  dialogClassName = '',
  panelClassName = '',
  children,
}: TopLayerSheetProps) {
  useBackClose(open, onClose);

  if (!open || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <TopLayerSheetInner
      onClose={onClose}
      ariaLabel={ariaLabel}
      labelledBy={labelledBy}
      dialogClassName={dialogClassName}
      panelClassName={panelClassName}
    >
      {children}
    </TopLayerSheetInner>,
    document.body
  );
}

function TopLayerSheetInner({
  onClose,
  ariaLabel,
  labelledBy,
  dialogClassName,
  panelClassName,
  children,
}: Omit<TopLayerSheetProps, 'open'>) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    try {
      if (!dialog.open) {
        dialog.showModal();
      }
    } catch {
      // Fallback: fixed positioning styles below keep it anchored to viewport
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = prevOverflow;
      try {
        if (dialog.open) {
          dialog.close();
        }
      } catch {
        // ignore close error on unmount
      }
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-modal="true"
      aria-label={ariaLabel}
      aria-labelledby={labelledBy}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className={`fixed inset-0 z-[9999] m-0 flex h-[100dvh] w-screen max-h-none max-w-none items-end sm:items-center justify-center border-0 bg-[#2B0E12]/55 p-0 sm:p-4 backdrop-blur-xs backdrop:bg-transparent ${dialogClassName}`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`animate-sheet-up ${panelClassName}`}
      >
        {children}
      </div>
    </dialog>
  );
}
