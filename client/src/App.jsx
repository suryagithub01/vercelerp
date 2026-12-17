import React, { useState, useEffect, lazy, Suspense } from 'react';
import { useAuth } from './context/AuthContext.jsx';
import { prefetchEndpoints } from './api.js';
import Landing from './pages/Landing.jsx';

const Layout = lazy(() => import('./components/Layout.jsx'));
const Login = lazy(() => import('./pages/Login.jsx'));
const PaymentConfirm = lazy(() => import('./pages/PaymentConfirm.jsx'));
const SuperAdmin = lazy(() => import('./pages/SuperAdmin.jsx'));
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const Patients = lazy(() => import('./pages/Patients.jsx'));
const Appointments = lazy(() => import('./pages/Appointments.jsx'));
const Prescriptions = lazy(() => import('./pages/Prescriptions.jsx'));
const Inventory = lazy(() => import('./pages/Inventory.jsx'));
const Suppliers = lazy(() => import('./pages/Suppliers.jsx'));
const Invoices = lazy(() => import('./pages/Invoices.jsx'));
const Reports = lazy(() => import('./pages/Reports.jsx'));
const Settings = lazy(() => import('./pages/Settings.jsx'));

function PageLoader() {
  return (
    <div className="min-h-[40vh] flex items-center justify-center text-slate-400 text-sm">
      Loading...
    </div>
  );
}

export default function App() {
  const { user, workspace, loading } = useAuth();
  const [showLogin, setShowLogin] = useState(false);
  const [payConfirmToken, setPayConfirmToken] = useState(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('pay_confirm') || '';
  });
  const [activeTab, setActiveTab] = useState('dashboard');
  const [draftFromRx, setDraftFromRx] = useState(null);

  useEffect(() => {
    setActiveTab('dashboard');
    setDraftFromRx(null);
    // Warm core tabs & chunks in background so switching tabs feels instantaneous
    if (workspace?.id) {
      const isHcWs = workspace.category === 'healthcare';
      const paths = ['/dashboard', '/inventory?', '/invoices', '/invoices/khata', '/procurement/suppliers', '/procurement/purchase-orders'];
      if (isHcWs) {
        paths.push('/patients', '/appointments', '/prescriptions');
      }
      const timer = setTimeout(() => {
        prefetchEndpoints(paths);
        import('./pages/Inventory.jsx');
        import('./pages/Invoices.jsx');
        import('./pages/Reports.jsx');
        import('./pages/Suppliers.jsx');
        if (isHcWs) {
          import('./pages/Patients.jsx');
          import('./pages/Appointments.jsx');
          import('./pages/Prescriptions.jsx');
        }
      }, 250);
      return () => clearTimeout(timer);
    }
  }, [workspace?.id]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA] text-[#011F4B]/60 text-sm">
        Initializing VERALICA ERP...
      </div>
    );
  }

  if (payConfirmToken) {
    return (
      <Suspense fallback={<PageLoader />}>
        <PaymentConfirm
          token={payConfirmToken}
          onDone={() => {
            setPayConfirmToken('');
            window.history.replaceState({}, '', window.location.pathname);
          }}
        />
      </Suspense>
    );
  }

  if (!user) {
    return showLogin ? (
      <Suspense fallback={<PageLoader />}>
        <Login onBackToWebsite={() => setShowLogin(false)} />
      </Suspense>
    ) : (
      <Landing onOpenLogin={() => setShowLogin(true)} />
    );
  }

  if (user.role === 'super_admin' && !workspace) {
    return (
      <Suspense fallback={<PageLoader />}>
        <SuperAdmin />
      </Suspense>
    );
  }

  const isHc = workspace?.category === 'healthcare';

  const handleBillPrescription = (rx) => {
    setDraftFromRx(rx);
    setActiveTab('invoices');
  };

  return (
    <Suspense fallback={<PageLoader />}>
      <Layout activeTab={activeTab} setActiveTab={setActiveTab}>
        <Suspense fallback={<PageLoader />}>
          {activeTab === 'dashboard' && <Dashboard setActiveTab={setActiveTab} />}
          {isHc && activeTab === 'patients' && <Patients />}
          {isHc && activeTab === 'appointments' && <Appointments />}
          {isHc && activeTab === 'prescriptions' && <Prescriptions onBillPrescription={handleBillPrescription} />}
          {activeTab === 'inventory' && <Inventory />}
          {activeTab === 'suppliers' && <Suppliers />}
          {activeTab === 'invoices' && (
            <Invoices draftFromRx={draftFromRx} clearDraftFromRx={() => setDraftFromRx(null)} />
          )}
          {activeTab === 'reports' && <Reports />}
          {activeTab === 'settings' && <Settings />}
        </Suspense>
      </Layout>
    </Suspense>
  );
}
