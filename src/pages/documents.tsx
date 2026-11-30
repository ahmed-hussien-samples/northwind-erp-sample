import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { useApp, useData } from '@/lib/app-context';
import { api, type Row } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { DataTable, StatusBadge } from '@/components/data-table';

type Kind = 'sales' | 'purchases';

export function DocList({ kind }: { kind: Kind }) {
  const { t, canWrite } = useApp();
  const isSale = kind === 'sales', w = canWrite(isSale ? 'sales' : 'purchasing');
  const { data, error, reload } = useData<Row[]>('/' + kind);
  const [view, setView] = useState<number | 'new' | null>(null);
  const [inv, setInv] = useState<number | null>(null);
  if (error) return <div className="rounded-xl border border-border bg-card p-4 text-danger">{error}</div>;
  return (
    <div>
      {w && <div className="mb-3"><Button onClick={() => setView('new')}><Plus className="size-4" />{t(isSale ? 'newSale' : 'newPurchase')}</Button></div>}
      {data && <DataTable cols={['number', isSale ? 'customer' : 'supplier', 'date', 'total', 'status']} rows={data} onRow={r => setView(r.id)} />}
      {view === 'new' && <NewDoc kind={kind} onClose={() => setView(null)} onSaved={id => { reload(); setView(id); }} />}
      {typeof view === 'number' && <DocDetail kind={kind} id={view} onClose={() => { setView(null); reload(); }} onInvoice={id => { setView(null); reload(); setInv(id); }} />}
      {inv && <InvoiceDialog id={inv} onClose={() => setInv(null)} />}
    </div>
  );
}

