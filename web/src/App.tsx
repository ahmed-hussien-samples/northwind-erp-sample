import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useApp } from '@/lib/app-context';
import { Layout, NAV } from '@/components/layout';
import Login from '@/pages/login';
import Dashboard from '@/pages/dashboard';
import Reports from '@/pages/reports';
import Users from '@/pages/users';
import Leaves from '@/pages/leaves';
import MasterPage from '@/pages/master';
import { DocList, InvoiceList } from '@/pages/documents';

export default function App() {
  const { user, ready, perms } = useApp();
  if (!ready) return null;
  if (!user) return <Login />;
  const el: Record<string, JSX.Element> = {
    dashboard: <Dashboard />, products: <MasterPage name="products" />, customers: <MasterPage name="customers" />, suppliers: <MasterPage name="suppliers" />, employees: <MasterPage name="employees" />,
    sales: <DocList kind="sales" />, purchases: <DocList kind="purchases" />, invoices: <InvoiceList />, leaves: <Leaves />, reports: <Reports />, users: <Users />,
  };
  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          {NAV.filter(([, m]) => perms[m]).map(([p]) => <Route key={p} path={'/' + p} element={el[p]} />)}
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
