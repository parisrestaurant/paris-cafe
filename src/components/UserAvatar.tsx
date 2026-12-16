'use client';

import React, { useState } from 'react';

interface UserAvatarProps {
  src?: string | null;
  name?: string | null;
  className?: string;
  textClassName?: string;
}

export function UserAvatar({
  src,
  name,
  className = 'h-10 w-10 rounded-2xl',
  textClassName = 'text-sm',
}: UserAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const initial = (name || 'P').trim().charAt(0).toUpperCase() || 'P';
  const showImage = Boolean(src && src !== failedSrc);

  return (
    <span
      className={`inline-flex items-center justify-center overflow-hidden bg-[#45030D] font-bold text-[#FCF5EB] shrink-0 ${className}`}
    >
      {showImage ? (
        <img
          src={src!}
          alt={name || 'Guest avatar'}
          className="h-full w-full object-cover"
          onError={() => setFailedSrc(src || null)}
        />
      ) : (
        <span className={textClassName}>{initial}</span>
      )}
    </span>
  );
}
