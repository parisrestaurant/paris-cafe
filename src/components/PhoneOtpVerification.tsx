'use client';

import React, { useState } from 'react';
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { AlertCircle, CheckCircle2, Loader2, Pencil, Phone } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from './Toast';

interface PhoneOtpVerificationProps {
  onVerified?: (phoneE164: string) => void;
}

export function PhoneOtpVerification({ onVerified }: PhoneOtpVerificationProps) {
  const { firebaseUser, profile, refreshProfile, getToken } = useAuth();
  const { showToast } = useToast();

  const [phoneInput, setPhoneInput] = useState(profile?.phoneNumber || '');
  const [editing, setEditing] = useState(!profile?.phoneNumber);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSavePhone = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!firebaseUser) {
      setError('Please sign in with Google first.');
      return;
    }

    const parsed = parsePhoneNumberFromString(phoneInput.trim(), 'IN');
    if (!parsed || !parsed.isValid()) {
      setError(
        'Enter a valid 10-digit Indian mobile number or international E.164 number (e.g. +91 98765 43210).'
      );
      return;
    }

    setSaving(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Session expired. Please sign in again.');

      const res = await fetch('/api/auth/sync-phone', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ phoneNumber: parsed.number }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not save mobile number.');
      }

      await refreshProfile();
      setEditing(false);
      showToast('Mobile number saved!', 'success');
      if (onVerified && data.phoneNumber) {
        onVerified(data.phoneNumber);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save mobile number.');
    } finally {
      setSaving(false);
    }
  };

  if (profile?.phoneNumber && !editing) {
    return (
      <div className="space-y-2">
        <div className="rounded-xl sm:rounded-2xl border border-[#45030D]/30 bg-[#B16A10]/12 p-3 sm:p-4 flex items-center justify-between gap-2.5 min-w-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 text-[#45030D] shrink-0" />
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-semibold text-[#2B0E12]">Mobile Number Saved</p>
              <p className="text-[11px] sm:text-xs text-[#6A4B42] font-mono truncate">
                {profile.phoneNumber}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setPhoneInput(profile.phoneNumber || '');
              setEditing(true);
              setError(null);
            }}
            className="inline-flex items-center gap-1 rounded-full border border-[#8C5214]/25 bg-[#FCF5EB] px-2.5 py-1 text-[11px] font-semibold text-[#45030D] hover:bg-[#F5DFC2] shrink-0"
          >
            <Pencil className="w-3 h-3" />
            Edit
          </button>
        </div>
        <p className="text-[11px] leading-snug text-[#6A4B42]">
          Note: Providing a fake phone number may lead to loyalty card suspension and your order being treated as a trash order.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-xl sm:rounded-2xl border border-[#8C5214]/25 bg-[#FCF5EB] p-3.5 sm:p-5 space-y-3 min-w-0">
      <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
        <div className="rounded-xl bg-[#B16A10]/15 p-2 sm:p-2.5 text-[#45030D] shrink-0">
          <Phone className="w-4 h-4 sm:w-5 sm:h-5" />
        </div>
        <div className="min-w-0">
          <h3 className="text-xs sm:text-sm font-semibold text-[#2B0E12]">
            Enter Mobile Number
          </h3>
          <p className="text-[11px] sm:text-xs text-[#6A4B42] mt-0.5 leading-snug">
            Used by Paris Cafe staff to confirm your order and link your loyalty card.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 break-words">
          {error}
        </div>
      )}

      <form onSubmit={handleSavePhone} className="space-y-2.5">
        <div>
          <label
            htmlFor="otp-phone-input"
            className="block text-[11px] sm:text-xs font-medium text-[#6A4B42] mb-1"
          >
            Mobile Number (+91 or E.164)
          </label>
          <div className="relative">
            <Phone className="w-4 h-4 text-[#8C5214] absolute left-3 sm:left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="otp-phone-input"
              type="tel"
              required
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full rounded-xl border border-[#8C5214]/25 bg-[#F5DFC2]/50 pl-9 sm:pl-10 pr-3 sm:pr-4 py-2 sm:py-2.5 text-base sm:text-sm text-[#2B0E12] focus:border-[#45030D] focus:outline-none"
            />
          </div>
        </div>

        <div className="rounded-xl border border-amber-300/80 bg-amber-50/90 px-3 py-2 flex items-start gap-2 text-[11px] leading-snug text-amber-900">
          <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
          <span>
            <strong>Note:</strong> Fake phone numbers may lead to loyalty card suspension and your order being considered as a trash order.
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="submit"
            disabled={saving}
            className="flex-1 inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#45030D] px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#FCF5EB] hover:bg-[#320209] disabled:opacity-50 transition-colors"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
            {saving ? 'Saving...' : 'Save Mobile Number'}
          </button>
          {profile?.phoneNumber && (
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded-full border border-[#8C5214]/25 px-3.5 py-2.5 text-xs font-semibold text-[#6A4B42] hover:text-[#2B0E12]"
            >
              Cancel
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
