const whole = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const exact = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 });
const counts = new Intl.NumberFormat('en-IN');
const compact = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', notation: 'compact', maximumFractionDigits: 1 });

/** ₹1,25,000, with paise only when there are some. */
export const rupees = (paise: number) => (paise % 100 ? exact : whole).format(paise / 100);
export const shortRupees = (paise: number) => compact.format(paise / 100);
export const number = (n: number) => counts.format(n);
export const count = (n: number, one: string, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`;

const zone = { timeZone: 'Asia/Kolkata' } as const;
const day = new Intl.DateTimeFormat('en-IN', { ...zone, day: 'numeric', month: 'short', year: 'numeric' });
const moment = new Intl.DateTimeFormat('en-IN', { ...zone, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const isoDay = new Intl.DateTimeFormat('en-CA', { ...zone, year: 'numeric', month: '2-digit', day: '2-digit' });

export const date = (iso: string) => day.format(new Date(iso));
export const dateTime = (iso: string) => moment.format(new Date(iso));
/** 2026-01-31 as seen in India, for date inputs. */
export const indiaDay = (iso: string | Date) => isoDay.format(new Date(iso));

/** Accepts only the values in a list, so an odd web address cannot break a filter. */
export const oneOf = <T extends string>(value: string | undefined, list: readonly T[]): T | undefined => list.find((x) => x === value);
export const keysOf = <T extends string>(o: Record<T, unknown>) => Object.keys(o) as T[];
