import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useApp, useData } from '@/lib/app-context';
import { api, type Row } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { DataTable } from '@/components/data-table';

export default function Leaves() {
  const { t, canWrite, toast } = useApp(), w = canWrite('hr');
  const { data, error, reload } = useData<Row[]>('/leaves');
  const [open, setOpen] = useState(false);
  if (error) return <div className="rounded-xl border border-border bg-card p-4 text-danger">{error}</div>;
  const decide = async (id: number, a: string) => { try { await api(`/leaves/${id}/${a}`, 'POST'); toast(t('saved')); reload(); } catch (e) { toast((e as Error).message); } };
  return (
    <div>
      {w && <div className="mb-3"><Button onClick={() => setOpen(true)}><Plus className="size-4" />{t('newLeave')}</Button></div>}
      {data && <DataTable cols={['employee', 'type', 'start', 'end', 'status']} rows={data} action={r => w && r.status === 'pending' ? <><Button size="sm" onClick={() => decide(r.id, 'approve')}>{t('approve')}</Button><Button size="sm" variant="secondary" onClick={() => decide(r.id, 'reject')}>{t('reject')}</Button></> : null} />}
      {open && <LeaveDialog onClose={() => setOpen(false)} onSaved={() => { setOpen(false); reload(); }} />}
    </div>
  );
}

function LeaveDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { t, toast } = useApp();
  const emps = useData<Row[]>('/employees').data ?? [];
  const [f, setF] = useState({ employee_id: '', type: 'annual', start: '', end: '' }); const [err, setErr] = useState('');
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>{t('newLeave')}</DialogTitle>
        <form onSubmit={async e => { e.preventDefault(); try { await api('/leaves', 'POST', f); toast(t('saved')); onSaved(); } catch (x) { setErr((x as Error).message); } }}>
          <Field label={t('employee')}><Select value={f.employee_id} onChange={e => setF({ ...f, employee_id: e.target.value })}><option value="">-</option>{emps.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</Select></Field>
          <Field label={t('type')}><Select value={f.type} onChange={e => setF({ ...f, type: e.target.value })}><option value="annual">{t('annual')}</option><option value="sick">{t('sick')}</option><option value="unpaid">{t('unpaid_leave')}</option></Select></Field>
          <div className="grid gap-x-3 md:grid-cols-2"><Field label={t('start')}><Input type="date" value={f.start} onChange={e => setF({ ...f, start: e.target.value })} /></Field><Field label={t('end')}><Input type="date" value={f.end} onChange={e => setF({ ...f, end: e.target.value })} /></Field></div>
          {err && <p className="text-sm text-danger">{err}</p>}
          <div className="mt-3 flex gap-2"><Button type="submit">{t('save')}</Button><Button type="button" variant="secondary" onClick={onClose}>{t('cancel')}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
