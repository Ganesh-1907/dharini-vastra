import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Picture } from '@/components/ui';
import { Weave } from './Weave';

/** Links typed in the admin panel can point inside the store or to another site. */
export function SmartLink({ to, className, children }: { to: string; className?: string; children: ReactNode }) {
  if (to.startsWith('/')) return <Link to={to} className={className}>{children}</Link>;
  if (/^https?:\/\//.test(to)) return <a href={to} target="_blank" rel="noopener noreferrer" className={className}>{children}</a>;
  return null;
}
/** The owner's photo, or a drawn weave when there is none. */
export function Cloth({ image, alt = '', name, sizes, focusX, eager, className = '' }: { image: string | null; alt?: string; name: string; sizes: string; focusX?: number; eager?: boolean; className?: string }) {
  return image ? <Picture url={image} alt={alt} sizes={sizes} focusX={focusX} eager={eager} className={`size-full ${className}`} /> : <Weave name={name} className={`size-full ${className}`} />;
}
