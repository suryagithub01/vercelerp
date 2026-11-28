import React, { useState, useEffect, lazy, Suspense } from 'react';
import { useAuth } from './context/AuthContext.jsx';
import Landing from './pages/Landing.jsx';

const Layout = lazy(() => import('./components/Layout.jsx'));
const Login = lazy(() => import('./pages/Login.jsx'));
const SuperAdmin = lazy(() => import('./pages/SuperAdmin.jsx'));
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const Patients = lazy(() => import('./pages/Patients.jsx'));
const Appointments = lazy(() => import('./pages/Appointments.jsx'));
const Prescriptions = lazy(() => import('./pages/Prescriptions.jsx'));
const Inventory = lazy(() => import('./pages/Inventory.jsx'));
const Suppliers = lazy(() => import('./pages/Suppliers.jsx'));
const Invoices = lazy(() => import('./pages/Invoices.jsx'));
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
  const [activeTab, setActiveTab] = useState('dashboard');
  const [draftFromRx, setDraftFromRx] = useState(null);

  useEffect(() => {
    setActiveTab('dashboard');
    setDraftFromRx(null);
  }, [workspace?.id]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA] text-[#011F4B]/60 text-sm">
        Initializing VERALICA ERP...
      </div>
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
          {activeTab === 'settings' && <Settings />}
        </Suspense>
      </Layout>
    </Suspense>
  );
}
