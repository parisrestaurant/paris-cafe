# Paris Cafe, Madikeri — Smart Cafe Management & Customer Experience Platform

Full-stack, mobile-first cafe ecosystem built with **Next.js App Router**, **TypeScript**, **Tailwind CSS**, **Firebase Auth (Google OAuth + Phone OTP)**, **Cloud Firestore (real-time listeners + atomic Admin SDK transactions)**, **Firebase Storage**, and **PWA** support.

## Core Modules

1. **Customer Homepage & Digital Menu** (`/`, `/menu`) — Arch-inspired warm cream (`#F5F1E9`), muted sage (`#89988B` / `#56685C`), and oak wood (`#876B52`) aesthetic; live categories, veg/non-veg filters, customization options, sold-out guards, and real-time updates from Admin.
2. **Cart, Checkout & Mandatory Auth + OTP** (`/cart`) — Google Sign-In followed by mandatory Firebase Phone OTP verification (E.164 normalization, duplicate phone prevention via `phone_index`, resend cooldown, server token check).
3. **Order Tracking & Kitchen Order Tickets (KOT)** (`/orders`, `/orders/[id]`, `/kot`) — Real-time Firestore `onSnapshot` sync between customer tracking screens and the kitchen Kanban board (`Received → Accepted → Preparing → Ready → Completed`), audio chime alerts, live timers, cancel-with-reason, and receipt printing.
4. **Digital Loyalty Card & Staff Verification Desk** (`/loyalty`, `/staff/loyalty`) — Server-controlled QR tokens with auto-rotation, atomic stamp issuance, `Asia/Kolkata` daily limit (default 2/day), minimum claim interval, reward unlocking, and one-time voucher redemption.
5. **Google Review Module** (`/review`) — Voluntary, non-gated direct Google Review invitation configurable from Admin.
6. **Centralized Admin Dashboard** (`/admin`) — Overview analytics & charts, Menu & Category management with Firebase Storage uploads, Orders & KOT settings, Customer & Staff RBAC management, Loyalty rules + manual audited adjustments + Audit Logs, and full Website/Content/Tax settings.

## Local Development (Firebase Emulator Suite)

1. Install dependencies:
   ```bash
   npm install
   ```
2. Start Firebase Emulators (Auth, Firestore, Storage):
   ```bash
   npm run emulators
   ```
3. In another terminal, start Next.js:
   ```bash
   npm run dev
   ```
4. Sign in with `admin@pariscafecoorg.in` (or set `NEXT_PUBLIC_DEFAULT_ADMIN_EMAIL` in `.env.local`) to access `/admin`, `/kot`, and `/staff/loyalty`.

## Production Setup

1. Create a Firebase project and enable **Authentication** (Google & Phone providers), **Cloud Firestore**, and **Firebase Storage**.
2. Deploy `firestore.rules`, `firestore.indexes.json`, and `storage.rules`:
   ```bash
   firebase deploy --only firestore,storage
   ```
3. Copy `.env.local.example` to `.env.local`, set `NEXT_PUBLIC_USE_FIREBASE_EMULATOR=false`, and populate your `NEXT_PUBLIC_FIREBASE_*` keys plus `FIREBASE_SERVICE_ACCOUNT_KEY`.
