export type Lang = 'en' | 'ar';
const loc = (l: Lang) => (l === 'ar' ? 'ar-EG' : 'en-US');
export const money = (n: number | null | undefined, l: Lang) =>
  new Intl.NumberFormat(loc(l), { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 2 }).format(n || 0);
export const num = (n: number | null | undefined, l: Lang) => new Intl.NumberFormat(loc(l)).format(n || 0);
export const date = (s: string | null | undefined, l: Lang) =>
  s ? new Intl.DateTimeFormat(loc(l), { dateStyle: 'medium' }).format(new Date(s + 'T00:00:00')) : '';
export const month = (ym: string, l: Lang) => new Intl.DateTimeFormat(loc(l), { month: 'short' }).format(new Date(ym + '-15T00:00:00'));
export const short = (n: number) => (n >= 1000 ? Math.round(n / 1000) + 'k' : String(Math.round(n)));
