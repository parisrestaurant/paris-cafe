'use client';

import React, { useMemo, useState } from 'react';
import { X, Plus, Minus, Check } from 'lucide-react';
import { MenuItem, SelectedCustomization } from '@/types';
import { formatINR } from '@/lib/utils';
import { useBackClose } from '@/lib/useBackClose';
import { VegBadge } from './MenuItemCard';
import { useCart } from '@/context/CartContext';
import { useToast } from './Toast';

interface CustomizationModalProps {
  item: MenuItem | null;
  onClose: () => void;
}

export function CustomizationModal({ item, onClose }: CustomizationModalProps) {
  useBackClose(Boolean(item), onClose);
  if (!item) return null;
  return <CustomizationModalInner key={item.id} item={item} onClose={onClose} />;
}

function CustomizationModalInner({
  item,
  onClose,
}: {
  item: MenuItem;
  onClose: () => void;
}) {
  const { addItem } = useCart();
  const { showToast } = useToast();

  const initialSelections = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const group of item.customizations || []) {
      if (group.required && group.options.length > 0) {
        map[group.id] = [group.options[0].id];
      } else {
        map[group.id] = [];
      }
    }
    return map;
  }, [item]);

  const [selectedMap, setSelectedMap] = useState<Record<string, string[]>>(initialSelections);
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState('');

  const toggleOption = (groupId: string, optionId: string, maxSelect: number, required: boolean) => {
    setSelectedMap((prev) => {
      const current = prev[groupId] || [];
      const exists = current.includes(optionId);

      if (maxSelect === 1) {
        if (exists && !required) return { ...prev, [groupId]: [] };
        return { ...prev, [groupId]: [optionId] };
      }

      if (exists) {
        if (required && current.length <= 1) return prev;
        return { ...prev, [groupId]: current.filter((id) => id !== optionId) };
      }
      if (current.length >= maxSelect) {
        return { ...prev, [groupId]: [...current.slice(1), optionId] };
      }
      return { ...prev, [groupId]: [...current, optionId] };
    });
  };

  const resolvedCustomizations: SelectedCustomization[] = [];
  let customDelta = 0;

  for (const group of item.customizations || []) {
    const chosenIds = selectedMap[group.id] || [];
    for (const optId of chosenIds) {
      const opt = group.options.find((o) => o.id === optId);
      if (opt) {
        customDelta += opt.priceDelta;
        resolvedCustomizations.push({
          groupId: group.id,
          groupName: group.name,
          optionId: opt.id,
          optionLabel: opt.label,
          priceDelta: opt.priceDelta,
        });
      }
    }
  }

  const unitTotal = item.price + customDelta;
  const grandTotal = unitTotal * quantity;

  const handleConfirm = () => {
    for (const group of item.customizations || []) {
      if (group.required && (selectedMap[group.id] || []).length === 0) {
        showToast(`Please select ${group.name}`, 'error');
        return;
      }
    }
    addItem(item, quantity, resolvedCustomizations, notes);
    showToast(`Added ${item.name} to cart`, 'success');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#2B0E12]/55 p-0 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customize-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-sheet-up w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden rounded-t-[28px] sm:rounded-3xl border border-[#8C5214]/25 bg-[#FCF5EB] shadow-2xl">
        {/* Sticky Bottom Sheet Header */}
        <div className="shrink-0 border-b border-[#8C5214]/15 bg-[#FCF5EB]/98 backdrop-blur-sm">
          <div className="pt-2.5 pb-1 sm:hidden flex justify-center">
            <span className="w-10 h-1 rounded-full bg-[#8C5214]/30" />
          </div>
          <div className="flex items-center justify-between gap-3 px-5 py-3 sm:py-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <VegBadge isVeg={item.isVeg} />
              <div className="min-w-0">
                <h2
                  id="customize-title"
                  className="font-display text-xl sm:text-2xl font-semibold text-[#2B0E12] truncate"
                >
                  {item.name}
                </h2>
                <p className="text-xs font-semibold text-[#45030D]">
                  Base {formatINR(item.price)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-10 w-10 items-center justify-center rounded-full text-[#6A4B42] hover:bg-[#F5DFC2] shrink-0 tap-press"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Options Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {item.description && (
            <p className="text-xs sm:text-sm text-[#6A4B42] leading-relaxed">
              {item.description}
            </p>
          )}

          {(item.customizations || []).map((group) => (
            <div
              key={group.id}
              className="rounded-2xl border border-[#8C5214]/15 bg-[#F5DFC2]/55 p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#2B0E12]">{group.name}</h3>
                <span className="rounded-full bg-[#FCF5EB] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#8C5214]">
                  {group.required ? 'Required' : `Up to ${group.maxSelect}`}
                </span>
              </div>
              <div className="space-y-2">
                {group.options.map((opt) => {
                  const active = (selectedMap[group.id] || []).includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        toggleOption(group.id, opt.id, group.maxSelect, group.required)
                      }
                      className={`w-full min-h-[48px] flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors tap-press ${
                        active
                          ? 'border-[#45030D] bg-[#45030D]/10 text-[#2B0E12] font-semibold'
                          : 'border-[#8C5214]/15 bg-[#FCF5EB] text-[#6A4B42] hover:border-[#B16A10]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-full border shrink-0 ${
                            active
                              ? 'border-[#45030D] bg-[#45030D] text-[#FCF5EB]'
                              : 'border-[#8C5214]/35 bg-white'
                          }`}
                        >
                          {active && <Check className="w-3 h-3 stroke-[2.5]" />}
                        </span>
                        <span className="truncate">{opt.label}</span>
                      </span>
                      <span className="text-xs font-semibold text-[#45030D] shrink-0">
                        {opt.priceDelta > 0 ? `+${formatINR(opt.priceDelta)}` : 'Included'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <div>
            <label
              htmlFor="item-kitchen-note"
              className="block text-[11px] font-semibold uppercase tracking-wider text-[#8C5214] mb-1.5"
            >
              Kitchen Instructions (Optional)
            </label>
            <input
              id="item-kitchen-note"
              type="text"
              maxLength={160}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Less sugar, extra hot, no ice..."
              className="w-full min-h-[46px] rounded-xl border border-[#8C5214]/25 bg-white px-3.5 py-2.5 text-base sm:text-sm text-[#2B0E12] placeholder:text-[#6A4B42]/60 focus:border-[#45030D] focus:outline-none"
            />
          </div>
        </div>

        {/* Sticky Bottom CTA */}
        <div className="shrink-0 border-t border-[#8C5214]/15 bg-[#FCF5EB] px-5 pt-3 pb-[max(0.9rem,env(safe-area-inset-bottom))] flex items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#8C5214]/25 bg-[#F5DFC2] px-2.5 py-1.5 min-h-[48px]">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#2B0E12] hover:bg-white/60 tap-press"
              aria-label="Decrease quantity"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="min-w-5 text-center text-sm font-bold text-[#2B0E12]">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity((q) => q + 1)}
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#2B0E12] hover:bg-white/60 tap-press"
              aria-label="Increase quantity"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleConfirm}
            className="flex-1 min-h-[48px] rounded-full bg-[#45030D] px-6 py-3 text-sm font-semibold text-[#FCF5EB] hover:bg-[#320209] transition-colors tap-press"
          >
            Add · {formatINR(grandTotal)}
          </button>
        </div>
      </div>
    </div>
  );
}
