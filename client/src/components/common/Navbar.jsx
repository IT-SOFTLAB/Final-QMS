// ==============================================================================
// Dashboard Navbar Component — Final QMS
// Midnight Teal Themed Header
// ==============================================================================

import React from 'react';
import { Menu, Shield } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function Navbar({
  currentRoute,
  onToggleSidebar,
  onToggleMobileSidebar,
  onNavigate,
}) {
  const { user } = useAuth();
  const toggleMobile = onToggleMobileSidebar || onToggleSidebar;

  const getRouteTitle = (route) => {
    switch (route) {
      case 'dashboard':
        return 'Super Admin Dashboard';
      case 'mediscan':
        return 'MediScan Management Area';
      case 'redcarpet':
        return 'RedCarpet Management Area';
      case 'subscriptions':
        return 'Subscription Plans';
      case 'account':
        return 'Account Settings';
      default:
        return 'Dashboard';
    }
  };

  const getInitials = (name) => {
    if (!name) return 'SA';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  return (
    <header
      style={{
        height: '64px',
        backgroundColor: 'var(--navbar-bg)',
        borderBottom: '1px solid var(--navbar-border)',
        padding: '0 2rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        position: 'sticky',
        top: 0,
        zIndex: 50,
        transition: 'background-color 0.2s ease, border-color 0.2s ease',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0, flex: 1 }}>
        <button
          type="button"
          onClick={toggleMobile}
          className="btn-icon mobile-sidebar-toggle"
          aria-label="Toggle navigation menu"
          id="mobile-sidebar-toggle"
        >
          <Menu size={20} />
        </button>

        <div style={{ minWidth: 0, overflow: 'hidden' }}>
          <h1
            className="navbar-title"
            style={{
              fontSize: '1.125rem',
              fontWeight: 600,
              color: 'var(--navbar-text)',
              letterSpacing: '-0.01em',
              lineHeight: 1.2,
              margin: 0,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {getRouteTitle(currentRoute)}
          </h1>
          <div
            className="navbar-subtitle"
            style={{ fontSize: '0.75rem', color: 'var(--navbar-subtitle)', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
          >
            QMS Central Admin &bull; Single Role Access
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexShrink: 0 }}>
        {/* Role Pill */}
        <div
          className="navbar-role-pill"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.375rem',
            padding: '0.25rem 0.625rem',
            borderRadius: '9999px',
            backgroundColor: 'var(--status-info-bg)',
            border: '1px solid var(--status-info-border)',
            color: 'var(--status-info-text)',
            fontSize: '0.75rem',
            fontWeight: 600,
          }}
        >
          <Shield size={13} />
          Super Admin
        </div>

        {/* User Avatar & Name Button */}
        <button
          type="button"
          onClick={() => onNavigate('account')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            background: 'transparent',
            border: 'none',
            padding: '0.25rem 0.375rem',
            borderRadius: '8px',
            cursor: 'pointer',
          }}
          title="Account Settings"
        >
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              backgroundColor: 'var(--teal-primary)',
              color: '#ffffff',
              fontWeight: 600,
              fontSize: '0.75rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              boxShadow: '0 1px 2px rgba(0, 0, 0, 0.1)',
              flexShrink: 0,
            }}
          >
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
          <span
            className="navbar-user-name"
            style={{ fontSize: '0.875rem', fontWeight: 500, color: 'var(--navbar-text)', whiteSpace: 'nowrap' }}
          >
            {user?.name || 'Super Admin'}
          </span>
        </button>
      </div>
    </header>
  );
}
