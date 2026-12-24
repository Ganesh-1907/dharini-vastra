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
export function Cloth({ image, alt = '', name, sizes, focusX, className = '' }: { image: string | null; alt?: string; name: string; sizes: string; focusX?: number; className?: string }) {
  return image ? <Picture url={image} alt={alt} sizes={sizes} focusX={focusX} className={`size-full ${className}`} /> : <Weave name={name} className={`size-full ${className}`} />;
}
export const Heading = ({ title, text, children }: { title: string; text?: string; children?: ReactNode }) => (
  <header className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-3 md:mb-12">
    <div className="max-w-2xl"><h2>{title}</h2>{text && <p className="mt-3 text-muted">{text}</p>}</div>{children}
  </header>
);
