import { useState } from 'react';
import mentorQLogo from '@/assets/mentorq-logo.svg?inline';

const FALLBACK_LOGO = mentorQLogo;

export interface BrandLogoProps {
  src?: string;
  alt: string;
  width: number;
  height: number;
  className?: string;
}

export function BrandLogo({
  src,
  alt,
  width,
  height,
  className,
}: BrandLogoProps) {
  const normalizedSrc = src?.trim() || FALLBACK_LOGO;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const resolvedSrc = failedSrc === normalizedSrc ? FALLBACK_LOGO : normalizedSrc;

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      width={width}
      height={height}
      className={className}
      onError={() => setFailedSrc(normalizedSrc)}
    />
  );
}
