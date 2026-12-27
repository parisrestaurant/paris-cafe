import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Paris Cafe, Madikeri',
    short_name: 'Paris Cafe',
    description:
      'Digital cafe menu, live online ordering, Kitchen Order Tickets, and digital loyalty rewards for Paris Cafe, Madikeri.',
    start_url: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#F5DFC2',
    theme_color: '#45030D',
    icons: [
      {
        src: '/Logo/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/Logo/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
    ],
  };
}
