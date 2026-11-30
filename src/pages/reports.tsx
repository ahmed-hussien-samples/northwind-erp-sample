import { useApp, useData } from '@/lib/app-context';
import type { Row } from '@/lib/api';
import { Card, CardTitle } from '@/components/ui/card';
import { BarList, MonthlyChart } from '@/components/charts';

export default function Reports() {
  const { t, money, num } = useApp();
  const { data: r, error } = useData<Row>('/reports');
  if (error) return <Card className="text-danger">{error}</Card>;
  if (!r) return null;
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Card><CardTitle>{t('salesVsPurchases')}</CardTitle><MonthlyChart data={r.monthly} /></Card>
      <Card><CardTitle>{t('topProducts')}</CardTitle><BarList fmt={money} items={r.top_products.map((i: Row) => ({ label: i.name, value: i.revenue }))} /></Card>
      <Card><CardTitle>{t('topCustomers')}</CardTitle><BarList fmt={money} items={r.top_customers.map((i: Row) => ({ label: i.name, value: i.revenue }))} /></Card>
      <Card><CardTitle>{t('aging')}</CardTitle><BarList fmt={money} items={Object.entries(r.aging).map(([k, v]) => ({ label: t(k), value: v as number }))} /></Card>
      <Card><CardTitle>{t('stockByCat')}</CardTitle><BarList fmt={money} items={r.stock_by_category.map((i: Row) => ({ label: i.category, value: i.value }))} /></Card>
      <Card><CardTitle>{t('headByDept')}</CardTitle><BarList fmt={num} items={r.headcount_by_dept.map((i: Row) => ({ label: i.name, value: i.n }))} />
        <p className="mt-2 text-[13px] text-muted-foreground">{t('payroll')}: {money(r.kpis.payroll)}</p></Card>
    </div>
  );
}
