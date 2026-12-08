// ==============================================================================
// Dashboard Navbar Component — QMS
// Enterprise Midnight Teal Topbar with Theme Toggle & Unified Profile Trigger
// ==============================================================================

import React from 'react';
import { Menu, ShieldCheck, Sun, Moon, ChevronRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import './Navbar.css';

const ROUTE_META = {
  dashboard: {
    title: 'Super Admin Dashboard',
    subtitle: 'Executive overview & tenant portal control',
  },
  mediscan: {
    title: 'MediScan Management',
    subtitle: 'Healthcare organizations & tenant licensing',
  },
  redcarpet: {
    title: 'RedCarpet Management',
    subtitle: 'Enterprise experience organizations & access',
  },
  ordereasy: {
    title: 'OrderEasy Management',
    subtitle: 'Restaurant & franchise ordering networks',
  },
  subscriptions: {
    title: 'Subscription Plans',
    subtitle: 'Global pricing tiers & plan configuration',
  },
  account: {
    title: 'Account Settings',
    subtitle: 'Super Admin profile & security preferences',
  },
};

export default function Navbar({
  currentRoute,
  onToggleSidebar,
  onToggleMobileSidebar,
  onNavigate,
}) {
  const { user } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const toggleMobile = onToggleMobileSidebar || onToggleSidebar;

  const routeInfo = ROUTE_META[currentRoute] || {
    title: 'Dashboard',
    subtitle: 'QMS Central Administration',
  };

  const getInitials = (name) => {
    if (!name) return 'SA';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  return (
    <header className="qms-navbar">
      <div className="qms-navbar-left">
        <button
          type="button"
          onClick={toggleMobile}
          className="btn-icon mobile-sidebar-toggle"
          aria-label="Toggle navigation menu"
          id="mobile-sidebar-toggle"
        >
          <Menu size={20} />
        </button>

        <span className="qms-navbar-brand-pill" aria-hidden="true">
          <ShieldCheck size={13} />
          QMS
        </span>

        <div className="qms-navbar-heading-group">
          <h1 className="qms-navbar-title navbar-title">{routeInfo.title}</h1>
          <div className="qms-navbar-subtitle navbar-subtitle">{routeInfo.subtitle}</div>
        </div>
      </div>

      <div className="qms-navbar-actions">
        {/* Dark / Light Mode Toggle */}
        <button
          type="button"
          className="qms-theme-btn"
          onClick={toggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          id="navbar-theme-toggle"
        >
          {isDark ? <Sun size={15} /> : <Moon size={15} />}
          <span className="qms-theme-label">{isDark ? 'Light' : 'Dark'}</span>
        </button>

        {/* Unified Super Admin Profile Trigger */}
        <button
          type="button"
          className="qms-profile-btn"
          onClick={() => onNavigate('account')}
          title="Open Account Settings"
          id="navbar-profile-btn"
        >
          <div className="qms-profile-avatar">
            {user?.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.name}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            ) : (
              getInitials(user?.name)
            )}
          </div>
          <div className="qms-profile-meta">
            <span className="qms-profile-name">{user?.name || 'Super Administrator'}</span>
            <span className="qms-profile-role">Super Admin</span>
          </div>
          <ChevronRight size={14} className="qms-profile-meta" style={{ color: 'var(--text-muted)', marginLeft: '2px' }} />
        </button>
      </div>
    </header>
  );
}
