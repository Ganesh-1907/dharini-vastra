import { Tabs } from '@/ui/page';

const TABS = [['hero', 'Hero slides'], ['banner', 'Banners'], ['lookbook', 'Lookbook'], ['story', 'Story of the weave'], ['pages', 'Pages'], ['newsletter', 'Newsletter']] as const;

export function ContentTabs({ current }: { current: (typeof TABS)[number][0] }) {
  return <Tabs label="Store content" items={TABS.map(([key, label]) => ({ to: `/content/${key}`, label, current: key === current }))} />;
}
