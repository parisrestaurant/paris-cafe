'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Calendar, Clock, GitCommitHorizontal, Info, Tag, X } from 'lucide-react';

function formatBuildParts(iso: string): { date: string; time: string } {
  try {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) {
      return { date: '—', time: '—' };
    }
    const date = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(parsed);
    const time = `${new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    })
      .format(parsed)
      .toUpperCase()} IST`;
    return { date, time };
  } catch {
    return { date: '—', time: '—' };
  }
}

export function DeploymentInfoButton() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const version = process.env.NEXT_PUBLIC_APP_VERSION || '0.1.0';
  const buildCount = process.env.NEXT_PUBLIC_BUILD_COUNT || '0';
  const commit = process.env.NEXT_PUBLIC_BUILD_COMMIT || 'local';
  const buildTimeIso = process.env.NEXT_PUBLIC_BUILD_TIME || '';
  const deployEnv = process.env.NEXT_PUBLIC_DEPLOY_ENV || 'production';

  const { date, time } = formatBuildParts(buildTimeIso);
  const envLabel =
    deployEnv === 'production'
      ? 'Production'
      : deployEnv === 'preview'
      ? 'Preview'
      : 'Development';

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative inline-flex items-center shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="Deployment details"
        title="Deployment details"
        className={`flex h-6 w-6 items-center justify-center rounded-full border transition-colors tap-press ${
          open
            ? 'border-[#45030D] bg-[#45030D] text-[#FCF5EB]'
            : 'border-[#8C5214]/35 bg-[#FCF5EB]/85 text-[#45030D] hover:bg-[#45030D] hover:text-[#FCF5EB]'
        }`}
      >
        <Info className="w-3.5 h-3.5" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Deployment details"
          className="animate-popover-in fixed md:absolute bottom-[74px] md:bottom-[calc(100%+10px)] left-4 right-4 md:left-0 md:right-auto z-50 md:w-64 rounded-2xl border border-[#8C5214]/25 bg-[#FCF5EB] p-3.5 shadow-[0_18px_42px_-12px_rgba(43,14,18,0.34)] text-left"
        >
          <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#8C5214]/15">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#45030D] truncate">
                Deployment Info
              </span>
              <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-800 shrink-0">
                {envLabel}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="flex h-6 w-6 items-center justify-center rounded-full text-[#6A4B42] hover:bg-[#F5DFC2]"
              aria-label="Close deployment details"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <dl className="space-y-2 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <dt className="inline-flex items-center gap-1.5 text-[#6A4B42]">
                <Tag className="w-3 h-3 text-[#8C5214]" />
                Version
              </dt>
              <dd className="font-mono font-semibold text-[#2B0E12]">
                v{version}{buildCount !== '0' ? ` · #${buildCount}` : ''}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="inline-flex items-center gap-1.5 text-[#6A4B42]">
                <Calendar className="w-3 h-3 text-[#8C5214]" />
                Date
              </dt>
              <dd className="font-mono font-semibold text-[#2B0E12]">{date}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="inline-flex items-center gap-1.5 text-[#6A4B42]">
                <Clock className="w-3 h-3 text-[#8C5214]" />
                Time
              </dt>
              <dd className="font-mono font-semibold text-[#2B0E12]">{time}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="inline-flex items-center gap-1.5 text-[#6A4B42]">
                <GitCommitHorizontal className="w-3 h-3 text-[#8C5214]" />
                Commit
              </dt>
              <dd className="font-mono font-semibold text-[#45030D]">{commit}</dd>
            </div>
          </dl>
        </div>
      )}
    </div>
  );
}
