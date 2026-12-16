import React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowUpRight,
  Briefcase,
  Code2,
  ExternalLink,
  Globe,
  Mail,
  MapPin,
  Megaphone,
  Search,
  Sparkles,
  Users,
  Video,
} from 'lucide-react';
import { InstagramIcon } from '@/components/BrandMark';

const FOUNDERS = [
  {
    name: 'Rathan H N',
    role: 'Co-Founder & Creative Technical Director',
    linkedin: 'https://www.linkedin.com/in/rathan-hn/',
  },
  {
    name: 'Mohammed Rahil',
    role: 'Co-Founder & Chief Business Strategist',
    linkedin: 'https://www.linkedin.com/in/mohammed-rahil-601b91299/',
  },
];

const TEAM_MEMBERS = [
  {
    name: 'Bavish Y D',
    role: 'Content Head / Content Manager',
    summary: 'Content strategy, graphic design, brand consistency, and digital solutions.',
    link: 'https://www.linkedin.com/in/bavish-yaladalu-00b949306/',
    linkLabel: 'LinkedIn',
  },
  {
    name: 'Shreyas',
    role: 'Lead Cinematographer',
    summary: 'Cinematic filmmaking, camera angles, lighting, and visual storytelling.',
    link: 'https://www.instagram.com/shreyas._films/',
    linkLabel: 'Instagram',
  },
  {
    name: 'Harsha Poojari',
    role: 'Content Creator',
    summary: 'Video scripting, on-camera presentation, and lead-focused reels.',
    link: 'https://www.linkedin.com/in/b-b-harsha/',
    linkLabel: 'LinkedIn',
  },
  {
    name: 'Shawshank',
    role: 'Content Creator',
    summary: 'Video storytelling, UGC production, sound design, and advanced editing.',
    link: 'https://www.instagram.com/shashhh.__/',
    linkLabel: 'Instagram',
  },
  {
    name: 'Chethan',
    role: 'Cinematographer',
    summary: 'Commercial shoots, food videography, colour grading, and event coverage.',
    link: 'https://www.instagram.com/_chethan_acharya__/',
    linkLabel: 'Instagram',
  },
];

const SERVICES = [
  {
    icon: Code2,
    title: 'Website & Web App Development',
    description:
      'Modern, SEO-friendly, conversion-focused websites and custom digital platforms tailored for hospitality, resorts, and local businesses.',
  },
  {
    icon: Megaphone,
    title: 'Performance Marketing (Meta & Google Ads)',
    description:
      'High-ROAS paid ad campaigns designed to generate qualified leads, bookings, and measurable sales rather than vanity impressions.',
  },
  {
    icon: Video,
    title: 'Instagram Reels & Content Production',
    description:
      'End-to-end scripting, cinematography, food & commercial photography, editing, and social media management.',
  },
  {
    icon: Users,
    title: 'Influencer Marketing & Creator Network',
    description:
      'Connecting regional businesses with vetted creators from the Aurex Creator Network from campaign planning through execution.',
  },
  {
    icon: Search,
    title: 'Local SEO & Google Business Optimization',
    description:
      'Boosting local discovery across Madikeri, Coorg, Kodagu, Bengaluru, and Karnataka.',
  },
  {
    icon: Sparkles,
    title: 'Brand Strategy & Identity',
    description:
      'Research-backed brand positioning, creative direction, and automated lead management workflows.',
  },
];

