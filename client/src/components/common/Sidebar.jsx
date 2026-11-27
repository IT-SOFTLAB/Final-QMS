// ==============================================================================
// Collapsible Sidebar Navigation — Final QMS
// Midnight Teal Corporate Theme with Logout Confirmation Dialog
// ==============================================================================

import React, { useState } from 'react';
import {
  LayoutDashboard,
  Stethoscope,
  Sparkles,
  UtensilsCrossed,
  CreditCard,
  UserCog,
  LogOut,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import LogoutConfirmModal from './LogoutConfirmModal';

export default function Sidebar({
  currentRoute,
  onNavigate,
  isCollapsed,
  onToggleCollapse,
  isMobileOpen = false,
  onCloseMobile,
}) {
  const { user, logout } = useAuth();

  // Logout Confirmation State
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState(null);

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'mediscan', label: 'MediScan', icon: Stethoscope },
    { id: 'redcarpet', label: 'RedCarpet', icon: Sparkles },
    { id: 'ordereasy', label: 'OrderEasy', icon: UtensilsCrossed },
    { id: 'subscriptions', label: 'Subscription Plans', icon: CreditCard },
    { id: 'account', label: 'Account Settings', icon: UserCog },
  ];

  // Generate initials from user's name
  const getInitials = (name) => {
    if (!name) return 'SA';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  // Handle Logout Confirmation Execution
  const handleConfirmLogout = async () => {
    setIsLoggingOut(true);
    setLogoutError(null);
    try {
      await logout();
      // On success, AuthContext triggers redirect to login automatically
    } catch (err) {
      setLogoutError(err.message || 'Logout failed. Please try again.');
      setIsLoggingOut(false);
    }
  };

  return (
    <>
      <aside
        className={`sidebar ${isMobileOpen ? 'sidebar-mobile-open' : ''}`}
        style={{
          width: isCollapsed ? 'var(--sidebar-collapsed-width)' : 'var(--sidebar-width)',
          height: '100%',
          minHeight: '100vh',
          flexShrink: 0,
        }}
      >
        {/* Brand Header */}
        <div
          style={{
            height: '64px',
            padding: isCollapsed ? '0 1rem' : '0 1.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: isCollapsed ? 'center' : 'space-between',
            borderBottom: '1px solid var(--sidebar-border)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', overflow: 'hidden' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '8px',
                backgroundColor: 'var(--teal-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                boxShadow: '0 2px 4px rgba(23, 107, 112, 0.4)',
              }}
            >
              <ShieldCheck size={20} color="#ffffff" />
            </div>
            {(!isCollapsed || isMobileOpen) && (
              <div style={{ lineHeight: 1.2, whiteSpace: 'nowrap' }}>
                <div style={{ fontWeight: 700, fontSize: '1rem', letterSpacing: '-0.01em', color: '#ffffff' }}>
                  QMS
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--sidebar-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Super Admin
                </div>
              </div>
            )}
          </div>

          {/* Desktop Collapse Button */}
          {!isCollapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              className="sidebar-desktop-collapse"
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--sidebar-text-muted)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '4px',
                borderRadius: '4px',
                transition: 'color 0.15s ease',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.color = '#ffffff')}
              onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--sidebar-text-muted)')}
            >
              <ChevronLeft size={18} />
            </button>
          )}

          {/* Mobile Close Button */}
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close mobile navigation menu"
            className="sidebar-mobile-close"
          >
            <X size={20} />
          </button>
        </div>

        {/* Navigation List */}
        <nav
          style={{
            flex: 1,
            padding: '1rem 0.5rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.25rem',
            overflowY: 'auto',
            overflowX: 'hidden',
          }}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentRoute === item.id;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  if (onCloseMobile) onCloseMobile();
                }}
                title={isCollapsed && !isMobileOpen ? item.label : undefined}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.75rem',
                  width: '100%',
                  padding: (isCollapsed && !isMobileOpen) ? '0.75rem 0' : '0.625rem 0.75rem',
                  justifyContent: (isCollapsed && !isMobileOpen) ? 'center' : 'flex-start',
                  backgroundColor: isActive ? 'var(--sidebar-active-bg)' : 'transparent',
                  color: isActive ? 'var(--sidebar-active-text)' : 'var(--sidebar-text-muted)',
                  border: 'none',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  fontWeight: isActive ? 600 : 500,
                  fontSize: '0.875rem',
                  transition: 'all 0.15s ease',
                  position: 'relative',
                }}
                onMouseEnter={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.backgroundColor = 'var(--sidebar-hover-bg)';
                    e.currentTarget.style.color = '#ffffff';
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.backgroundColor = 'transparent';
                    e.currentTarget.style.color = 'var(--sidebar-text-muted)';
                  }
                }}
              >
                {/* Active Indicator Bar */}
                {isActive && (
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      top: '20%',
                      bottom: '20%',
                      width: '3px',
                      backgroundColor: 'var(--sidebar-active-border)',
                      borderTopRightRadius: '2px',
                      borderBottomRightRadius: '2px',
                    }}
                  />
                )}

                <Icon
                  size={20}
                  color={isActive ? 'var(--aqua-muted)' : 'currentColor'}
                  style={{ flexShrink: 0 }}
                />

                {(!isCollapsed || isMobileOpen) && (
                  <span style={{ flex: 1, textAlign: 'left', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {item.label}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Collapse Button if collapsed */}
        {isCollapsed && (
          <div style={{ padding: '0.5rem', display: 'flex', justifyContent: 'center' }}>
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--sidebar-text-muted)',
                cursor: 'pointer',
                padding: '8px',
                borderRadius: '6px',
                transition: 'color 0.15s ease',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.color = '#ffffff')}
              onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--sidebar-text-muted)')}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        )}

        {/* Bottom Profile Snapshot & Logout */}
        <div
          style={{
            padding: '0.75rem',
            borderTop: '1px solid var(--sidebar-border)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.5rem',
          }}
        >
          <div
            onClick={() => {
              onNavigate('account');
              if (onCloseMobile) onCloseMobile();
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              padding: (isCollapsed && !isMobileOpen) ? '0.25rem 0' : '0.5rem',
              justifyContent: (isCollapsed && !isMobileOpen) ? 'center' : 'flex-start',
              cursor: 'pointer',
              borderRadius: '8px',
              transition: 'background 0.15s ease',
            }}
            title={(isCollapsed && !isMobileOpen) ? user?.name : undefined}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--sidebar-hover-bg)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          >
            {/* Avatar or Initials */}
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                backgroundColor: 'var(--teal-primary)',
                color: '#ffffff',
                fontWeight: 600,
                fontSize: '0.8125rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                overflow: 'hidden',
                boxShadow: '0 0 0 2px rgba(255, 255, 255, 0.15)',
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

            {(!isCollapsed || isMobileOpen) && (
              <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
                <div
                  style={{
                    fontSize: '0.8125rem',
                    fontWeight: 600,
                    color: '#ffffff',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {user?.name || 'Super Admin'}
                </div>
                <div
                  style={{
                    fontSize: '0.7rem',
                    color: 'var(--sidebar-text-muted)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {user?.email}
                </div>
              </div>
            )}
          </div>

          {/* Logout Button — Triggers Confirmation Dialog */}
          <button
            type="button"
            onClick={() => setShowLogoutModal(true)}
            title={isCollapsed ? 'Logout' : undefined}
            id="sidebar-logout-btn"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              width: '100%',
              padding: isCollapsed ? '0.625rem 0' : '0.5rem 0.75rem',
              justifyContent: isCollapsed ? 'center' : 'flex-start',
              backgroundColor: 'transparent',
              color: 'var(--status-danger-text)',
              border: 'none',
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '0.8125rem',
              fontWeight: 500,
              transition: 'background 0.15s ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = 'rgba(217, 79, 85, 0.15)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'transparent';
            }}
          >
            <LogOut size={18} color="var(--status-danger-text)" style={{ flexShrink: 0 }} />
            {!isCollapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Logout Confirmation Dialog */}
      <LogoutConfirmModal
        isOpen={showLogoutModal}
        onClose={() => {
          if (!isLoggingOut) {
            setShowLogoutModal(false);
            setLogoutError(null);
          }
        }}
        onConfirm={handleConfirmLogout}
        isLoading={isLoggingOut}
        error={logoutError}
      />
    </>
  );
}
