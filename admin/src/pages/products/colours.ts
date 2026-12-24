import type { VariantInput } from '@/api/types';

type Family = VariantInput['colourFamily'];
/** A starting shade for each colour family in the store's filter. This is product data, not styling. */
export const FAMILY_HEX: Record<Family, string> = {
  Red: '#B3202A', Maroon: '#6E0F1C', Pink: '#D65A86', Orange: '#D96B27', Yellow: '#E3B62F', Gold: '#C2973B', Green: '#2F7048',
  Blue: '#2B4C8C', Purple: '#6A3D83', Brown: '#7A4F33', Black: '#1D1A1B', White: '#F6F1E7', Grey: '#85807C', Multicolour: '#A0524A',
};
export const FAMILIES = Object.keys(FAMILY_HEX) as Family[];
export const guessFamily = (name: string) => FAMILIES.find((f) => name.toLowerCase().split(/\W+/).includes(f.toLowerCase()));