export default function DeveloperDetailsPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:py-10 sm:px-6 space-y-6 sm:space-y-8 pb-28">
      <div>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#45030D] hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Paris Café
        </Link>
      </div>

      {/* Hero Header */}
      <section className="rounded-3xl border border-[#45030D]/20 bg-[#2B0E12] p-6 sm:p-9 text-[#FCF5EB] space-y-5 shadow-md">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-2xl bg-white/10 p-2.5 shrink-0 border border-white/10">
              <img
                src="/Aurex%202.png"
                alt="Aurex Digitals"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#F5DFC2]/80">
                Developer Details · Technology Partner
              </p>
              <h1 className="font-display text-3xl sm:text-5xl font-semibold tracking-tight text-[#FCF5EB]">
                Aurex Digitals
              </h1>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-[#F5DFC2]">
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            Madikeri, Karnataka · Est. 2024
          </span>
        </div>

        <div className="space-y-2 max-w-3xl">
          <p className="font-display text-xl sm:text-2xl text-[#F5DFC2] italic">
            &ldquo;Master The Market.&rdquo;
          </p>
          <p className="text-xs sm:text-sm text-[#FCF5EB]/85 leading-relaxed">
            Aurex Digitals is a digital marketing and web product agency in Karnataka — serving
            brands across Coorg, Madikeri, Kodagu, Bengaluru, and India. We help local businesses,
            resorts, and hospitality brands grow through custom web platforms, Instagram Reels,
            influencer marketing, branding, and performance-driven Meta &amp; Google Ads.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5 pt-1">
          <a
            href="https://aurexdigitals.in"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-[#F5DFC2] px-5 py-2.5 text-xs font-semibold text-[#2B0E12] hover:bg-[#FCF5EB] transition-colors"
          >
            <Globe className="w-3.5 h-3.5 shrink-0" />
            aurexdigitals.in
            <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
          </a>
          <a
            href="mailto:aurexdigitallabs@gmail.com"
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-white/25 bg-white/8 px-4 py-2.5 text-xs font-semibold text-[#FCF5EB] hover:bg-white/15 transition-colors"
          >
            <Mail className="w-3.5 h-3.5 shrink-0" />
            aurexdigitallabs@gmail.com
          </a>
          <a
            href="https://www.instagram.com/aurex.digitals"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-white/25 bg-white/8 px-4 py-2.5 text-xs font-semibold text-[#FCF5EB] hover:bg-white/15 transition-colors"
          >
            <InstagramIcon className="w-3.5 h-3.5 shrink-0" />
            @aurex.digitals
          </a>
          <a
            href="https://www.linkedin.com/company/aurex-digitals"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-white/25 bg-white/8 px-4 py-2.5 text-xs font-semibold text-[#FCF5EB] hover:bg-white/15 transition-colors"
          >
            <Briefcase className="w-3.5 h-3.5 shrink-0" />
            LinkedIn
          </a>
        </div>
      </section>

      {/* Product Engineered */}
      <section className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-5 sm:p-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#8C5214]/15 pb-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8C5214]">
              Featured Digital Product
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#2B0E12]">
              Paris Café Digital Experience
            </h2>
          </div>
          <span className="rounded-full bg-[#45030D]/10 px-3 py-1 text-xs font-semibold text-[#45030D]">
            Designed &amp; Developed by Aurex Digitals
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <div className="rounded-2xl border border-[#8C5214]/15 bg-[#F5DFC2]/55 p-3.5 space-y-1">
            <p className="font-semibold text-[#2B0E12]">Smart Menu &amp; QR Tables</p>
            <p className="text-[#6A4B42]">
              Mobile-first digital menu with anti-tamper table QR scanning and live availability.
            </p>
          </div>
          <div className="rounded-2xl border border-[#8C5214]/15 bg-[#F5DFC2]/55 p-3.5 space-y-1">
            <p className="font-semibold text-[#2B0E12]">Real-Time Kitchen KOT</p>
            <p className="text-[#6A4B42]">
              Live order Kanban pass with audible alert rings, thermal printing, and item cancellation.
            </p>
          </div>
          <div className="rounded-2xl border border-[#8C5214]/15 bg-[#F5DFC2]/55 p-3.5 space-y-1">
            <p className="font-semibold text-[#2B0E12]">Loyalty &amp; QR Stamps</p>
            <p className="text-[#6A4B42]">
              Server-verified customer stamp cards, daily caps, and staff voucher redemption.
            </p>
          </div>
          <div className="rounded-2xl border border-[#8C5214]/15 bg-[#F5DFC2]/55 p-3.5 space-y-1">
            <p className="font-semibold text-[#2B0E12]">Central Admin Ecosystem</p>
            <p className="text-[#6A4B42]">
              Dynamic menu, table QR generator, tax/charge rules, role control, and analytics.
            </p>
          </div>
        </div>
      </section>

      {/* Services */}
      <section className="space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8C5214]">
            What Aurex Digitals Offers
          </p>
          <h2 className="font-display text-3xl font-semibold text-[#2B0E12]">
            Services &amp; Capabilities
          </h2>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {SERVICES.map((svc) => {
            const Icon = svc.icon;
            return (
              <div
                key={svc.title}
                className="rounded-2xl border border-[#8C5214]/20 bg-[#FCF5EB] p-5 space-y-2.5"
              >
                <div className="inline-flex rounded-xl bg-[#45030D]/10 p-2.5 text-[#45030D]">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-display text-xl font-semibold text-[#2B0E12]">
                  {svc.title}
                </h3>
                <p className="text-xs text-[#6A4B42] leading-relaxed">{svc.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Creative & Production Team */}
      <section className="space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8C5214]">
            Madikeri Creative Studio
          </p>
          <h2 className="font-display text-3xl font-semibold text-[#2B0E12]">
            Team Behind Aurex Digitals
          </h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {TEAM_MEMBERS.map((member) => (
            <div
              key={member.name}
              className="rounded-2xl border border-[#8C5214]/20 bg-[#FCF5EB] p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <h3 className="font-display text-xl font-semibold text-[#2B0E12]">
                  {member.name}
                </h3>
                <p className="text-xs font-semibold text-[#8C5214]">{member.role}</p>
                <p className="text-xs text-[#6A4B42] mt-1.5 leading-relaxed">
                  {member.summary}
                </p>
              </div>
              <a
                href={member.link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#45030D] hover:underline self-start"
              >
                {member.linkLabel}
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          ))}
        </div>
      </section>

      {/* Co-Founders (Minimal Footer Section) */}
      <section className="pt-4 border-t border-[#8C5214]/15 space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8C5214]">
          Co-Founders
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {FOUNDERS.map((founder) => (
            <div
              key={founder.name}
              className="rounded-2xl border border-[#8C5214]/15 bg-[#FCF5EB]/80 px-4 py-3 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-[#2B0E12] truncate">
                  {founder.name}
                </h3>
                <p className="text-xs text-[#6A4B42] truncate">{founder.role}</p>
              </div>
              <a
                href={founder.linkedin}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-full border border-[#8C5214]/25 bg-[#F5DFC2]/55 px-3 py-1 text-[11px] font-semibold text-[#2B0E12] hover:border-[#45030D] shrink-0"
              >
                LinkedIn
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
