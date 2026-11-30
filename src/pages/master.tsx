import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useApp, useData } from '@/lib/app-context';
import { api, type Row } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { DataTable } from '@/components/data-table';

type Def = { mod: string; cols: string[]; fields: [string, string][] };
const DEFS: Record<string, Def> = {
  products: { mod: 'inventory', cols: ['sku', 'name', 'category', 'stock', 'price'], fields: [['sku', 'text'], ['name', 'text'], ['category', 'text'], ['unit', 'text'], ['price', 'number'], ['cost', 'number'], ['reorder', 'number']] },
  customers: { mod: 'customers', cols: ['name', 'city', 'phone', 'credit_limit'], fields: [['name', 'text'], ['email', 'email'], ['phone', 'text'], ['city', 'text'], ['credit_limit', 'number']] },
  suppliers: { mod: 'suppliers', cols: ['name', 'city', 'phone', 'terms'], fields: [['name', 'text'], ['email', 'email'], ['phone', 'text'], ['city', 'text'], ['terms', 'text']] },
  employees: { mod: 'hr', cols: ['name', 'title', 'department', 'salary', 'status'], fields: [['name', 'text'], ['email', 'email'], ['phone', 'text'], ['department_id', 'select'], ['title', 'text'], ['salary', 'number'], ['hired', 'date'], ['status', 'select']] },
};

export default function MasterPage({ name }: { name: keyof typeof DEFS }) {
  const D = DEFS[name], { t, canWrite } = useApp(), w = canWrite(D.mod);
  const { data, error, reload } = useData<Row[]>('/' + name);
  const [q, setQ] = useState(''); const [edit, setEdit] = useState<Row | null | undefined>(undefined);
  if (error) return <div className="rounded-xl border border-border bg-card p-4 text-danger">{error}</div>;
  const rows = (data ?? []).filter(r => JSON.stringify(Object.values(r)).toLowerCase().includes(q.toLowerCase()));
  return (
    <div>
      <div className="mb-3 flex gap-2">
        <Input type="search" className="flex-1" placeholder={t('search')} aria-label={t('search')} value={q} onChange={e => setQ(e.target.value)} />
        {w && <Button onClick={() => setEdit(null)}><Plus className="size-4" />{t('add')}</Button>}
      </div>
      {data && <DataTable cols={D.cols} rows={rows} onRow={setEdit} />}
      {edit !== undefined && <RecordDialog name={name} D={D} rec={edit} w={w} onClose={() => setEdit(undefined)} onSaved={() => { setEdit(undefined); reload(); }} />}
    </div>
  );
}

function RecordDialog({ name, D, rec, w, onClose, onSaved }: { name: string; D: Def; rec: Row | null; w: boolean; onClose: () => void; onSaved: () => void }) {
  const { t, num, date, toast } = useApp();
  const depts = useData<Row[]>(name === 'employees' ? '/departments' : null).data ?? [];
  const moves = useData<Row[]>(name === 'products' && rec ? `/products/${rec.id}/moves` : null).data ?? [];
  const [f, setF] = useState<Row>(() => Object.fromEntries(D.fields.map(([k]) => [k, rec?.[k] ?? (k === 'status' ? 'active' : '')])));
  const [err, setErr] = useState(''); const [adjQ, setAdjQ] = useState(''); const [adjN, setAdjN] = useState('');
  const run = async (fn: () => Promise<unknown>, done: string) => { try { await fn(); toast(done); onSaved(); } catch (e) { setErr((e as Error).message); } };
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>{rec ? rec.name : t('add')}</DialogTitle>
        <form onSubmit={e => { e.preventDefault(); run(() => api(`/${name}${rec ? '/' + rec.id : ''}`, rec ? 'PUT' : 'POST', f), t('saved')); }}>
          <div className="grid gap-x-3 md:grid-cols-2">
            {D.fields.map(([k, type]) => (
              <Field key={k} label={t(k)}>
                {type === 'select' ? (
                  <Select disabled={!w} value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })}>
                    {k === 'status' ? ['active', 'on_leave', 'left'].map(s => <option key={s} value={s}>{t(s)}</option>) : <><option value="">-</option>{depts.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</>}
                  </Select>
                ) : <Input disabled={!w} type={type} step={type === 'number' ? 'any' : undefined} value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} />}
              </Field>
            ))}
          </div>
          {name === 'products' && rec && (
            <div className="mb-3 rounded-xl border border-border p-3">
              <b>{t('adjust')}</b> ({t('stock')}: {num(rec.stock)})
              {w && <div className="mt-2 grid gap-2 md:grid-cols-2"><Input type="number" step="1" placeholder="+10 / -3" aria-label={t('qty')} value={adjQ} onChange={e => setAdjQ(e.target.value)} /><Input placeholder={t('adjustNote')} value={adjN} onChange={e => setAdjN(e.target.value)} /></div>}
              {w && <Button type="button" variant="secondary" size="sm" className="mt-2" onClick={() => run(() => api(`/products/${rec.id}/adjust`, 'POST', { qty: adjQ, note: adjN }), t('saved'))}>{t('adjust')}</Button>}
              {moves.length > 0 && <div className="mt-3 text-[13px]"><div className="mb-1 font-semibold">{t('moves')}</div>{moves.slice(0, 8).map(m => <div key={m.id} className="flex justify-between gap-2 py-0.5"><span>{date(m.at)} · {t(m.reason)} {m.ref}</span><span className="tabular-nums">{m.qty > 0 ? '+' : ''}{num(m.qty)}</span></div>)}</div>}
            </div>
          )}
          {err && <p className="text-sm text-danger">{err}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {w && <Button type="submit">{t('save')}</Button>}
            {w && rec && <Button type="button" variant="destructive" onClick={() => { if (confirm(t('confirmDelete'))) run(() => api(`/${name}/${rec.id}`, 'DELETE'), t('deleted')); }}>{t('delete')}</Button>}
            <Button type="button" variant="secondary" onClick={onClose}>{t('close')}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
