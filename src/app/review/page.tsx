'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  ExternalLink,
  HeartHandshake,
  Loader2,
  MapPin,
  MessageSquareQuote,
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
import type { GoogleReviewsPayload } from '@/app/api/reviews/route';

function StarRow({ rating, size = 'sm' }: { rating: number; size?: 'sm' | 'md' }) {
  const rounded = Math.round(Math.max(0, Math.min(5, rating)));
  const dim = size === 'md' ? 'w-5 h-5' : 'w-3.5 h-3.5';
  return (
    <div className="flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`${dim} ${
            n <= rounded
              ? 'fill-[#E2AA58] text-[#E2AA58]'
              : 'fill-transparent text-[#8C5214]/30'
          }`}
        />
      ))}
    </div>
  );
}

function ReviewAvatar({ name, photoUrl }: { name: string; photoUrl?: string }) {
  const [imgFailed, setImgFailed] = useState(false);
  const initial = (name || 'G').trim().charAt(0).toUpperCase();

  if (photoUrl && !imgFailed) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={photoUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="h-10 w-10 rounded-full object-cover border border-[#8C5214]/20 bg-[#F5DFC2] shrink-0"
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#8C5214]/20 bg-[#45030D] text-sm font-semibold text-[#FCF5EB]"
    >
      {initial}
    </div>
  );
}

export default function GoogleReviewPage() {
  const { settings, loading } = useCatalog();
  const { profile } = useAuth();
  const { showToast } = useToast();
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [reviewsData, setReviewsData] = useState<GoogleReviewsPayload | null>(null);
  const [reviewsLoading, setReviewsLoading] = useState(true);

  const isAdmin = isAdminRole(profile?.role);
  const reviewUrl = settings.googleReviewUrl?.trim() || '';

  useEffect(() => {
    if (!settings.reviewModuleEnabled) return;
    let active = true;
    const controller = new AbortController();

    fetch('/api/reviews', { signal: controller.signal })
      .then((res) => res.json() as Promise<GoogleReviewsPayload>)
      .then((data) => {
        if (active) setReviewsData(data);
      })
      .catch(() => {
        if (active) {
          setReviewsData({
            configured: false,
            reviews: [],
            fetchedAt: new Date().toISOString(),
            error: 'Unable to reach /api/reviews.',
          });
        }
      })
      .finally(() => {
        if (active) setReviewsLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [settings.reviewModuleEnabled]);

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

      {/* Live Google Reviews Section */}
      <section className="no-print mt-8 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3 px-1">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8C5214]">
              Guest Stories
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#2B0E12]">
              Google Reviews
            </h2>
          </div>

          {(reviewsData?.googleMapsUri || reviewUrl) && (
            <a
              href={reviewsData?.googleMapsUri || reviewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#8C5214]/25 bg-[#FCF5EB] px-4 py-2 text-xs font-semibold text-[#45030D] hover:bg-[#F5DFC2] transition-colors"
            >
              <span>Read all on Google</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>

        {reviewsLoading ? (
          <div className="space-y-4">
            <div className="h-24 rounded-3xl border border-[#8C5214]/15 bg-[#FCF5EB] p-5 animate-pulse flex items-center gap-4">
              <div className="h-12 w-16 rounded-2xl bg-[#EAD0AE]/70" />
              <div className="space-y-2 flex-1">
                <div className="h-4 w-32 rounded-full bg-[#EAD0AE]/70" />
                <div className="h-3 w-48 rounded-full bg-[#EAD0AE]/50" />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {[0, 1].map((idx) => (
                <div
                  key={idx}
                  className="rounded-3xl border border-[#8C5214]/15 bg-[#FCF5EB] p-5 space-y-3 animate-pulse"
                >
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-full bg-[#EAD0AE]/70" />
                    <div className="space-y-1.5 flex-1">
                      <div className="h-3.5 w-28 rounded-full bg-[#EAD0AE]/70" />
                      <div className="h-3 w-20 rounded-full bg-[#EAD0AE]/50" />
                    </div>
                  </div>
                  <div className="space-y-2 pt-1">
                    <div className="h-3 w-full rounded-full bg-[#EAD0AE]/50" />
                    <div className="h-3 w-5/6 rounded-full bg-[#EAD0AE]/50" />
                    <div className="h-3 w-2/3 rounded-full bg-[#EAD0AE]/40" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : reviewsData && (reviewsData.reviews.length > 0 || typeof reviewsData.rating === 'number') ? (
          <div className="space-y-4">
            {/* Rating Summary Strip */}
            {typeof reviewsData.rating === 'number' && (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] px-5 py-4 shadow-sm">
                <div className="flex items-center gap-4">
                  <span className="font-display text-4xl font-semibold text-[#2B0E12] leading-none">
                    {reviewsData.rating.toFixed(1)}
                  </span>
                  <div className="space-y-1">
                    <StarRow rating={reviewsData.rating} size="md" />
                    <p className="text-xs text-[#6A4B42]">
                      {typeof reviewsData.userRatingCount === 'number'
                        ? `Based on ${reviewsData.userRatingCount.toLocaleString('en-IN')} Google reviews`
                        : 'Verified Google rating'}
                    </p>
                  </div>
                </div>

                {reviewsData.placeName && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F5DFC2] px-3 py-1 text-[11px] font-semibold text-[#45030D]">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span>{reviewsData.placeName}</span>
                  </span>
                )}
              </div>
            )}

            {/* 2-Column Reviews Grid */}
            {reviewsData.reviews.length > 0 && (
              <div className="grid gap-4 sm:grid-cols-2">
                {reviewsData.reviews.map((review) => (
                  <article
                    key={review.id}
                    className="flex flex-col rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-5 shadow-xs space-y-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <ReviewAvatar
                        name={review.authorName}
                        photoUrl={review.authorPhotoUrl}
                      />
                      <div className="min-w-0 flex-1">
                        {review.authorUri ? (
                          <a
                            href={review.authorUri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block truncate text-sm font-semibold text-[#2B0E12] hover:text-[#45030D] hover:underline"
                          >
                            {review.authorName}
                          </a>
                        ) : (
                          <p className="truncate text-sm font-semibold text-[#2B0E12]">
                            {review.authorName}
                          </p>
                        )}
                        <div className="flex items-center gap-2 pt-0.5">
                          <StarRow rating={review.rating} />
                          {review.relativeTime && (
                            <span className="truncate text-[11px] text-[#6A4B42]">
                              {review.relativeTime}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {review.text && (
                      <p className="text-xs sm:text-sm leading-relaxed text-[#4A322C]">
                        {review.text}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-6 text-center space-y-3">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#F5DFC2] text-[#45030D]">
                <MessageSquareQuote className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="font-display text-xl font-semibold text-[#2B0E12]">
                  See What Guests Say on Google
                </p>
                <p className="text-xs sm:text-sm text-[#6A4B42] max-w-md mx-auto">
                  Explore recent ratings and stories directly on our Google Maps listing, or share your own visit experience.
                </p>
              </div>
              {reviewUrl && (
                <a
                  href={reviewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#45030D] px-5 py-2.5 text-xs font-semibold text-[#FCF5EB] hover:bg-[#2B0E12] transition-colors"
                >
                  <span>View Reviews on Google</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            {isAdmin && reviewsData?.error && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300/70 bg-amber-50 p-4 text-xs text-amber-950">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                <div className="space-y-1 min-w-0">
                  <p className="font-semibold">Admin Diagnostic: Live Google Reviews unavailable</p>
                  <p className="break-words text-amber-900">{reviewsData.error}</p>
                  <p className="text-[11px] text-amber-800">
                    Enable <strong>Places API (New)</strong> in Google Cloud Console on your API key, ensure billing is active and key restrictions allow server-side calls, and set{' '}
                    <code className="rounded bg-amber-100 px-1 py-0.5">GOOGLE_MAPS_API_KEY</code> in Vercel Environment Variables.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
