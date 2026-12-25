'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  HeartHandshake,
  Loader2,
  MapPin,
  Printer,
  ShieldCheck,
  Sparkles,
  Star,
} from 'lucide-react';
import { useCatalog } from '@/context/CatalogContext';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import { FullBrandLockup } from '@/components/BrandMark';
import { ReviewPageSkeleton } from '@/components/PageSkeletons';
import { isAdminRole } from '@/lib/utils';

export default function GoogleReviewPage() {
  const { settings, loading } = useCatalog();
  const { profile } = useAuth();
  const { showToast } = useToast();
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const isAdmin = isAdminRole(profile?.role);
  const reviewUrl = settings.googleReviewUrl?.trim() || '';

  const handleCopyLink = async () => {
    if (!reviewUrl) return;
    try {
      await navigator.clipboard.writeText(reviewUrl);
      setCopied(true);
      showToast('Google Review link copied', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Unable to copy link', 'error');
    }
  };

  const handleDownloadQr = async () => {
    if (!reviewUrl || downloading) return;
    setDownloading(true);
    try {
      const dataUrl = await QRCode.toDataURL(reviewUrl, {
        width: 900,
        margin: 2,
        color: {
          dark: '#2B0E12',
          light: '#FFFFFF',
        },
      });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = 'paris-cafe-google-review-qr.png';
      a.click();
      showToast('Review QR downloaded', 'success');
    } catch {
      showToast('Failed to download QR code', 'error');
    } finally {
      setDownloading(false);
    }
  };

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
          Our review link is currently unavailable. We look forward to welcoming you again on{' '}
          {settings.address}.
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
    <div className="animate-app-enter mx-auto max-w-2xl px-4 py-6 sm:py-10 sm:px-6 pb-28">
      <div className="overflow-hidden rounded-3xl border border-[#8C5214]/25 bg-[#FCF5EB] shadow-[0_22px_54px_-18px_rgba(43,14,18,0.28)]">
        {/* Signature Burgundy "Rate Us on Google" Header */}
        <div className="relative overflow-hidden bg-[#45030D] px-6 py-7 sm:px-10 sm:py-8 text-center text-[#FCF5EB]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-16 -right-12 h-44 w-44 rounded-full bg-[#E2AA58]/15 blur-2xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-20 -left-14 h-44 w-44 rounded-full bg-[#E2AA58]/10 blur-2xl"
          />

          <div className="relative space-y-3">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E2AA58]/35 bg-[#2B0E12]/55 px-3.5 py-1 text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.16em] text-[#E2AA58]">
              <Sparkles className="w-3 h-3 shrink-0" />
              <span>Rate Us on Google</span>
            </div>

            <h1 className="font-display text-3xl sm:text-5xl font-semibold leading-tight text-[#FCF5EB]">
              {settings.reviewHeadline || 'Loved Your Time at Paris Café?'}
            </h1>

            <div
              className="flex items-center justify-center gap-1.5 pt-1"
              aria-label="5 star rating"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <Star
                  key={n}
                  className="w-6 h-6 sm:w-7 sm:h-7 fill-[#E2AA58] text-[#E2AA58] drop-shadow-xs"
                />
              ))}
            </div>

            <p className="text-xs sm:text-sm text-[#F5DFC2]/90 max-w-md mx-auto leading-relaxed">
              {settings.reviewInvitationText ||
                'Your honest feedback helps fellow coffee lovers discover us on College Road, Madikeri.'}
            </p>
          </div>
        </div>

        {/* Center Standee Body with Prominent Google Review QR */}
        <div className="p-6 sm:p-9 text-center space-y-6">
          <div className="flex flex-col items-center justify-center gap-2">
            <FullBrandLockup variant="mark-light" className="mx-auto" />
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F5DFC2] px-3 py-1 text-[11px] font-semibold text-[#6A4B42] max-w-full">
              <MapPin className="w-3.5 h-3.5 text-[#45030D] shrink-0" />
              <span className="truncate">{settings.address}</span>
            </div>
          </div>

          {/* Scannable Google Review QR Code Card */}
          {reviewUrl && (
            <div className="mx-auto max-w-xs rounded-3xl border-2 border-[#E2AA58]/45 bg-[#F5DFC2]/45 p-5 space-y-3 shadow-inner">
              <div className="mx-auto inline-flex rounded-2xl border border-[#8C5214]/15 bg-white p-4 shadow-sm">
                <QRCodeSVG
                  value={reviewUrl}
                  size={188}
                  fgColor="#2B0E12"
                  bgColor="#FFFFFF"
                  level="M"
                />
              </div>
              <div className="space-y-0.5">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#45030D]">
                  Scan to Review Us
                </p>
                <p className="text-[11px] text-[#6A4B42]">
                  Point your phone camera at this QR code to leave a Google review in seconds.
                </p>
              </div>
            </div>
          )}

          {/* Direct Tap CTA (great for mobile visitors) */}
          <div className="space-y-3">
            {reviewUrl && (
              <a
                href={reviewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="no-print inline-flex w-full sm:w-auto items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#45030D] px-8 py-3.5 text-sm font-semibold text-[#FCF5EB] shadow-md hover:bg-[#2B0E12] transition-colors tap-press"
              >
                <Star className="w-4 h-4 fill-[#E2AA58] text-[#E2AA58] shrink-0" />
                <span>Rate Us on Google</span>
                <ExternalLink className="w-4 h-4 shrink-0" />
              </a>
            )}

            {/* Admin-Only Standee Tools */}
            {isAdmin && reviewUrl && (
              <div className="no-print pt-3 border-t border-[#8C5214]/15 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={downloading}
                  onClick={handleDownloadQr}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#8C5214]/25 bg-[#F5DFC2]/70 px-4 py-2 text-xs font-semibold text-[#2B0E12] hover:bg-[#EAD0AE] disabled:opacity-60"
                >
                  {downloading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#45030D]" />
                  ) : (
                    <Download className="w-3.5 h-3.5 text-[#45030D]" />
                  )}
                  {downloading ? 'Preparing...' : 'Download QR'}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#8C5214]/25 bg-[#F5DFC2]/70 px-4 py-2 text-xs font-semibold text-[#2B0E12] hover:bg-[#EAD0AE]"
                >
                  <Printer className="w-3.5 h-3.5 text-[#45030D]" />
                  Print Standee
                </button>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#8C5214]/25 bg-white px-4 py-2 text-xs font-semibold text-[#2B0E12] hover:bg-[#F5DFC2]/60"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-[#8C5214]" />
                  )}
                  {copied ? 'Copied' : 'Copy Link'}
                </button>
              </div>
            )}
          </div>

          <div className="pt-5 border-t border-[#8C5214]/15 grid gap-3 sm:grid-cols-2 text-left text-xs text-[#6A4B42]">
            <div className="flex items-start gap-2.5 rounded-2xl bg-[#F5DFC2]/60 p-3.5">
              <HeartHandshake className="w-4 h-4 text-[#45030D] shrink-0 mt-0.5" />
              <p>
                <strong>Honest &amp; Voluntary:</strong> We value every genuine review—compliments and suggestions alike help us improve.
              </p>
            </div>
            <div className="flex items-start gap-2.5 rounded-2xl bg-[#F5DFC2]/60 p-3.5">
              <ShieldCheck className="w-4 h-4 text-[#8C5214] shrink-0 mt-0.5" />
              <p>
                <strong>Official Google Link:</strong> Takes you straight to Paris Café&apos;s Google review page with no intermediaries.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
