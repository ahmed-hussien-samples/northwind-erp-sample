import { useApp, useData } from '@/lib/app-context';
import { api, type Row } from '@/lib/api';
import { Card, CardTitle } from '@/components/ui/card';
import { Select } from '@/components/ui/input';

const MODS = ['inventory', 'customers', 'suppliers', 'sales', 'purchasing', 'invoicing', 'hr', 'reports', 'admin'];
export default function Users() {
  const { t, roleName, toast } = useApp();
  const { data, error, reload } = useData<{ users: Row[]; roles: Record<string, Record<string, string>> }>('/users');
  if (error) return <Card className="text-danger">{error}</Card>;
  if (!data) return null;
  const roles = Object.keys(data.roles), lab = (v: string) => (v === 'w' ? t('write') : v === 'r' ? t('read') : '·');
  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {data.users.map(u => (
          <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-3 last:border-0">
            <div><div className="font-semibold">{u.name}</div><div className="text-[13px] text-muted-foreground">{u.username}</div></div>
            <Select className="w-44" aria-label={t('role')} value={u.role} onChange={async e => { try { await api('/users/' + u.id, 'PUT', { role: e.target.value }); toast(t('saved')); } catch (x) { toast((x as Error).message); } reload(); }}>
              {roles.map(r => <option key={r} value={r}>{roleName(r)}</option>)}
            </Select>
          </div>
        ))}
      </div>
      <Card className="overflow-auto"><CardTitle>{t('rolesMatrix')}</CardTitle>
        <table className="w-full text-center text-sm">
          <thead><tr><th />{roles.map(r => <th key={r} className="p-1.5 text-xs font-semibold text-muted-foreground">{roleName(r)}</th>)}</tr></thead>
          <tbody>{MODS.map(m => <tr key={m}><td className="p-1.5 text-start">{t(m)}</td>{roles.map(r => <td key={r} className="border-t border-border p-1.5">{lab(data.roles[r][m])}</td>)}</tr>)}</tbody>
        </table>
      </Card>
    </div>
  );
}
