// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;
const API = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';
let token = localStorage.getItem('token') || '';
let onUnauthorized: () => void = () => {};
export const setToken = (t: string) => { token = t; t ? localStorage.setItem('token', t) : localStorage.removeItem('token'); };
export const getToken = () => token;
export const setUnauthorizedHandler = (f: () => void) => { onUnauthorized = f; };

function workspace() {
  let id = localStorage.getItem('nw-workspace');
  if (!id) { id = crypto.randomUUID(); localStorage.setItem('nw-workspace', id); }
  return id;
}

export async function api<T = Row>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(API + '/api' + path, {
      method,
      headers: { 'content-type': 'application/json', 'x-workspace': workspace(), ...(token ? { authorization: 'Bearer ' + token } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch { throw new Error('Network error'); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== '/login') { onUnauthorized(); throw new Error(j.error || 'Unauthorized'); }
  if (!r.ok) throw new Error(j.error || 'Error');
  return j as T;
}
