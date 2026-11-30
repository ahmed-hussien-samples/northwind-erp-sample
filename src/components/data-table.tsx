import type { ReactNode } from 'react';
import { useApp } from '@/lib/app-context';
import type { Row } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const BADGE: Record<string, 'success' | 'warning' | 'danger'> = { confirmed: 'success', received: 'success', paid: 'success', approved: 'success', active: 'success', draft: 'warning', ordered: 'warning', pending: 'warning', unpaid: 'warning', on_leave: 'warning', overdue: 'danger', cancelled: 'danger', rejected: 'danger', left: 'danger' };
const MONEY = new Set(['price', 'cost', 'salary', 'credit_limit', 'total', 'paid', 'balance', 'amount']);
const DATES = new Set(['date', 'due', 'hired', 'start', 'end']);
const NUMERIC = new Set([...MONEY, 'stock', 'reorder', 'qty']);

export function StatusBadge({ s }: { s: string }) { const { t } = useApp(); return <Badge variant={BADGE[s]}>{t(s)}</Badge>; }

export function useCell() {
  const { t, money, num, date } = useApp();
  return (k: string, r: Row): ReactNode => {
    const v = r[k];
    if (k === 'status') return <StatusBadge s={v} />;
    if (MONEY.has(k)) return money(v);
    if (DATES.has(k)) return date(v);
    if (k === 'stock') return <b className={v <= r.reorder ? 'text-danger' : ''}>{num(v)}</b>;
    if (k === 'type') return t(v === 'unpaid' ? 'unpaid_leave' : v);
    if (typeof v === 'number') return num(v);
    return v ?? '';
  };
}

export function DataTable({ cols, rows, onRow, action }: { cols: string[]; rows: Row[]; onRow?: (r: Row) => void; action?: (r: Row) => ReactNode }) {
  const { t } = useApp(); const cell = useCell();
  if (!rows.length) return <div className="rounded-xl border border-border bg-card p-8 text-center text-muted-foreground">{t('none')}</div>;
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      {/* mobile: cards */}
      <ul className="md:hidden">
        {rows.map((r, i) => (
          <li key={i} onClick={() => onRow?.(r)} className={cn('border-b border-border p-3 last:border-0', onRow && 'cursor-pointer active:bg-muted')}>
            {cols.map(c => <div key={c} className="flex justify-between gap-3 py-0.5"><span className="text-[13px] text-muted-foreground">{t(c)}</span><span className="text-end">{cell(c, r)}</span></div>)}
            {action && <div className="mt-2 flex gap-2" onClick={e => e.stopPropagation()}>{action(r)}</div>}
          </li>
        ))}
      </ul>
      <table className="hidden w-full md:table">
        <thead><tr>{cols.map(c => <th key={c} className={cn('border-b border-border px-3 py-2.5 text-start text-xs font-semibold uppercase tracking-wide text-muted-foreground', NUMERIC.has(c) && 'text-end')}>{t(c)}</th>)}{action && <th className="border-b border-border" />}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} onClick={() => onRow?.(r)} className={cn(onRow && 'cursor-pointer hover:bg-muted')}>
              {cols.map(c => <td key={c} className={cn('border-b border-border px-3 py-2.5', NUMERIC.has(c) && 'text-end tabular-nums')}>{cell(c, r)}</td>)}
              {action && <td className="border-b border-border px-3 py-2" onClick={e => e.stopPropagation()}><div className="flex justify-end gap-2">{action(r)}</div></td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
