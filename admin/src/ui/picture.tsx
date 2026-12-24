import { useState } from 'react';
import { imageUrl } from '@/lib/image';

/** A stored picture, or a quiet cloth pattern when there is none or it fails to load. */
export function Picture({ src, alt = '', className = '', width = 400, focusX }: { src: string | null; alt?: string; className?: string; width?: 400 | 800 | 1200; focusX?: number }) {
  const [broken, setBroken] = useState<string | null>(null);
  if (!src || broken === src) {
    return <div role={alt ? 'img' : undefined} aria-label={alt || undefined} className={`bg-[repeating-linear-gradient(135deg,var(--line)_0_2px,transparent_2px_7px)] ${className}`} />;
  }
  return (
    <img
      src={imageUrl(src, width)} alt={alt} loading="lazy" decoding="async" onError={() => setBroken(src)}
      className={`bg-sunken object-cover ${className}`} style={focusX === undefined ? undefined : { objectPosition: `${focusX}% 50%` }}
    />
  );
}
