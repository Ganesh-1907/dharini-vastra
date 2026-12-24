import { useQuery } from '@tanstack/react-query';
import { useDeferredValue, useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { call, client } from '@/api/client';
import { Button, Icon, Picture, Price, Sheet, Skeleton } from '@/components/ui';
import { useSite } from '@/hooks/data';
import { useUi } from '@/stores/ui';

const KEY = 'dv-searches';
const recent = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]; } catch { return []; } };
const remember = (q: string) => { try { localStorage.setItem(KEY, JSON.stringify([q, ...recent().filter((x) => x !== q)].slice(0, 6))); } catch { /* storage is off */ } };

function Panel({ close }: { close: () => void }) {
  const [text, setText] = useState('');
  const [past, setPast] = useState(recent);
  const [settled, setSettled] = useState('');
  const navigate = useNavigate();
  const { data: site } = useSite();
  useEffect(() => { const t = setTimeout(() => setSettled(text.trim()), 200); return () => clearTimeout(t); }, [text]);
  const q = useDeferredValue(settled);
  const { data, isFetching, isError } = useQuery({ queryKey: ['suggest', q], enabled: q.length > 1, queryFn: () => call(client.GET('/search/suggest', { params: { query: { q } } })) });
  const go = (value: string) => { remember(value); close(); void navigate(`/shop?q=${encodeURIComponent(value)}`); };
  const submit = (e: FormEvent) => { e.preventDefault(); if (text.trim()) go(text.trim()); };
  const pill = 'inline-flex min-h-11 items-center border border-line px-4 hover:border-ink';
  return (
    <>
      <form role="search" onSubmit={submit} className="flex gap-2">
        <input autoFocus type="search" enterKeyHint="search" value={text} onChange={(e) => setText(e.target.value)} aria-label="Search sarees" placeholder="Silk, red, wedding" maxLength={100} className="min-h-12 w-full min-w-0 rounded-sm border border-muted/60 bg-surface px-4" />
        <Button type="submit" className="px-5" aria-label="Search"><Icon name="search" /></Button>
      </form>
      {q.length > 1 ? (
        <div className="mt-6" aria-live="polite">
          {isError && <p className="text-muted">Suggestions did not load. Press search to see all results.</p>}
          {isFetching && !data && <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-20" />)}</div>}
          {!!data?.links.length && <div className="mb-5 flex flex-wrap gap-2">{data.links.map((l) => <Link key={l.kind + l.slug} onClick={close} className={pill} to={`/shop?${l.kind}=${l.slug}`}>{l.label}</Link>)}</div>}
          <ul className="divide-y divide-line">{data?.products.map((p) => <li key={p.id}><Link onClick={() => { remember(q); close(); }} to={`/product/${p.slug}`} className="flex gap-4 py-3">
            {p.images[0] && <Picture url={p.images[0].url} alt="" sizes="64px" className="h-20 w-15 shrink-0" />}<span><span className="font-semibold">{p.name}</span><Price price={p.pricePaise} mrp={p.mrpPaise} /></span></Link></li>)}</ul>
          {data && !data.products.length && <p className="text-muted">Nothing matches “{q}”. Try a fabric, a colour or an occasion.</p>}
          {!!data?.products.length && <Button look="quiet" className="mt-3" onClick={() => go(q)}>See all results for “{q}”</Button>}
        </div>
      ) : (
        <div className="mt-8 space-y-8">
          {past.length > 0 && <section><div className="flex items-center justify-between"><h3>Your recent searches</h3><Button look="quiet" onClick={() => { localStorage.removeItem(KEY); setPast([]); }}>Clear</Button></div><div className="mt-2 flex flex-wrap gap-2">{past.map((p) => <button key={p} type="button" className={pill} onClick={() => go(p)}>{p}</button>)}</div></section>}
          <section><h3>Browse by fabric</h3><div className="mt-3 flex flex-wrap gap-2">{site?.fabrics.map((f) => <Link key={f.slug} className={pill} onClick={close} to={`/shop?fabric=${f.slug}`}>{f.name}</Link>)}</div></section>
        </div>
      )}
    </>
  );
}
export function Search() {
  const { searchOpen, setSearchOpen } = useUi();
  const { key } = useLocation();
  useEffect(() => setSearchOpen(false), [key, setSearchOpen]);
  return <Sheet open={searchOpen} onClose={() => setSearchOpen(false)} title="Search"><Panel close={() => setSearchOpen(false)} /></Sheet>;
}
