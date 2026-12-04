import { useApp, useData } from '@/lib/app-context';
import type { Row } from '@/lib/api';
import { Card, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { MonthlyChart } from '@/components/charts';
import { cn } from '@/lib/utils';

export default function Dashboard() {
  const { t, money, num, user, roleName } = useApp();
  const { data: r, error } = useData<Row>('/reports');
  if (error) return <Card className="text-danger">{error}</Card>;
  if (!r) return null;
  const k = r.kpis;
  const kp = (label: string, value: string, bad = false) => (
    <Card key={label}><div className="text-[13px] text-muted-foreground">{t(label)}</div><div className={cn('mt-0.5 text-[19px] font-bold [overflow-wrap:anywhere] md:text-2xl', bad && 'text-danger')}>{value}</div></Card>
  );
  return (
    <div>
      <p className="mb-3">{t('welcome')}, <b>{user?.name}</b> · {roleName(user?.role ?? '')}</p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {kp('revenueMonth', money(k.revenue_month))}{kp('receivable', money(k.receivable))}{kp('overdueAmt', money(k.overdue), k.overdue > 0)}{kp('stockValue', money(k.stock_value))}
        {kp('lowStock', num(k.low_stock), k.low_stock > 0)}{kp('openSales', num(k.open_sales))}{kp('openPurchases', num(k.open_purchases))}{kp('headcount', num(k.headcount))}
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <Card><CardTitle>{t('salesVsPurchases')}</CardTitle><MonthlyChart data={r.monthly} /></Card>
        <Card><CardTitle>{t('lowStockList')}</CardTitle>
          {r.low_stock.length ? r.low_stock.map((p: Row) => (
            <div key={p.id} className="flex items-center justify-between gap-2 py-1.5 text-[13px]"><span className="truncate">{p.name}</span><Badge variant="danger">{num(p.stock)} / {num(p.reorder)}</Badge></div>
          )) : <div className="p-6 text-center text-muted-foreground">{t('none')}</div>}
        </Card>
      </div>
    </div>
  );
}
