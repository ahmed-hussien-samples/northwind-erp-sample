import { useApp } from '@/lib/app-context';
import { short } from '@/lib/format';
import type { Row } from '@/lib/api';

export function MonthlyChart({ data }: { data: Row[] }) {
  const { t, month } = useApp();
  const W = 360, H = 190, pl = 8, pb = 22;
  const mx = Math.max(1, ...data.flatMap(d => [d.sales, d.purchases])), bw = (W - pl * 2) / data.length;
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-48 w-full" role="img" aria-label={t('salesVsPurchases')}>
        {data.map((d, i) => {
          const x = pl + i * bw, h1 = ((H - pb - 14) * d.sales) / mx, h2 = ((H - pb - 14) * d.purchases) / mx, w = bw * 0.34;
          return (
            <g key={d.month} className="fill-muted-foreground text-[11px]">
              <rect x={x + bw * 0.12} y={H - pb - h1} width={w} height={h1} rx={2} fill="var(--primary)" />
              <rect x={x + bw * 0.12 + w + 2} y={H - pb - h2} width={w} height={h2} rx={2} fill="var(--accent)" />
              <text x={x + bw / 2} y={H - 6} textAnchor="middle">{month(d.month)}</text>
              <text x={x + bw * 0.12 + w / 2} y={H - pb - h1 - 3} textAnchor="middle">{short(d.sales)}</text>
            </g>
          );
        })}
      </svg>
      <div className="mt-1 flex gap-4 text-[13px] text-muted-foreground">
        <span className="flex items-center gap-1.5"><i className="inline-block size-2.5 rounded-sm bg-primary" />{t('salesLbl')}</span>
        <span className="flex items-center gap-1.5"><i className="inline-block size-2.5 rounded-sm bg-accent" />{t('purchasesLbl')}</span>
      </div>
    </div>
  );
}

export function BarList({ items, fmt }: { items: { label: string; value: number }[]; fmt: (n: number) => string }) {
  const { t } = useApp();
  if (!items.length) return <div className="p-6 text-center text-muted-foreground">{t('none')}</div>;
  const m = Math.max(1, ...items.map(i => i.value));
  return <div>{items.map(i => (
    <div key={i.label} className="my-1.5 flex items-center gap-2 text-[13px]">
      <span className="w-2/5 shrink-0 truncate">{i.label}</span>
      <span className="h-3.5 flex-1 overflow-hidden rounded bg-muted"><i className="block h-full bg-primary" style={{ width: `${Math.max(2, (i.value / m) * 100)}%` }} /></span>
      <span className="tabular-nums">{fmt(i.value)}</span>
    </div>
  ))}</div>;
}
