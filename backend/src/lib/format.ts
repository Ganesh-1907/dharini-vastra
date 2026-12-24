export const rupees = (paise: number) =>
  '₹' + (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 });
export const slugify = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'item';
export const formatDate = (d: Date) =>
  d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' });
export const indiaYear = (d = new Date()) => Number(d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', year: 'numeric' }));

const IST_MS = 5.5 * 3_600_000;
export const startOfIndiaDay = (d = new Date()) => new Date(Math.floor((d.getTime() + IST_MS) / 86_400_000) * 86_400_000 - IST_MS);
export const startOfIndiaMonth = (d = new Date()) => {
  const i = new Date(d.getTime() + IST_MS);
  return new Date(Date.UTC(i.getUTCFullYear(), i.getUTCMonth(), 1) - IST_MS);
};
/** A date picked in the admin panel (YYYY-MM-DD) read as an Indian calendar day. */
export const indiaDate = (day: string, end = false) => new Date(`${day}T${end ? '23:59:59.999' : '00:00:00.000'}+05:30`);