type Line = { product_id: string; qty: string; price: string };
function NewDoc({ kind, onClose, onSaved }: { kind: Kind; onClose: () => void; onSaved: (id: number) => void }) {
  const { t, money, num, toast } = useApp();
  const isSale = kind === 'sales', key = isSale ? 'price' : 'cost', pk = isSale ? 'customer_id' : 'supplier_id';
  const prods = useData<Row[]>('/products').data ?? [], parties = useData<Row[]>(isSale ? '/customers' : '/suppliers').data ?? [];
  const [party, setParty] = useState(''); const [err, setErr] = useState('');
  const [lines, setLines] = useState<Line[]>([{ product_id: '', qty: '1', price: '' }]);
  const set = (i: number, patch: Partial<Line>) => setLines(ls => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const total = lines.reduce((s, l) => s + (+l.qty || 0) * (+l.price || 0), 0);
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent wide aria-describedby={undefined}>
        <DialogTitle>{t(isSale ? 'newSale' : 'newPurchase')}</DialogTitle>
        <form onSubmit={async e => {
          e.preventDefault();
          try {
            const r = await api<Row>('/' + kind, 'POST', { [pk]: +party, lines: lines.filter(l => l.product_id).map(l => ({ product_id: +l.product_id, qty: +l.qty, [key]: +l.price })) });
            toast(t('saved')); onSaved(r.id);
          } catch (x) { setErr((x as Error).message); }
        }}>
          <Field label={t(isSale ? 'customer' : 'supplier')}><Select value={party} onChange={e => setParty(e.target.value)}><option value="">-</option>{parties.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
          <div className="mb-1 text-[13px] text-muted-foreground">{t('lines')}</div>
          {lines.map((l, i) => (
            <div key={i} className="mb-1.5 grid grid-cols-[1fr_4.5rem_5.5rem_2.75rem] gap-1.5">
              <Select aria-label={t('product')} value={l.product_id} onChange={e => { const p = prods.find(x => String(x.id) === e.target.value); set(i, { product_id: e.target.value, price: p ? String(p[key]) : '' }); }}>
                <option value="">{t('product')}</option>{prods.map(p => <option key={p.id} value={p.id}>{p.name} ({num(p.stock)})</option>)}
              </Select>
              <Input type="number" min="1" step="1" aria-label={t('qty')} value={l.qty} onChange={e => set(i, { qty: e.target.value })} />
              <Input type="number" min="0" step="any" aria-label={t(key)} value={l.price} onChange={e => set(i, { price: e.target.value })} />
              <Button type="button" variant="outline" size="icon" aria-label={t('remove')} onClick={() => setLines(ls => ls.length > 1 ? ls.filter((_, j) => j !== i) : ls)}><X className="size-4" /></Button>
            </div>
          ))}
          <div className="mt-2 flex items-center gap-3"><Button type="button" variant="secondary" size="sm" onClick={() => setLines(ls => [...ls, { product_id: '', qty: '1', price: '' }])}><Plus className="size-4" />{t('addLine')}</Button><b>{money(total)}</b></div>
          {err && <p className="mt-2 text-sm text-danger">{err}</p>}
          <div className="mt-4 flex gap-2"><Button type="submit">{t('save')}</Button><Button type="button" variant="secondary" onClick={onClose}>{t('cancel')}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function LinesTable({ lines, k }: { lines: Row[]; k: string }) {
  const { t, money, num } = useApp();
  return (
    <div className="my-2">
      <div className="hidden grid-cols-[1fr_5rem_7rem_7rem] gap-2 border-b border-border pb-1 text-xs font-semibold uppercase text-muted-foreground md:grid"><span>{t('product')}</span><span className="text-end">{t('qty')}</span><span className="text-end">{t(k)}</span><span className="text-end">{t('total')}</span></div>
      {lines.map((l, i) => (
        <div key={i} className="grid grid-cols-2 gap-x-2 border-b border-border py-2 md:grid-cols-[1fr_5rem_7rem_7rem] md:py-1.5">
          <span className="col-span-2 font-medium md:col-span-1">{l.name}</span>
          <span className="text-muted-foreground md:text-end md:text-foreground">{t('qty')}: {num(l.qty)}</span>
          <span className="text-end tabular-nums md:order-none">{money(l[k])}</span>
          <span className="col-span-2 text-end tabular-nums md:col-span-1">{money(l.qty * l[k])}</span>
        </div>
      ))}
    </div>
  );
}

function DocDetail({ kind, id, onClose, onInvoice }: { kind: Kind; id: number; onClose: () => void; onInvoice: (id: number) => void }) {
  const { t, money, date, canWrite, perms, toast } = useApp();
  const isSale = kind === 'sales', w = canWrite(isSale ? 'sales' : 'purchasing');
  const { data: d, reload } = useData<Row>(`/${kind}/${id}`);
  const [err, setErr] = useState('');
  if (!d) return null;
  const open = isSale ? d.status === 'draft' : d.status === 'ordered';
  const act = async (a: string) => {
    try { const r = await api<Row>(`/${kind}/${id}/${a}`, 'POST'); toast(t('saved')); if (r.invoice_id && perms.invoicing) onInvoice(r.invoice_id); else reload(); } catch (e) { setErr((e as Error).message); }
  };
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent wide>
        <DialogTitle className="flex items-center gap-2">{d.number} <StatusBadge s={d.status} /></DialogTitle>
        <DialogDescription>{isSale ? d.customer : d.supplier} · {date(d.date)}</DialogDescription>
        <LinesTable lines={d.lines} k={isSale ? 'price' : 'cost'} />
        <div className="text-end text-lg font-bold">{money(d.total)}</div>
        {err && <p className="text-sm text-danger">{err}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {w && open && <Button onClick={() => act(isSale ? 'confirm' : 'receive')}>{t(isSale ? 'confirm' : 'receive')}</Button>}
          {w && open && <Button variant="secondary" onClick={() => act('cancel')}>{t('cancel')}</Button>}
          {d.invoice_id && perms.invoicing && <Button variant="secondary" onClick={() => onInvoice(d.invoice_id)}>{t('invoice')}</Button>}
          <Button variant="secondary" onClick={onClose}>{t('close')}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function InvoiceDialog({ id, onClose }: { id: number; onClose: () => void }) {
  const { t, money, date, canWrite, toast, lang } = useApp();
  const { data: i, reload } = useData<Row>('/invoices/' + id);
  const [amt, setAmt] = useState<string | null>(null); const [err, setErr] = useState('');
  if (!i) return null;
  const w = canWrite('invoicing'), pay = amt ?? String(i.balance);
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent wide aria-describedby={undefined}>
        <div className="mb-2 flex flex-wrap justify-between gap-3">
          <div><DialogTitle className="mb-1 flex items-center gap-2">{t('invoice')} {i.number} <StatusBadge s={i.status} /></DialogTitle><div className="text-[13px] text-muted-foreground">{t('app')} · {lang === 'ar' ? 'بيانات تجريبية' : 'Sample data'}</div></div>
          <div><div className="text-[13px] text-muted-foreground">{t('billTo')}</div><b>{i.customer}</b><div className="text-[13px] text-muted-foreground">{i.customer_info.city} {i.customer_info.email}</div></div>
        </div>
        <p className="text-[13px] text-muted-foreground">{t('date')}: {date(i.date)} · {t('due')}: {date(i.due)}</p>
        <LinesTable lines={i.lines} k="price" />
        <div className="text-end"><div className="text-lg font-bold">{t('total')}: {money(i.total)}</div><div className="text-[13px] text-muted-foreground">{t('paid')}: {money(i.paid)} · {t('balance')}: {money(i.balance)}</div></div>
        {i.payments.length > 0 && <p className="mt-2 text-[13px] text-muted-foreground">{t('payments')}: {i.payments.map((p: Row) => `${date(p.date)} ${money(p.amount)}`).join(' · ')}</p>}
        {w && i.balance > 0 && <div className="no-print mt-3 max-w-xs"><Input type="number" step="any" min="0" aria-label={t('amount')} value={pay} onChange={e => setAmt(e.target.value)} /></div>}
        {err && <p className="text-sm text-danger">{err}</p>}
        <div className="no-print mt-3 flex flex-wrap gap-2">
          {w && i.balance > 0 && <Button onClick={async () => { try { await api(`/invoices/${id}/pay`, 'POST', { amount: pay }); toast(t('saved')); setAmt(null); setErr(''); reload(); } catch (e) { setErr((e as Error).message); } }}>{t('recordPayment')}</Button>}
          <Button variant="secondary" onClick={() => window.print()}>{t('print')}</Button>
          <Button variant="secondary" onClick={onClose}>{t('close')}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function InvoiceList() {
  const { data, error } = useData<Row[]>('/invoices');
  const [sel, setSel] = useState<number | null>(null);
  if (error) return <div className="rounded-xl border border-border bg-card p-4 text-danger">{error}</div>;
  return <div>{data && <DataTable cols={['number', 'customer', 'date', 'due', 'total', 'balance', 'status']} rows={data} onRow={r => setSel(r.id)} />}{sel && <InvoiceDialog id={sel} onClose={() => setSel(null)} />}</div>;
}
