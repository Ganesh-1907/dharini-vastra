import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { call, client } from '@/api/client';
import { Button, Failed, LinkButton, Meta, Skeleton } from '@/components/ui';
import { useSite } from '@/hooks/data';
import { phoneText } from '@/lib/format';
import { openExternal } from '@/native';
import { Markdown } from './Markdown';

const Row = ({ name, children }: { name: string; children: ReactNode }) => <div className="border-t border-line py-4 last:border-b sm:grid sm:grid-cols-[9rem_1fr]"><dt className="font-semibold">{name}</dt><dd className="whitespace-pre-line [overflow-wrap:anywhere]">{children}</dd></div>;
/** Social fields may hold a full address or just the account name. */
const social = (site: string, v: string) => (/^https?:\/\//.test(v) ? v : `https://www.${site}.com/${v.replace(/^@/, '')}`);

export default function Contact() {
  const site = useSite();
  const page = useQuery({ queryKey: ['page', 'contact'], queryFn: () => call(client.GET('/pages/{slug}', { params: { path: { slug: 'contact' } } })), retry: false });
  if (site.isError) return <Failed error={site.error} retry={() => void site.refetch()} />;
  const s = site.data?.store;
  const digits = s?.whatsapp.replace(/\D/g, '') ?? '';
  const whatsapp = digits.length === 10 ? `91${digits}` : digits;
  const out = 'link inline-flex min-h-11 items-center sm:min-h-0';
  return (
    <div className="container-page grid gap-12 py-14 md:grid-cols-2 md:gap-16 md:py-20">
      <Meta title={page.data?.title ?? 'Contact us'} description={page.data?.subtitle || 'Ask about a drape, a colour or an order.'} />
      <div>
        <h1>{page.data?.title ?? 'Contact us'}</h1>{page.data?.subtitle && <p className="mt-4 text-lg text-muted">{page.data.subtitle}</p>}
        {page.data?.body && <div className="mt-8"><Markdown text={page.data.body} /></div>}
        <div className="mt-8 flex flex-wrap gap-3">
          {whatsapp && <Button onClick={() => void openExternal(`https://wa.me/${whatsapp}`)}>Chat on WhatsApp</Button>}
          <LinkButton to="/track" look="outline">Track an order</LinkButton>
        </div>
      </div>
      {!s ? <Skeleton className="h-64" /> : (
        <div>
          <dl>
            {s.phone && <Row name="Phone"><a className={out} href={`tel:${s.phone.replace(/\s/g, '')}`}>{phoneText(s.phone)}</a></Row>}
            {s.email && <Row name="Email"><a className={out} href={`mailto:${s.email}`}>{s.email}</a></Row>}
            {s.address && <Row name="Address">{s.address}</Row>}{s.hours && <Row name="Hours">{s.hours}</Row>}
            {s.instagram && <Row name="Instagram"><a className={out} href={social('instagram', s.instagram)} target="_blank" rel="noopener noreferrer">Dharini Vastra on Instagram</a></Row>}
            {s.facebook && <Row name="Facebook"><a className={out} href={social('facebook', s.facebook)} target="_blank" rel="noopener noreferrer">Dharini Vastra on Facebook</a></Row>}
          </dl>
          {!(s.phone || s.email || s.address || whatsapp) && <p className="text-muted">For help with an order, open it from My orders. You can see its status, cancel it or ask for a return there.</p>}
        </div>
      )}
    </div>
  );
}
