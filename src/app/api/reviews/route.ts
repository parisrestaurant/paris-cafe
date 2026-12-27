import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { DEFAULT_CAFE_SETTINGS } from '@/lib/seed-data';
import { CafeSettings } from '@/types';

export interface GoogleReviewItem {
  id: string;
  authorName: string;
  authorPhotoUrl?: string;
  authorUri?: string;
  rating: number;
  text: string;
  relativeTime: string;
  publishTime?: string;
}

export interface GoogleReviewsPayload {
  configured: boolean;
  placeId?: string;
  placeName?: string;
  address?: string;
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
  reviews: GoogleReviewItem[];
  fetchedAt: string;
  error?: string;
}

interface PlacesNewReview {
  name?: string;
  rating?: number;
  relativePublishTimeDescription?: string;
  publishTime?: string;
  text?: { text?: string };
  originalText?: { text?: string };
  authorAttribution?: {
    displayName?: string;
    uri?: string;
    photoUri?: string;
  };
}

interface PlacesNewPlace {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
  reviews?: PlacesNewReview[];
}

const CACHE_TTL_MS = 15 * 60_000;
let cachedResult: { key: string; expiresAt: number; payload: GoogleReviewsPayload } | null = null;

function mapReviews(raw: PlacesNewReview[] = []): GoogleReviewItem[] {
  return raw.map((r, idx) => ({
    id: r.name || `google-review-${idx}`,
    authorName: r.authorAttribution?.displayName || 'Google Guest',
    authorPhotoUrl: r.authorAttribution?.photoUri || undefined,
    authorUri: r.authorAttribution?.uri || undefined,
    rating: Number(r.rating || 5),
    text: r.text?.text || r.originalText?.text || '',
    relativeTime: r.relativePublishTimeDescription || '',
    publishTime: r.publishTime || undefined,
  }));
}

async function fetchPlaceDetailsById(
  placeId: string,
  apiKey: string
): Promise<PlacesNewPlace> {
  const res = await fetch(
    `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`,
    {
      headers: {
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask':
          'id,displayName,formattedAddress,rating,userRatingCount,googleMapsUri,reviews',
      },
      cache: 'no-store',
    }
  );
  const data = (await res.json().catch(() => ({}))) as PlacesNewPlace & {
    error?: { message?: string; status?: string };
  };
  if (!res.ok) {
    throw new Error(
      data.error?.message || `Google Places API error (${res.status})`
    );
  }
  return data;
}

async function findPlaceByTextQuery(
  queryText: string,
  apiKey: string
): Promise<PlacesNewPlace | null> {
  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask':
        'places.id,places.displayName,places.formattedAddress,places.rating,places.userRatingCount,places.googleMapsUri,places.reviews',
    },
    body: JSON.stringify({
      textQuery: queryText,
      maxResultCount: 1,
    }),
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({}))) as {
    places?: PlacesNewPlace[];
    error?: { message?: string; status?: string };
  };
  if (!res.ok) {
    throw new Error(
      data.error?.message || `Google Places API error (${res.status})`
    );
  }
  return data.places?.[0] || null;
}

export async function GET() {
  const now = new Date().toISOString();
  const apiKey = (
    process.env.GOOGLE_MAPS_API_KEY ||
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ||
    ''
  ).trim();

  if (!apiKey) {
    return NextResponse.json<GoogleReviewsPayload>({
      configured: false,
      reviews: [],
      fetchedAt: now,
      error: 'GOOGLE_MAPS_API_KEY is not configured.',
    });
  }

  try {
    let settings = DEFAULT_CAFE_SETTINGS;
    try {
      const db = getAdminDb();
      const snap = await db.collection('cafe_settings').doc('main').get();
      if (snap.exists) {
        settings = snap.data() as CafeSettings;
      }
    } catch {
      // Fall back to default query settings
    }

    const placeIdOverride = (settings.googlePlaceId || '').trim();
    const queryText = `${settings.businessName || 'Paris Cafe'} ${
      settings.address || 'College Road, Madikeri'
    }`.trim();
    const cacheKey = placeIdOverride || queryText;

    if (
      cachedResult &&
      cachedResult.key === cacheKey &&
      Date.now() < cachedResult.expiresAt
    ) {
      return NextResponse.json(cachedResult.payload);
    }

    const place = placeIdOverride
      ? await fetchPlaceDetailsById(placeIdOverride, apiKey)
      : await findPlaceByTextQuery(queryText, apiKey);

    if (!place) {
      const emptyPayload: GoogleReviewsPayload = {
        configured: true,
        reviews: [],
        fetchedAt: now,
        error: 'Cafe listing not found on Google Places.',
      };
      return NextResponse.json(emptyPayload);
    }

    const payload: GoogleReviewsPayload = {
      configured: true,
      placeId: place.id,
      placeName: place.displayName?.text,
      address: place.formattedAddress,
      rating: place.rating,
      userRatingCount: place.userRatingCount,
      googleMapsUri: place.googleMapsUri || settings.googleReviewUrl,
      reviews: mapReviews(place.reviews),
      fetchedAt: now,
    };

    cachedResult = {
      key: cacheKey,
      expiresAt: Date.now() + CACHE_TTL_MS,
      payload,
    };

    return NextResponse.json(payload);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to load Google reviews.';
    return NextResponse.json<GoogleReviewsPayload>({
      configured: true,
      reviews: [],
      fetchedAt: now,
      error: message,
    });
  }
}
