import { useState } from 'react';
import { useApp } from '@/lib/app-context';
import { Banner } from '@/components/layout';
import { Logo } from '@/components/logo';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/input';

export default function Login() {
  const { t, login, toggleLang, toggleTheme } = useApp();
  const [u, setU] = useState(''); const [p, setP] = useState(''); const [err, setErr] = useState('');
  return (
    <div>
      <Banner />
      <div className="flex min-h-[calc(100vh-29px)] items-center justify-center p-4">
        <Card className="w-full max-w-sm p-5">
          <Logo size={48} />
          <h1 className="mb-3 mt-2 text-2xl font-bold">{t('app')}</h1>
          <form onSubmit={async e => { e.preventDefault(); try { await login(u, p); } catch (x) { setErr((x as Error).message); } }}>
            <Field label={t('username')}><Input id="u" value={u} onChange={e => setU(e.target.value)} autoComplete="username" required /></Field>
            <Field label={t('password')}><Input id="p" type="password" value={p} onChange={e => setP(e.target.value)} autoComplete="current-password" required /></Field>
            <Button className="w-full" type="submit">{t('signin')}</Button>
            {err && <p className="mt-2 text-sm text-danger">{err}</p>}
          </form>
          <p className="mt-4 text-[13px] text-muted-foreground">{t('demoAccounts')}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {['admin', 'sales', 'purchasing', 'warehouse', 'hr', 'accountant'].map(d => <Button key={d} type="button" variant="secondary" size="sm" onClick={() => { setU(d); setP('demo123'); }}>{d}</Button>)}
          </div>
          <div className="mt-3 flex gap-2"><Button type="button" variant="secondary" size="sm" onClick={toggleTheme}>{t('theme')}</Button><Button type="button" variant="secondary" size="sm" onClick={toggleLang}>{t('language')}</Button></div>
        </Card>
      </div>
    </div>
  );
}
