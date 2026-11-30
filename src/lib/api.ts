// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;
let token = localStorage.getItem('token') || '';
let onUnauthorized: () => void = () => {};
export const setToken = (t: string) => { token = t; t ? localStorage.setItem('token', t) : localStorage.removeItem('token'); };
export const getToken = () => token;
export const setUnauthorizedHandler = (f: () => void) => { onUnauthorized = f; };

import { handle } from './backend';
export async function api<T = Row>(path: string, method = 'GET', body?: unknown): Promise<T> {
  try {
    return (await handle(method, path, body ?? {}, token)) as T;
  } catch (e: any) {
    if (e.code === 401 && path !== '/login') onUnauthorized();
    throw new Error(e.message || 'Error');
  }
}
