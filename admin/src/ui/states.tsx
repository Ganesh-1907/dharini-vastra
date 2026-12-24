import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { messageOf } from '@/api/errors';
import { Button } from './button';
import { Icon } from './icon';

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 border-l-4 border-danger bg-danger-soft p-4">
      <p>{message}</p>
      <Button onClick={onRetry}>Try again</Button>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-14 text-center">
      <Lotus />
      <p className="text-base font-semibold">{title}</p>
      {children && <div className="max-w-md text-muted">{children}</div>}
    </div>
  );
}

function Lotus() {
  return (
    <svg aria-hidden="true" width="56" height="36" viewBox="0 0 56 36" fill="none" stroke="currentColor" strokeWidth="1.4" className="text-gold">
      <path d="M28 3c6 7 8 15 0 27-8-12-6-20 0-27zM28 30c-9-2-14-9-14-19 7 2 12 8 14 19zM28 30c9-2 14-9 14-19-7 2-12 8-14 19zM28 30C16 32 7 28 3 19c9-1 18 2 25 11zM28 30c12 2 21-2 25-11-9-1-18 2-25 11z" strokeLinejoin="round" />
    </svg>
  );
}

export function SkeletonRows({ rows = 8 }: { rows?: number }) {
  return (
    <div role="status" className="space-y-3 py-3">
      <span className="sr-only">Loading</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4">
          <div className="skeleton size-10" />
          <div className="skeleton h-4 grow" />
          <div className="skeleton hidden h-4 w-1/5 sm:block" />
          <div className="skeleton h-4 w-16" />
        </div>
      ))}
    </div>
  );
}

/** Loading, error and ready states of one query. */
export function QueryView<T>({ query, loading, children }: { query: UseQueryResult<T>; loading?: ReactNode; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) {
    return (
      <div aria-busy={query.isPlaceholderData || undefined} className={query.isPlaceholderData ? 'opacity-60 transition-opacity' : undefined}>
        {query.isError && (
          <p role="alert" className="mb-3 flex flex-wrap items-center gap-3 bg-warn-soft px-3 py-2 text-warn">
            <Icon name="alert" />This may be out of date. {messageOf(query.error)}
            <Button look="quiet" onClick={() => void query.refetch()}>Refresh</Button>
          </p>
        )}
        {children(query.data)}
      </div>
    );
  }
  if (query.isError) return <ErrorState message={messageOf(query.error)} onRetry={() => void query.refetch()} />;
  return loading ?? <SkeletonRows />;
}
