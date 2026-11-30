import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { BarChart3, Box, Calendar, FileText, Home, LogOut, Menu, Moon, ShieldCheck, ShoppingBag, ShoppingCart, Sun, Truck, User, Users } from 'lucide-react';
import { useApp } from '@/lib/app-context';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/logo';
import { cn } from '@/lib/utils';

export const NAV = [
  ['dashboard', 'reports', Home], ['products', 'inventory', Box], ['sales', 'sales', ShoppingCart], ['purchases', 'purchasing', ShoppingBag], ['invoices', 'invoicing', FileText],
  ['customers', 'customers', Users], ['suppliers', 'suppliers', Truck], ['employees', 'hr', User], ['leaves', 'hr', Calendar], ['reports', 'reports', BarChart3], ['users', 'admin', ShieldCheck],
] as const;

export function Banner() {
  const { t } = useApp();
  return <div className="bg-accent px-3 py-1.5 text-center text-xs font-semibold text-accent-foreground">{t('banner')}</div>;
}

export function Layout() {
  const { t, perms, user, theme, toggleTheme, toggleLang, logout, toastMsg } = useApp();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const allowed = NAV.filter(([, m]) => perms[m]);
  const cur = allowed.find(([p]) => loc.pathname.startsWith('/' + p))?.[0] ?? 'dashboard';
  return (
    <div className="no-print-root">
      <div className="no-print"><Banner /></div>
      <div className={cn('fixed inset-0 z-30 bg-black/45 lg:hidden', open ? 'block' : 'hidden')} onClick={() => setOpen(false)} />
      <nav aria-label="Main" className={cn('fixed bottom-0 top-[29px] z-40 w-64 overflow-auto border-e border-border bg-card p-3 transition-transform start-0 lg:translate-x-0 no-print', open ? 'translate-x-0' : '-translate-x-full rtl:translate-x-full', 'lg:rtl:translate-x-0')}>
        <div className="flex items-center gap-2.5 px-2 pb-4 pt-1 text-[17px] font-bold"><Logo size={34} />{t('app')}</div>
        {allowed.map(([p, , Icon]) => (
          <NavLink key={p} to={'/' + p} onClick={() => setOpen(false)} className={({ isActive }) => cn('flex min-h-11 items-center gap-2.5 rounded-lg px-3 hover:bg-muted', isActive && 'bg-primary text-primary-foreground hover:bg-primary')}>
            <Icon className="size-5 shrink-0" /><span>{t(p)}</span>
          </NavLink>
        ))}
      </nav>
      <div className="lg:ms-64">
        <header className="no-print sticky top-0 z-20 flex items-center gap-2 border-b border-border bg-card px-3.5 py-2.5">
          <Button variant="outline" size="icon" className="lg:hidden" aria-label={t('menu')} onClick={() => setOpen(true)}><Menu className="size-5" /></Button>
          <h1 className="min-w-0 flex-1 truncate text-lg font-bold">{t(cur)}</h1>
          <Button variant="outline" size="icon" aria-label={t('theme')} onClick={toggleTheme}>{theme === 'dark' ? <Sun className="size-5" /> : <Moon className="size-5" />}</Button>
          <Button variant="outline" size="icon" onClick={toggleLang}>{t('language')}</Button>
          <Button variant="outline" size="icon" aria-label={t('logout')} title={user?.name} onClick={logout}><LogOut className="size-5 rtl:-scale-x-100" /></Button>
        </header>
        <main className="mx-auto max-w-6xl p-3.5"><Outlet /></main>
      </div>
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] text-center" role="status" aria-live="polite">{toastMsg && <span className="inline-block rounded-lg bg-foreground px-4 py-2.5 text-sm text-background shadow-lg">{toastMsg}</span>}</div>
    </div>
  );
}
