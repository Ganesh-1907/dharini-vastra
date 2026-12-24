import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { api, call } from '@/api/client';
import type { Settings } from '@/api/types';
import { PageHeader, Tabs } from '@/ui/page';
import { QueryView, SkeletonRows } from '@/ui/states';
import NotFoundPage from '../NotFoundPage';
import type { SectionKey } from './settings-form';
import { ShippingForm } from './ShippingForm';
import { HomeForm, InventoryForm, ReturnsForm } from './SmallForms';
import { StoreForm } from './StoreForm';
import { TaxForm } from './TaxForm';

const SECTIONS: Record<SectionKey, string> = { store: 'Store', shipping: 'Shipping', tax: 'Tax and GSTIN', returns: 'Returns', inventory: 'Inventory', home: 'Home page' };
const isSection = (v: string): v is SectionKey => Object.hasOwn(SECTIONS, v);

function SectionForm({ section, settings }: { section: SectionKey; settings: Settings }) {
  switch (section) {
    case 'store': return <StoreForm value={settings.store} />;
    case 'shipping': return <ShippingForm value={settings.shipping} />;
    case 'tax': return <TaxForm value={settings.tax} />;
    case 'returns': return <ReturnsForm value={settings.returns} />;
    case 'inventory': return <InventoryForm value={settings.inventory} />;
    case 'home': return <HomeForm value={settings.home} />;
  }
}

function SettingsView({ section }: { section: SectionKey }) {
  const query = useQuery({ queryKey: ['settings'], queryFn: () => call(api.GET('/admin/settings')), refetchOnMount: 'always' });
  return (
    <>
      <PageHeader title="Settings" />
      <Tabs label="Settings" items={Object.entries(SECTIONS).map(([key, label]) => ({ to: `/settings/${key}`, label, current: key === section }))} />
      {/* Wait for a fresh copy: a form keeps what it starts with, and saving replaces the whole section. */}
      {query.isFetchedAfterMount ? <QueryView query={query}>{(settings) => <SectionForm key={section} section={section} settings={settings} />}</QueryView> : <SkeletonRows />}
    </>
  );
}

export default function SettingsPage() {
  const { section = '' } = useParams();
  return isSection(section) ? <SettingsView section={section} /> : <NotFoundPage />;
}
