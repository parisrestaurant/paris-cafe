'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, ChevronUp, Info } from 'lucide-react';

interface PoweredByAurexProps {
  variant?: 'customer' | 'admin';
  surface?: 'light' | 'dark';
  href?: string;
  showProductLabel?: boolean;
  className?: string;
}

export function PoweredByAurex({
  variant = 'customer',
  surface = 'light',
  href,
  showProductLabel = false,
  className = '',
}: PoweredByAurexProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const configuredUrl =
    href || process.env.NEXT_PUBLIC_AUREX_URL || 'https://aurexdigitals.in';
  const statement =
    variant === 'admin'
      ? 'Designed & Developed by Aurex Digitals'
      : 'A Product by Aurex Digitals';

  const isDarkSurface = surface === 'dark';

  const capsuleClasses = isDarkSurface
    ? 'bg-[#1A070A] border border-white/15 text-[#FCF5EB] hover:bg-[#45030D] hover:border-white/25'
    : 'bg-[#2B0E12] border border-[#8C5214]/30 text-[#FCF5EB] hover:bg-[#45030D] hover:border-[#45030D] shadow-xs';

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      {open && (
        <div
          role="menu"
          aria-label="Aurex Digitals options"
          className="absolute bottom-full left-0 mb-2 z-50 w-52 rounded-2xl border border-[#8C5214]/30 bg-[#2B0E12] p-1.5 shadow-xl"
        >
          <a
            href={configuredUrl}
            target="_blank"
            rel="noopener noreferrer"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-[#FCF5EB] hover:bg-[#45030D] transition-colors"
          >
            <span>View Website</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-[#F5DFC2] shrink-0" />
          </a>
          <Link
            href="/developer"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-[#F5DFC2] hover:bg-[#45030D] hover:text-[#FCF5EB] transition-colors"
          >
            <span>Developer Details</span>
            <Info className="w-3.5 h-3.5 text-[#F5DFC2] shrink-0" />
          </Link>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#45030D] ${capsuleClasses}`}
      >
        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/10 p-0.5">
          <img
            src="/Aurex%202.png"
            alt="Aurex Digitals"
            className="h-full w-full object-contain"
          />
        </span>
        <span className="leading-tight text-left min-w-0">
          {showProductLabel && (
            <span className="block text-[9px] uppercase tracking-[0.14em] text-[#F5DFC2]/75 truncate">
              Paris Café Digital Experience
            </span>
          )}
          <span
            className={`block text-[11px] font-medium text-[#FCF5EB] ${
              variant === 'customer' ? 'whitespace-nowrap' : ''
            }`}
          >
            {statement}
          </span>
        </span>
        <ChevronUp
          className={`w-3.5 h-3.5 shrink-0 text-[#F5DFC2]/80 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>
    </div>
  );
}
