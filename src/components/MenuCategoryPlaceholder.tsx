'use client';

import React from 'react';
import {
  ChefHat,
  Cherry,
  Citrus,
  Coffee,
  CupSoda,
  Drumstick,
  Fish,
  Flame,
  GlassWater,
  IceCreamBowl,
  IceCreamCone,
  Layers,
  Leaf,
  PlusCircle,
  Salad,
  Sandwich,
  Snowflake,
  Soup,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-react';

interface CategoryVisual {
  label: string;
  bg: string;
  accent: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: React.ComponentType<{ className?: string }>;
}

const DEFAULT_VISUAL: CategoryVisual = {
  label: 'Paris Cafe',
  bg: 'from-[#EAD0AE] via-[#F5DFC2] to-[#E2C298]',
  accent: 'text-[#45030D]',
  icon: UtensilsCrossed,
};

function resolveCategoryVisual(categoryName?: string): CategoryVisual {
  const key = (categoryName || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

  if (!key) return DEFAULT_VISUAL;

  if (key.includes('hot drink') || key.includes('tea') || key === 'coffee') {
    return {
      label: categoryName || 'Hot Drinks',
      bg: 'from-[#E6C59C] via-[#F5DFC2] to-[#D9B182]',
      accent: 'text-[#45030D]',
      icon: Coffee,
    };
  }
  if (key.includes('fresh juice') || key.includes('juice')) {
    return {
      label: categoryName || 'Fresh Juices',
      bg: 'from-[#F7E0B8] via-[#FCF5EB] to-[#EED09D]',
      accent: 'text-[#8C5214]',
      icon: Citrus,
    };
  }
  if (key.includes('ice coffee') || key.includes('iced coffee') || key.includes('cold brew')) {
    return {
      label: categoryName || 'Ice Coffee',
      bg: 'from-[#E4C9A8] via-[#F5DFC2] to-[#D4B08A]',
      accent: 'text-[#2B0E12]',
      icon: Coffee,
      badge: Snowflake,
    };
  }
  if (key.includes('ice cream shake')) {
    return {
      label: categoryName || 'Ice Cream Shake',
      bg: 'from-[#F3DEC4] via-[#FCF5EB] to-[#E7C69E]',
      accent: 'text-[#45030D]',
      icon: IceCreamCone,
    };
  }
  if (key.includes('dry fruit shake') || key.includes('dry fruit')) {
    return {
      label: categoryName || 'Dry Fruit Shake',
      bg: 'from-[#E5C9A3] via-[#F5DFC2] to-[#D7B385]',
      accent: 'text-[#8C5214]',
      icon: Sparkles,
    };
  }
  if (key.includes('special shake')) {
    return {
      label: categoryName || 'Special Shake',
      bg: 'from-[#E9CEAB] via-[#F8E9D4] to-[#DCBC93]',
      accent: 'text-[#45030D]',
      icon: Sparkles,
      badge: CupSoda,
    };
  }
  if (key.includes('milkshake') || key.includes('shake')) {
    return {
      label: categoryName || 'Milkshakes',
      bg: 'from-[#F4E1C8] via-[#FCF5EB] to-[#E8C9A4]',
      accent: 'text-[#45030D]',
      icon: CupSoda,
    };
  }
  if (key.includes('mojito')) {
    return {
      label: categoryName || 'Mojito',
      bg: 'from-[#EFE2C6] via-[#FCF5EB] to-[#E2D0AC]',
      accent: 'text-[#2B0E12]',
      icon: GlassWater,
      badge: Leaf,
    };
  }
  if (key.includes('falooda')) {
    return {
      label: categoryName || 'Falooda',
      bg: 'from-[#F0D5BC] via-[#FCF5EB] to-[#E4C0A2]',
      accent: 'text-[#45030D]',
      icon: IceCreamBowl,
    };
  }
  if (key.includes('fruit salad') || key.includes('salad')) {
    return {
      label: categoryName || 'Fruit Salad',
      bg: 'from-[#F6E1C2] via-[#FCF5EB] to-[#E8CB9F]',
      accent: 'text-[#8C5214]',
      icon: Salad,
      badge: Cherry,
    };
  }
  if (key.includes('scoop') || key.includes('ice cream')) {
    return {
      label: categoryName || 'Scoops',
      bg: 'from-[#F4DFC4] via-[#FCF5EB] to-[#E7C8A2]',
      accent: 'text-[#45030D]',
      icon: IceCreamCone,
    };
  }
  if (key.includes('lemonade')) {
    return {
      label: categoryName || 'Fresh Lemonades',
      bg: 'from-[#F9E7C4] via-[#FCF5EB] to-[#EFD5A2]',
      accent: 'text-[#8C5214]',
      icon: Citrus,
      badge: GlassWater,
    };
  }
  if (key.includes('smoothie')) {
    return {
      label: categoryName || 'Smoothies',
      bg: 'from-[#F2DAC0] via-[#FCF5EB] to-[#E5C4A1]',
      accent: 'text-[#45030D]',
      icon: Cherry,
      badge: CupSoda,
    };
  }
  if (key.includes('starter')) {
    return {
      label: categoryName || 'Starters',
      bg: 'from-[#E9C9A4] via-[#F5DFC2] to-[#DAB287]',
      accent: 'text-[#45030D]',
      icon: Flame,
    };
  }
  if (key.includes('fish')) {
    return {
      label: categoryName || 'Fish Items',
      bg: 'from-[#EBD4B7] via-[#FCF5EB] to-[#DFBF99]',
      accent: 'text-[#2B0E12]',
      icon: Fish,
    };
  }
  if (key.includes('club sandwich')) {
    return {
      label: categoryName || 'Club Sandwich',
      bg: 'from-[#EBD0AC] via-[#F5DFC2] to-[#DEB98E]',
      accent: 'text-[#45030D]',
      icon: Layers,
    };
  }
  if (key.includes('sandwich')) {
    return {
      label: categoryName || 'Sandwiches',
      bg: 'from-[#EED5B6] via-[#FCF5EB] to-[#E1BF96]',
      accent: 'text-[#8C5214]',
      icon: Sandwich,
    };
  }
  if (key.includes('burger')) {
    return {
      label: categoryName || 'Burgers',
      bg: 'from-[#E8C8A2] via-[#F5DFC2] to-[#D9B184]',
      accent: 'text-[#45030D]',
      icon: Sandwich,
      badge: Flame,
    };
  }
  if (key.includes('wrap')) {
    return {
      label: categoryName || 'Wraps',
      bg: 'from-[#EED6B8] via-[#F5DFC2] to-[#E0BF97]',
      accent: 'text-[#8C5214]',
      icon: Layers,
      badge: Leaf,
    };
  }
  if (key.includes('roll')) {
    return {
      label: categoryName || 'Rolls',
      bg: 'from-[#EBD0AF] via-[#F5DFC2] to-[#DDBB92]',
      accent: 'text-[#45030D]',
      icon: UtensilsCrossed,
    };
  }
  if (key.includes('pasta')) {
    return {
      label: categoryName || 'Pasta',
      bg: 'from-[#F0D7B8] via-[#FCF5EB] to-[#E2C198]',
      accent: 'text-[#45030D]',
      icon: UtensilsCrossed,
      badge: Sparkles,
    };
  }
  if (key.includes('soup')) {
    return {
      label: categoryName || 'Soups',
      bg: 'from-[#E8CBA7] via-[#F5DFC2] to-[#D9B58A]',
      accent: 'text-[#45030D]',
      icon: Soup,
    };
  }
  if (key.includes('momo')) {
    return {
      label: categoryName || 'Momos',
      bg: 'from-[#EED5B6] via-[#FCF5EB] to-[#E1C098]',
      accent: 'text-[#2B0E12]',
      icon: ChefHat,
    };
  }
  if (key.includes('fried chicken') || key.includes('chicken')) {
    return {
      label: categoryName || 'Fried Chicken',
      bg: 'from-[#E7C39B] via-[#F5DFC2] to-[#D7AA7A]',
      accent: 'text-[#45030D]',
      icon: Drumstick,
    };
  }
  if (key.includes('add on') || key.includes('addon') || key.includes('add-on')) {
    return {
      label: categoryName || 'Add-ons',
      bg: 'from-[#F2DEC5] via-[#FCF5EB] to-[#E6C9A5]',
      accent: 'text-[#8C5214]',
      icon: PlusCircle,
    };
  }

  return {
    ...DEFAULT_VISUAL,
    label: categoryName || 'Paris Cafe',
  };
}

interface MenuCategoryPlaceholderProps {
  categoryName?: string;
  compact?: boolean;
  className?: string;
}

export function MenuCategoryPlaceholder({
  categoryName,
  compact = false,
  className = '',
}: MenuCategoryPlaceholderProps) {
  const visual = resolveCategoryVisual(categoryName);
  const Icon = visual.icon;
  const Badge = visual.badge;

  return (
    <div
      role="img"
      aria-label={`${visual.label} placeholder`}
      className={`relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-gradient-to-br ${visual.bg} ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-6 -right-6 h-20 w-20 rounded-full bg-[#45030D]/[0.06]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-7 -left-6 h-24 w-24 rounded-full bg-[#8C5214]/[0.09]"
      />

      <div
        className={`relative flex items-center justify-center rounded-full border border-[#8C5214]/20 bg-[#FCF5EB]/85 shadow-xs ${
          compact ? 'h-10 w-10' : 'h-14 w-14 sm:h-16 sm:w-16'
        }`}
      >
        <Icon
          className={`${visual.accent} ${
            compact ? 'h-5 w-5' : 'h-7 w-7 sm:h-8 sm:w-8'
          }`}
        />
        {Badge && !compact && (
          <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border border-[#8C5214]/20 bg-[#45030D] text-[#E2AA58] shadow-xs">
            <Badge className="h-3.5 w-3.5" />
          </span>
        )}
      </div>

      {!compact && (
        <span className="relative mt-2 px-3 text-center text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6A4B42] line-clamp-1">
          {visual.label}
        </span>
      )}
    </div>
  );
}
