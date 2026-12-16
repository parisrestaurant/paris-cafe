'use client';

import React, { useMemo, useState } from 'react';
import { X, Plus, Minus } from 'lucide-react';
import { MenuItem, SelectedCustomization } from '@/types';
import { formatINR } from '@/lib/utils';
import { VegBadge } from './MenuItemCard';
import { useCart } from '@/context/CartContext';
import { useToast } from './Toast';

interface CustomizationModalProps {
  item: MenuItem | null;
  onClose: () => void;
}

export function CustomizationModal({ item, onClose }: CustomizationModalProps) {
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#2B0E12]/50 p-0 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customize-title"
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] shadow-2xl">
        <div className="sticky top-0 z-10 border-b border-[#8C5214]/15 bg-[#FCF5EB]/95 backdrop-blur-sm">
          <div className="pt-2.5 pb-0.5 sm:hidden flex justify-center">
            <span className="w-10 h-1 rounded-full bg-[#8C5214]/30" />
          </div>
          <div className="flex items-center justify-between px-5 py-3.5 sm:py-4">
            <div className="flex items-center gap-2.5">
              <VegBadge isVeg={item.isVeg} />
              <h2 id="customize-title" className="font-display text-2xl font-semibold text-[#2B0E12]">
                {item.name}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-2 text-[#6A4B42] hover:bg-[#F5DFC2]"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5">
          <p className="text-sm text-[#6A4B42] leading-relaxed">{item.description}</p>

          {(item.customizations || []).map((group) => (
            <div
              key={group.id}
              className="rounded-2xl border border-[#8C5214]/15 bg-[#F5DFC2]/60 p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#2B0E12]">{group.name}</h3>
                <span className="text-[11px] font-medium uppercase tracking-wider text-[#8C5214]">
                  {group.required ? 'Required' : `Optional · Up to ${group.maxSelect}`}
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
                      className={`w-full flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors ${
                        active
                          ? 'border-[#45030D] bg-[#45030D]/10 text-[#2B0E12] font-medium'
                          : 'border-[#8C5214]/15 bg-[#FCF5EB] text-[#6A4B42] hover:border-[#B16A10]'
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span className="text-xs font-semibold text-[#45030D]">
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
              className="block text-xs font-semibold uppercase tracking-wider text-[#8C5214] mb-1.5"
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
              className="w-full rounded-xl border border-[#8C5214]/25 bg-[#FCF5EB] px-3.5 py-2.5 text-sm text-[#2B0E12] placeholder:text-[#6A4B42]/60 focus:border-[#45030D] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between gap-4 pt-3 border-t border-[#8C5214]/15">
            <div className="inline-flex items-center gap-3 rounded-full border border-[#8C5214]/25 bg-[#F5DFC2] px-3 py-1.5">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="p-1 text-[#2B0E12]"
                aria-label="Decrease quantity"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="min-w-5 text-center text-sm font-bold">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => q + 1)}
                className="p-1 text-[#2B0E12]"
                aria-label="Increase quantity"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleConfirm}
              className="flex-1 rounded-full bg-[#45030D] px-6 py-3 text-sm font-semibold text-[#FCF5EB] hover:bg-[#320209] transition-colors"
            >
              Add to Order · {formatINR(grandTotal)}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
