'use client';

import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { AlertTriangle, HelpCircle, X } from 'lucide-react';
import { TopLayerSheet } from '@/components/TopLayerSheet';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
}

export interface PromptOptions {
  title: string;
  message: string;
  placeholder?: string;
  defaultValue?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  minLength?: number;
}

type ActiveDialogState =
  | { kind: 'confirm'; options: ConfirmOptions }
  | { kind: 'prompt'; options: PromptOptions }
  | null;

interface DialogContextValue {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  prompt: (options: PromptOptions) => Promise<string | null>;
}

const DialogContext = createContext<DialogContextValue | undefined>(undefined);

export function DialogProvider({ children }: { children: React.ReactNode }) {
  const [dialog, setDialog] = useState<ActiveDialogState>(null);
  const [inputValue, setInputValue] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const resolverRef = useRef<((value: boolean | string | null) => void) | null>(null);

  const closeWith = useCallback((value: boolean | string | null) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setDialog(null);
    setValidationError(null);
    if (resolve) resolve(value);
  }, []);

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      resolverRef.current = (v) => resolve(Boolean(v));
      setValidationError(null);
      setDialog({ kind: 'confirm', options });
    });
  }, []);

  const prompt = useCallback((options: PromptOptions): Promise<string | null> => {
    return new Promise((resolve) => {
      resolverRef.current = (v) => resolve(typeof v === 'string' ? v : null);
      setInputValue(options.defaultValue || '');
      setValidationError(null);
      setDialog({ kind: 'prompt', options });
    });
  }, []);

  const handlePromptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dialog || dialog.kind !== 'prompt') return;
    const trimmed = inputValue.trim();
    const minLen = dialog.options.minLength ?? 1;
    if (trimmed.length < minLen) {
      setValidationError(`Please enter at least ${minLen} character${minLen === 1 ? '' : 's'}.`);
      return;
    }
    closeWith(trimmed);
  };

  const isDanger = dialog?.kind === 'confirm' && dialog.options.tone === 'danger';

  return (
    <DialogContext.Provider value={{ confirm, prompt }}>
      {children}

      <TopLayerSheet
        open={Boolean(dialog)}
        onClose={() => closeWith(dialog?.kind === 'confirm' ? false : null)}
        ariaLabel={dialog?.options.title || 'Confirmation'}
        dialogClassName="p-4 sm:p-6 bg-[#2B0E12]/60 backdrop-blur-sm"
        panelClassName="w-full max-w-md overflow-hidden rounded-3xl border border-[#8C5214]/25 bg-[#FCF5EB] shadow-[0_28px_70px_-14px_rgba(43,14,18,0.55)]"
      >
        {dialog && (
          <div>
            <div className="flex items-start justify-between gap-3 border-b border-[#8C5214]/15 bg-[#F5DFC2]/50 px-5 py-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    isDanger
                      ? 'bg-red-100 text-red-700'
                      : 'bg-[#45030D] text-[#E2AA58]'
                  }`}
                >
                  {isDanger ? (
                    <AlertTriangle className="w-4 h-4" />
                  ) : (
                    <HelpCircle className="w-4 h-4" />
                  )}
                </span>
                <h3 className="font-display text-xl sm:text-2xl font-semibold text-[#2B0E12] leading-tight">
                  {dialog.options.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => closeWith(dialog.kind === 'confirm' ? false : null)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#6A4B42] hover:bg-[#EAD0AE]"
                aria-label="Close dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {dialog.kind === 'confirm' ? (
              <div className="p-5 space-y-5">
                <p className="text-xs sm:text-sm text-[#6A4B42] leading-relaxed">
                  {dialog.options.message}
                </p>
                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => closeWith(false)}
                    className="min-h-[42px] rounded-full border border-[#8C5214]/25 bg-white px-5 py-2 text-xs font-semibold text-[#2B0E12] hover:bg-[#F5DFC2]/60"
                  >
                    {dialog.options.cancelLabel || 'Cancel'}
                  </button>
                  <button
                    type="button"
                    onClick={() => closeWith(true)}
                    className={`min-h-[42px] rounded-full px-5 py-2 text-xs font-semibold text-[#FCF5EB] shadow-sm transition-colors ${
                      isDanger
                        ? 'bg-red-700 hover:bg-red-800'
                        : 'bg-[#45030D] hover:bg-[#2B0E12]'
                    }`}
                  >
                    {dialog.options.confirmLabel || 'Confirm'}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handlePromptSubmit} className="p-5 space-y-4">
                <p className="text-xs sm:text-sm text-[#6A4B42] leading-relaxed">
                  {dialog.options.message}
                </p>
                <div className="space-y-1.5">
                  <input
                    type="text"
                    autoFocus
                    value={inputValue}
                    onChange={(e) => {
                      setInputValue(e.target.value);
                      if (validationError) setValidationError(null);
                    }}
                    placeholder={dialog.options.placeholder || 'Enter value...'}
                    className="w-full rounded-xl border border-[#8C5214]/30 bg-white px-3.5 py-2.5 text-sm text-[#2B0E12] focus:border-[#45030D] focus:outline-none"
                  />
                  {validationError && (
                    <p className="text-[11px] font-medium text-red-700">{validationError}</p>
                  )}
                </div>
                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => closeWith(null)}
                    className="min-h-[42px] rounded-full border border-[#8C5214]/25 bg-white px-5 py-2 text-xs font-semibold text-[#2B0E12] hover:bg-[#F5DFC2]/60"
                  >
                    {dialog.options.cancelLabel || 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    className="min-h-[42px] rounded-full bg-[#45030D] px-5 py-2 text-xs font-semibold text-[#FCF5EB] hover:bg-[#2B0E12] shadow-sm"
                  >
                    {dialog.options.confirmLabel || 'Submit'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </TopLayerSheet>
    </DialogContext.Provider>
  );
}

export function useDialog() {
  const ctx = useContext(DialogContext);
  if (!ctx) {
    throw new Error('useDialog must be used inside DialogProvider');
  }
  return ctx;
}
