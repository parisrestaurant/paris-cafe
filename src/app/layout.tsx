import type { Metadata, Viewport } from 'next';
import React, { Suspense } from 'react';
import { Cormorant_Garamond, Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { Providers } from '@/components/Providers';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';

const cormorant = Cormorant_Garamond({
  variable: '--font-cormorant',
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  style: ['normal', 'italic'],
});

const jakarta = Plus_Jakarta_Sans({
  variable: '--font-jakarta',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
});

const jetbrains = JetBrains_Mono({
  variable: '--font-jetbrains',
  subsets: ['latin'],
  weight: ['400', '500', '600'],
});

export const metadata: Metadata = {
  title: 'Paris Cafe, Madikeri | Craft Coffee, Kitchen Menu & Loyalty',
  description:
    'Digital cafe menu, live online ordering, Kitchen Order Tickets, and digital loyalty rewards for Paris Cafe on College Road, Madikeri, Coorg.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: '/icon.svg',
    apple: '/Logo/icon-512.png',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Paris Cafe',
  },
};

export const viewport: Viewport = {
  themeColor: '#45030D',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${cormorant.variable} ${jakarta.variable} ${jetbrains.variable} antialiased`}
    >
      <body
        suppressHydrationWarning
        className="min-h-screen min-h-dvh flex flex-col bg-[#F5DFC2] text-[#2B0E12]"
      >
        <Providers>
          <div className="flex min-h-screen min-h-dvh w-full flex-col">
            <Suspense fallback={<div className="h-16 border-b border-[#8C5214]/15 bg-[#FCF5EB]" />}>
              <Navbar />
            </Suspense>
            <main className="flex-1 w-full min-w-0">{children}</main>
          </div>
          <Suspense fallback={null}>
            <Footer />
          </Suspense>
        </Providers>
      </body>
    </html>
  );
}
