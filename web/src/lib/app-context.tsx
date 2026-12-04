import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { DICT } from './dict';
import { api, getToken, setToken, setUnauthorizedHandler, type Row } from './api';
import * as F from './format';

type Theme = 'light' | 'dark';
type User = { id: number; username: string; name: string; role: string };
type Ctx = {
  lang: F.Lang; theme: Theme; user: User | null; perms: Record<string, string>; ready: boolean;
  t: (k: string) => string; roleName: (r: string) => string;
  money: (n?: number | null) => string; num: (n?: number | null) => string; date: (s?: string | null) => string; month: (s: string) => string;
  canWrite: (mod: string) => boolean;
  toggleLang: () => void; toggleTheme: () => void;
  login: (u: string, p: string) => Promise<void>; logout: () => void;
  toast: (m: string) => void; toastMsg: string;
};
const C = createContext<Ctx>(null as unknown as Ctx);
export const useApp = () => useContext(C);

export function AppProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<F.Lang>((localStorage.getItem('lang') as F.Lang) || 'en');
  const [theme, setTheme] = useState<Theme>((localStorage.getItem('theme') as Theme) || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  const [user, setUser] = useState<User | null>(null);
  const [perms, setPerms] = useState<Record<string, string>>({});
  const [ready, setReady] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  useEffect(() => {
    document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title = DICT[lang].app + (lang === 'ar' ? ' (مشروع تجريبي)' : ' (sample project)');
  }, [lang]);
  useEffect(() => { document.documentElement.classList.toggle('dark', theme === 'dark'); }, [theme]);

  const logout = useCallback(() => { setToken(''); setUser(null); setPerms({}); }, []);
  useEffect(() => {
    setUnauthorizedHandler(logout);
    if (!getToken()) { setReady(true); return; }
    api<{ user: User; perms: Record<string, string> }>('/me').then(m => { setUser(m.user); setPerms(m.perms); }).catch(() => {}).finally(() => setReady(true));
  }, [logout]);

  const toast = useCallback((m: string) => { setToastMsg(m); setTimeout(() => setToastMsg(''), 2800); }, []);
  const value = useMemo<Ctx>(() => {
    const t = (k: string) => DICT[lang][k] ?? DICT.en[k] ?? k;
    return {
      lang, theme, user, perms, ready, t,
      roleName: r => (r === 'sales' ? (lang === 'ar' ? DICT.ar.sales_role : 'Sales') : t(r)),
      money: n => F.money(n, lang), num: n => F.num(n, lang), date: s => F.date(s, lang), month: s => F.month(s, lang),
      canWrite: mod => perms[mod] === 'w',
      toggleLang: () => setLang(l => { const n = l === 'en' ? 'ar' : 'en'; localStorage.setItem('lang', n); return n; }),
      toggleTheme: () => setTheme(x => { const n = x === 'dark' ? 'light' : 'dark'; localStorage.setItem('theme', n); return n; }),
      login: async (u, p) => { const r = await api<{ token: string; user: User }>('/login', 'POST', { username: u, password: p }); setToken(r.token); const me = await api<{ user: User; perms: Record<string, string> }>('/me'); setUser(me.user); setPerms(me.perms); },
      logout, toast, toastMsg,
    };
  }, [lang, theme, user, perms, ready, logout, toast, toastMsg]);
  return <C.Provider value={value}>{children}</C.Provider>;
}

// small data hook
export function useData<T = Row[]>(path: string | null, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!path) return;
    let live = true;
    api<T>(path).then(d => live && (setData(d), setError(''))).catch(e => live && setError(e.message));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, n, ...deps]);
  return { data, error, reload: () => setN(x => x + 1) };
}
