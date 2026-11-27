// ==============================================================================
// Logout Confirmation Dialog — Final QMS
// Midnight Teal Themed Modal with Non-dismissable Backdrop & Loading Protection
// ==============================================================================

import React, { useEffect } from 'react';
import { LogOut, AlertTriangle, Loader2 } from 'lucide-react';

export default function LogoutConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  isLoading = false,
  error = null,
}) {
  // Prevent background scrolling while modal is open
  useEffect(() => {
    if (isOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="modal-overlay"
      style={{
        zIndex: 2000,
        backgroundColor: 'rgba(11, 23, 26, 0.65)',
        backdropFilter: 'blur(4px)',
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="logout-dialog-title"
      /* Explicit requirement: Clicking outside the dialog must NOT close it */
    >
      <div
        className="modal-content"
        style={{
          maxWidth: 'min(100%, 440px)',
          padding: '1.75rem',
          borderRadius: '16px',
          boxShadow: 'var(--shadow-xl)',
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-default)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Icon & Title */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.875rem', marginBottom: '1rem' }}>
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              backgroundColor: 'var(--status-danger-bg)',
              border: '1px solid var(--status-danger-border)',
              color: 'var(--status-danger-text)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <LogOut size={22} />
          </div>
          <div>
            <h3
              id="logout-dialog-title"
              style={{
                fontSize: '1.1875rem',
                fontWeight: 700,
                color: 'var(--text-primary)',
                margin: 0,
                lineHeight: 1.25,
              }}
            >
              Confirm Logout
            </h3>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
              Super Admin Session Termination
            </span>
          </div>
        </div>

        {/* Message */}
        <p
          style={{
            fontSize: '0.9375rem',
            color: 'var(--text-secondary)',
            lineHeight: 1.5,
            marginBottom: error ? '1rem' : '1.5rem',
          }}
        >
          Are you sure you want to log out of your Final QMS account?
        </p>

        {/* Error message (if logout fails) */}
        {error && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              backgroundColor: 'var(--status-danger-bg)',
              border: '1px solid var(--status-danger-border)',
              borderRadius: '8px',
              padding: '0.625rem 0.875rem',
              marginBottom: '1.25rem',
              fontSize: '0.8125rem',
              color: 'var(--status-danger-text)',
            }}
          >
            <AlertTriangle size={16} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        {/* Action Buttons */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '0.75rem',
          }}
        >
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
            disabled={isLoading}
            style={{ minWidth: '90px' }}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-danger-solid"
            onClick={onConfirm}
            disabled={isLoading}
            id="confirm-logout-btn"
            style={{
              minWidth: '120px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              justifyContent: 'center',
            }}
          >
            {isLoading ? (
              <>
                <Loader2 size={15} className="spinner" />
                <span>Logging out...</span>
              </>
            ) : (
              <>
                <LogOut size={15} />
                <span>Yes, Logout</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

