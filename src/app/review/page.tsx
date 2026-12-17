'use client';

import React from 'react';
import Link from 'next/link';
import { ExternalLink, HeartHandshake, MapPin, ShieldCheck, Star } from 'lucide-react';
import { useCatalog } from '@/context/CatalogContext';
import { FullBrandLockup } from '@/components/BrandMark';
import { ReviewPageSkeleton } from '@/components/PageSkeletons';

export default function GoogleReviewPage() {
  const { settings, loading } = useCatalog();

  if (loading) {
    return <ReviewPageSkeleton />;
  }

  if (!settings.reviewModuleEnabled) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center space-y-4">
        <FullBrandLockup variant="mark-light" className="mx-auto" />
        <h1 className="font-display text-4xl font-semibold text-[#2B0E12]">
          Thank You for Visiting {settings.businessName}
        </h1>
        <p className="text-sm text-[#6A4B42]">
          Our review link is currently unavailable. We look forward to welcoming you again on {settings.address}.
        </p>
        <Link
          href="/menu"
          className="inline-flex items-center rounded-full bg-[#45030D] px-6 py-3 text-sm font-semibold text-[#FCF5EB]"
        >
          Back to Menu
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:py-12 sm:px-6 pb-24">
      <div className="rounded-3xl sm:rounded-t-[6rem] sm:rounded-b-3xl border border-[#8C5214]/25 bg-[#FCF5EB] p-6 sm:p-10 text-center space-y-5 shadow-sm">
        <FullBrandLockup variant="mark-light" className="mx-auto" />

        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#B16A10]/18 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#45030D] whitespace-nowrap max-w-full">
          <MapPin className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{settings.address}</span>
        </div>

        <h1 className="font-display text-3xl sm:text-5xl font-semibold text-[#2B0E12]">
          {settings.reviewHeadline}
        </h1>

        <p className="text-sm sm:text-base text-[#6A4B42] max-w-xl mx-auto leading-relaxed">
          {settings.reviewInvitationText}
        </p>

        <div className="flex items-center justify-center gap-1.5 py-1" aria-hidden="true">
          {[1, 2, 3, 4, 5].map((n) => (
            <Star
              key={n}
              className="w-6 h-6 sm:w-7 sm:h-7 fill-[#8C5214]/85 text-[#8C5214]"
            />
          ))}
        </div>

        <div className="pt-1">
          <a
            href={settings.googleReviewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#45030D] px-7 py-3.5 text-sm font-semibold text-[#FCF5EB] shadow-md hover:bg-[#320209] transition-colors"
          >
            Review on Google
            <ExternalLink className="w-4 h-4 shrink-0" />
          </a>
        </div>

        <div className="pt-6 border-t border-[#8C5214]/15 grid gap-3 sm:grid-cols-2 text-left text-xs text-[#6A4B42]">
          <div className="flex items-start gap-2.5 rounded-2xl bg-[#F5DFC2]/70 p-4">
            <HeartHandshake className="w-4 h-4 text-[#45030D] shrink-0 mt-0.5" />
            <p>
              <strong>Genuine &amp; Voluntary:</strong> We welcome honest feedback—compliments and constructive suggestions alike help us serve Madikeri better.
            </p>
          </div>
          <div className="flex items-start gap-2.5 rounded-2xl bg-[#F5DFC2]/70 p-4">
            <ShieldCheck className="w-4 h-4 text-[#8C5214] shrink-0 mt-0.5" />
            <p>
              <strong>No Review Gating:</strong> Every guest receives the direct official Google Review link with zero incentives or filtering.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
