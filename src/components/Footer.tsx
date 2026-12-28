'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MapPin, Phone, Clock, ExternalLink, Star } from 'lucide-react';
import { useCatalog } from '@/context/CatalogContext';
import { BrandMark, InstagramIcon } from './BrandMark';
import { PoweredByAurex } from './PoweredByAurex';
import { DeploymentInfoButton } from './DeploymentInfoButton';

export function Footer() {
  const pathname = usePathname();
  const { settings } = useCatalog();
  const year = 2026;

  if (
    pathname?.startsWith('/admin') ||
    pathname?.startsWith('/kot') ||
    pathname?.startsWith('/pos') ||
    pathname?.startsWith('/staff')
  ) {
    return null;
  }

  return (
    <footer className="no-print mt-auto shrink-0 border-t border-[#8C5214]/20 bg-[#EAD0AE] pb-24 md:pb-10 pt-6 md:pt-12 text-[#2B0E12]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Compact Native App Footer for Mobile */}
        <div className="md:hidden space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <BrandMark className="w-8 h-8 shrink-0" />
              <div className="min-w-0">
                <p className="font-display text-lg font-semibold leading-tight truncate">
                  {settings.businessName}
                </p>
                <p className="text-[11px] text-[#6A4B42] truncate">
                  {settings.address} · {settings.operatingHoursText}
                </p>
              </div>
            </div>
            <a
              href={`tel:${settings.phone.replace(/\s+/g, '')}`}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#FCF5EB] border border-[#8C5214]/25 px-3 py-1.5 text-xs font-semibold text-[#45030D] shrink-0"
            >
              <Phone className="w-3.5 h-3.5" />
              Call
            </a>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#8C5214]/15">
            <div className="flex items-center gap-1.5">
              <PoweredByAurex variant="customer" surface="light" />
              <DeploymentInfoButton />
            </div>
            <span className="text-[11px] text-[#6A4B42] whitespace-nowrap">
              © {year} {settings.businessName}
            </span>
          </div>
        </div>

        {/* Full Editorial Footer for Tablet & Desktop */}
        <div className="hidden md:block">
          <div className="grid gap-10 md:grid-cols-3">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <BrandMark className="w-11 h-11" />
                <div>
                  <h3 className="font-display text-2xl font-semibold">
                    {settings.businessName}
                  </h3>
                  <p className="text-xs uppercase tracking-[0.16em] text-[#8C5214]">
                    {settings.address}
                  </p>
                </div>
              </div>
              <p className="text-sm text-[#6A4B42] leading-relaxed max-w-sm">
                {settings.footerText}
              </p>
            </div>

            <div className="space-y-2.5 text-sm">
              <h4 className="text-xs font-semibold uppercase tracking-[0.15em] text-[#8C5214]">
                Visit &amp; Hours
              </h4>
              <p className="flex items-start gap-2.5 text-[#2B0E12]">
                <MapPin className="w-4 h-4 text-[#45030D] shrink-0 mt-0.5" />
                <span>
                  {settings.address} ({settings.landmark})
                </span>
              </p>
              <p className="flex items-center gap-2.5 text-[#2B0E12]">
                <Clock className="w-4 h-4 text-[#45030D] shrink-0" />
                <span>{settings.operatingHoursText}</span>
              </p>
              <p className="flex items-center gap-2.5 text-[#2B0E12]">
                <Phone className="w-4 h-4 text-[#45030D] shrink-0" />
                <a
                  href={`tel:${settings.phone.replace(/\s+/g, '')}`}
                  className="hover:text-[#45030D] underline-offset-4 hover:underline"
                >
                  {settings.phone}
                </a>
              </p>
            </div>

            <div className="space-y-3 text-sm">
              <h4 className="text-xs font-semibold uppercase tracking-[0.15em] text-[#8C5214]">
                Connect
              </h4>
              <div className="flex flex-wrap gap-2">
                <a
                  href={settings.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-[#8C5214]/25 bg-[#FCF5EB] px-4 py-2 text-xs font-semibold text-[#2B0E12] hover:border-[#45030D]"
                >
                  <InstagramIcon className="w-3.5 h-3.5 text-[#8C5214] shrink-0" />
                  @{settings.instagramHandle}
                </a>
                <a
                  href={settings.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-[#45030D]/30 bg-[#FCF5EB] px-4 py-2 text-xs font-semibold text-[#45030D] hover:bg-[#45030D] hover:text-[#FCF5EB] transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  Directions
                </a>
                {settings.reviewModuleEnabled && settings.googleReviewUrl && (
                  <a
                    href={settings.googleReviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-[#45030D] px-4 py-2 text-xs font-semibold text-[#FCF5EB] hover:bg-[#320209] transition-colors"
                  >
                    <Star className="w-3.5 h-3.5 shrink-0" />
                    Write Review
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-[#8C5214]/15 flex flex-row items-center justify-between gap-4 text-xs text-[#6A4B42]">
            <div className="flex items-center gap-3">
              <p>
                © {year} {settings.businessName}, Madikeri. All rights reserved.
              </p>
              <span className="text-[#8C5214]/40">·</span>
              <div className="inline-flex items-center gap-1.5">
                <PoweredByAurex variant="customer" surface="light" />
                <DeploymentInfoButton />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-4">
              <Link href="/menu" className="hover:text-[#2B0E12]">
                Digital Menu
              </Link>
              <Link href="/loyalty" className="hover:text-[#2B0E12]">
                Loyalty Card
              </Link>
              <Link href="/kot" className="hover:text-[#2B0E12]">
                Kitchen KOT
              </Link>
              <Link href="/admin" className="hover:text-[#2B0E12]">
                Admin Portal
              </Link>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
