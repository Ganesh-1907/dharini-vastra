import type { Schemas } from '@/api/client';

const SITES = [['instagram', 'Instagram', 'instagram.com/'], ['facebook', 'Facebook', 'facebook.com/'], ['youtube', 'YouTube', 'youtube.com/@'], ['twitter', 'Twitter', 'x.com/']] as const;

/** The social pages the owner has filled in. A field may hold a full address or just the account name. */
export const socialLinks = (store: Schemas['Site']['store'] | undefined) =>
  SITES.flatMap(([icon, name, site]) => {
    const v = store?.[icon].trim();
    return v ? [{ icon, name, url: /^https?:\/\//.test(v) ? v : `https://www.${site}${v.replace(/^@/, '')}` }] : [];
  });
