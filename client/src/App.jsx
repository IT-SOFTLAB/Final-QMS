// ==============================================================================
// App Root Component — QMS
// Authenticated Routing & Layout Orchestration
// ==============================================================================

import React, { useState, useEffect } from 'react';
import { useAuth } from './context/AuthContext';
import Login from './pages/Login';
import DashboardLayout from './components/layout/DashboardLayout';
import Dashboard from './pages/Dashboard';
import MediScan from './pages/MediScan';
import RedCarpet from './pages/RedCarpet';
import OrderEasy from './pages/OrderEasy';
import SubscriptionPlans from './pages/SubscriptionPlans';
import AccountSettings from './pages/AccountSettings';
import Skeleton from './components/common/Skeleton';
import ErrorBoundary from './components/common/ErrorBoundary';
import { Loader2 } from 'lucide-react';

export default function App() {
  const { isAuthenticated, isLoading } = useAuth();

  // Route state initialized from window.location.hash or default 'dashboard'
  const [currentRoute, setCurrentRoute] = useState(() => {
    const hash = window.location.hash.replace(/^#\/?/, '');
    const validRoutes = ['dashboard', 'mediscan', 'redcarpet', 'ordereasy', 'subscriptions', 'account'];
    return validRoutes.includes(hash) ? hash : 'dashboard';
  });

  // Listen for hash changes
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace(/^#\/?/, '');
      const validRoutes = ['dashboard', 'mediscan', 'redcarpet', 'ordereasy', 'subscriptions', 'account'];
      if (validRoutes.includes(hash)) {
        setCurrentRoute(hash);
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const handleNavigate = (route) => {
    setCurrentRoute(route);
    window.location.hash = `#/${route}`;
  };

  // Global Loading State during session hydration
  if (isLoading) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: 'var(--bg-app)',
          gap: '1rem',
        }}
      >
        <Loader2 size={36} color="var(--teal-primary)" className="spinner" />
        <div style={{ fontSize: '0.9375rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
          Initializing QMS Central Portal...
        </div>
      </div>
    );
  }

  // If not authenticated, render Login directly (No public landing page per requirements)
  if (!isAuthenticated) {
    return <Login />;
  }

  // Render Page Content based on current route
  const renderPage = () => {
    switch (currentRoute) {
      case 'dashboard':
        return <Dashboard onNavigate={handleNavigate} />;
      case 'mediscan':
        return <MediScan onNavigate={handleNavigate} />;
      case 'redcarpet':
        return <RedCarpet onNavigate={handleNavigate} />;
      case 'ordereasy':
        return <OrderEasy onNavigate={handleNavigate} />;
      case 'subscriptions':
        return <SubscriptionPlans onNavigate={handleNavigate} />;
      case 'account':
        return <AccountSettings onNavigate={handleNavigate} />;
      default:
        return <Dashboard onNavigate={handleNavigate} />;
    }
  };

  return (
    <DashboardLayout currentRoute={currentRoute} onNavigate={handleNavigate}>
      <ErrorBoundary key={currentRoute}>
        {renderPage()}
      </ErrorBoundary>
    </DashboardLayout>
  );
}
