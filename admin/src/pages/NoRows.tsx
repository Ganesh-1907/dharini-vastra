import type { ReactNode } from 'react';
import { Button } from '@/ui/button';
import { Empty } from '@/ui/states';

/** Why a list is empty: past the last page, nothing matches the filters, or nothing exists yet. */
export function NoRows({ page, filtered, onFirst, onClear, title, children }: { page: number; filtered: boolean; onFirst: () => void; onClear: () => void; title: string; children?: ReactNode }) {
  if (page > 1) return <Empty title="Nothing on this page"><Button onClick={onFirst}>Go to the first page</Button></Empty>;
  if (filtered) return <Empty title="Nothing matches"><p className="mb-3">Try other words or fewer filters.</p><Button onClick={onClear}>Clear filters</Button></Empty>;
  return <Empty title={title}>{children}</Empty>;
}
