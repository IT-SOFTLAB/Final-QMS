// ==============================================================================
// Super Admin Dashboard — Final QMS
// Modern, Professional Executive Overview with Genuine PostgreSQL Metrics
// and Real-time Product Health Diagnostics.
// ==============================================================================

import React, { useState } from 'react';
import {
  Stethoscope,
  Sparkles,
  UtensilsCrossed,
  Building2,
  CreditCard,
  ArrowRight,
  RefreshCw,
  AlertCircle,
  Clock,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { useDashboardSummary } from '../hooks/useDashboard';
import Skeleton from '../components/common/Skeleton';

export default function Dashboard({ onNavigate }) {
  const [lastRefreshed, setLastRefreshed] = useState(null);

  const {
    data,
    isLoading,
    isFetching,
    error: queryError,
    refetch,
  } = useDashboardSummary();

  const error = queryError?.message || null;

  const handleRefresh = async () => {
    await refetch();
    setLastRefreshed(new Date());
  };

  const mediscanStatus = data?.products?.mediscan;
  const redcarpetStatus = data?.products?.redcarpet;
  const ordereasyStatus = data?.products?.ordereasy;
  const dbStatus = data?.database;
  const metrics = data?.metrics;
  const superAdmin = data?.superAdmin;

  return (
    <div style={{ maxWidth: '1360px', margin: '0 auto', paddingBottom: '2.5rem' }}>
      {/* ==================================================================== */}
      {/* 1. Header with Welcome Subtitle and Refresh Action                   */}
      {/* ==================================================================== */}
      <div
        className="page-header"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: '1rem',
          flexWrap: 'wrap',
          marginBottom: '2rem',
          paddingBottom: '1.25rem',
          borderBottom: '1px solid var(--border-subtle)',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
            <h1 className="page-title" style={{ margin: 0, fontSize: '1.625rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Executive Overview
            </h1>
            <span
              style={{
                fontSize: '0.6875rem',
                fontWeight: 600,
                padding: '2px 8px',
                borderRadius: '9999px',
                backgroundColor: 'var(--status-success-bg)',
                color: 'var(--status-success-text)',
                border: '1px solid var(--status-success-border)',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
              }}
            >
              Central Portal
            </span>
          </div>
          <p className="page-description" style={{ color: 'var(--text-secondary)', fontSize: '0.9375rem', marginTop: '0.35rem' }}>
            Welcome back, <strong style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{superAdmin?.name || 'Super Administrator'}</strong> • Unified administration across MediScan and RedCarpet tenant systems.
          </p>
        </div>

        <div className="page-header-actions" style={{ display: 'flex', alignItems: 'center', gap: '0.875rem' }}>
          {lastRefreshed && (
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Clock size={12} />
              Updated {lastRefreshed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
          )}

          <button
            type="button"
            onClick={handleRefresh}
            disabled={isLoading || isFetching}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              fontSize: '0.8125rem',
              fontWeight: 500,
              padding: '0.5rem 0.875rem',
              borderRadius: '8px',
              backgroundColor: 'var(--status-success-bg)',
              border: '1px solid var(--status-success-border)',
              color: 'var(--status-success-text)',
              cursor: (isLoading || isFetching) ? 'wait' : 'pointer',
              transition: 'all 0.15s ease',
            }}
            id="dashboard-refresh-btn"
            title="Refresh statistics and connection statuses"
          >
            <RefreshCw size={14} className={(isLoading || isFetching) ? 'spinner' : ''} />
            <span>{(isLoading || isFetching) ? 'Refreshing...' : 'Refresh Data'}</span>
          </button>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* Error or Database Notification Banner (if any)                       */}
      {/* ==================================================================== */}
      {error && (
        <div
          style={{
            backgroundColor: 'var(--status-danger-bg)',
            border: '1px solid var(--status-danger-border)',
            borderRadius: '12px',
            padding: '1rem 1.25rem',
            marginBottom: '1.75rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <AlertCircle size={20} color="var(--status-danger-text)" style={{ flexShrink: 0 }} />
            <div style={{ fontSize: '0.875rem', color: 'var(--status-danger-text)' }}>
              <strong style={{ display: 'block', fontWeight: 600 }}>Data Synchronization Error</strong>
              <span>{error}</span>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={handleRefresh}
            style={{ borderColor: 'var(--status-danger-border)', color: 'var(--status-danger-text)', backgroundColor: 'var(--bg-surface)' }}
          >
            Try Again
          </button>
        </div>
      )}

      {dbStatus && !dbStatus.connected && (
        <div
          style={{
            backgroundColor: 'var(--status-warning-bg)',
            border: '1px solid var(--status-warning-border)',
            borderRadius: '12px',
            padding: '1rem 1.25rem',
            marginBottom: '1.75rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
          }}
        >
          <AlertTriangle size={20} color="var(--status-warning-text)" style={{ flexShrink: 0 }} />
          <div style={{ fontSize: '0.875rem', color: 'var(--status-warning-text)' }}>
            <strong style={{ display: 'block', fontWeight: 600 }}>Database Connection Notice</strong>
            <span>{dbStatus.message || 'PostgreSQL database connection is currently initializing.'}</span>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* 2. Executive Overview – Four Refined Statistics Cards                */}
      {/* ==================================================================== */}
      <div className="dashboard-stats-grid">
        {/* Card 1: Total Organizations */}
        <div className="stat-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Total Organizations
              </span>
              <div style={{ fontSize: '2.125rem', fontWeight: 700, color: 'var(--text-primary)', margin: '0.25rem 0 0 0' }}>
                {isLoading ? (
                  <Skeleton width="60px" height="2.25rem" />
                ) : (
                  metrics?.totalOrganizations?.value ?? 0
                )}
              </div>
            </div>
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '12px',
                backgroundColor: 'var(--status-info-bg)',
                border: '1px solid var(--status-info-border)',
                color: 'var(--teal-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Building2 size={20} />
            </div>
          </div>

          {/* Visual Breakdown */}
          <div
            style={{
              paddingTop: '0.625rem',
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              flexWrap: 'wrap',
            }}
          >
            <span className="stat-pill stat-pill-mediscan" title="MediScan registered healthcare organizations">
              MediScan <strong style={{ marginLeft: '2px' }}>{metrics?.mediscanOrganizations?.value ?? 0}</strong>
            </span>
            <span className="stat-pill stat-pill-redcarpet" title="RedCarpet registered business organizations">
              RedCarpet <strong style={{ marginLeft: '2px' }}>{metrics?.redcarpetOrganizations?.value ?? 0}</strong>
            </span>
            <span
              className="stat-pill stat-pill-ordereasy"
              style={{ backgroundColor: 'rgba(23, 107, 112, 0.1)', color: 'var(--teal-primary)', border: '1px solid rgba(23, 107, 112, 0.2)' }}
              title="OrderEasy registered franchise organizations"
            >
              OrderEasy <strong style={{ marginLeft: '2px' }}>{metrics?.ordereasyOrganizations?.value ?? 0}</strong>
            </span>
          </div>
        </div>

        {/* Card 2: Active Subscriptions */}
        <div className="stat-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Active Subscriptions
              </span>
              <div style={{ fontSize: '2.125rem', fontWeight: 700, color: 'var(--status-success-text)', margin: '0.25rem 0 0 0' }}>
                {isLoading ? (
                  <Skeleton width="60px" height="2.25rem" />
                ) : (
                  metrics?.activeSubscriptions?.value ?? 0
                )}
              </div>
            </div>
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '12px',
                backgroundColor: 'var(--status-success-bg)',
                border: '1px solid var(--status-success-border)',
                color: 'var(--status-success-text)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <ShieldCheck size={20} />
            </div>
          </div>

          <div
            style={{
              paddingTop: '0.625rem',
              borderTop: '1px solid var(--border-subtle)',
              fontSize: '0.75rem',
              color: 'var(--text-secondary)',
            }}
          >
            Currently active tenant licenses
          </div>
        </div>

        {/* Card 3: Expiring Soon */}
        <div className="stat-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Expiring Soon
              </span>
              <div style={{ fontSize: '2.125rem', fontWeight: 700, color: 'var(--status-warning-text)', margin: '0.25rem 0 0 0' }}>
                {isLoading ? (
                  <Skeleton width="60px" height="2.25rem" />
                ) : (
                  metrics?.upcomingExpirations?.value ?? 0
                )}
              </div>
            </div>
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '12px',
                backgroundColor: 'var(--status-warning-bg)',
                border: '1px solid var(--status-warning-border)',
                color: 'var(--status-warning-text)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Clock size={20} />
            </div>
          </div>

          <div
            style={{
              paddingTop: '0.625rem',
              borderTop: '1px solid var(--border-subtle)',
              fontSize: '0.75rem',
              color: 'var(--text-secondary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span>Next 30 days</span>
            {(metrics?.upcomingExpirations?.value ?? 0) > 0 && (
              <span
                style={{
                  fontSize: '0.6875rem',
                  fontWeight: 600,
                  padding: '2px 6px',
                  borderRadius: '4px',
                  backgroundColor: 'var(--status-warning-bg)',
                  color: 'var(--status-warning-text)',
                  border: '1px solid var(--status-warning-border)',
                }}
              >
                Needs Action
              </span>
            )}
          </div>
        </div>

        {/* Card 4: Available Plans */}
        <div className="stat-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Available Plans
              </span>
              <div style={{ fontSize: '2.125rem', fontWeight: 700, color: 'var(--text-primary)', margin: '0.25rem 0 0 0' }}>
                {isLoading ? (
                  <Skeleton width="60px" height="2.25rem" />
                ) : (
                  metrics?.activePlansCount?.value ?? 0
                )}
              </div>
            </div>
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '12px',
                backgroundColor: 'var(--status-info-bg)',
                border: '1px solid var(--status-info-border)',
                color: 'var(--teal-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <CreditCard size={20} />
            </div>
          </div>

          <div
            style={{
              paddingTop: '0.625rem',
              borderTop: '1px solid var(--border-subtle)',
              fontSize: '0.75rem',
              color: 'var(--text-secondary)',
            }}
          >
            Active subscription tiers
          </div>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* 3. Product Management Portals – Two Clean, Balanced Cards           */}
      {/* ==================================================================== */}
      <div>
        <div style={{ marginBottom: '1.25rem' }}>
          <h2 style={{ fontSize: '1.1875rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
            Product Management Portals
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', marginTop: '0.25rem', margin: 0 }}>
            Direct administrative access to manage tenant organizations, user accounts, and billing subscriptions.
          </p>
        </div>

        <div className="dashboard-portal-grid">
          {/* Product Card 1: MediScan */}
          <div
            className="product-portal-card"
            style={{
              borderTop: '3px solid var(--teal-primary)',
            }}
          >
            <div>
              {/* Card Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.875rem' }}>
                  <div
                    style={{
                      width: '46px',
                      height: '46px',
                      borderRadius: '12px',
                      backgroundColor: 'var(--status-success-bg)',
                      border: '1px solid var(--status-success-border)',
                      color: 'var(--status-success-text)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Stethoscope size={24} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '1.1875rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                      MediScan
                    </h3>
                    <div style={{ fontSize: '0.8125rem', color: 'var(--status-success-text)', fontWeight: 600, marginTop: '2px' }}>
                      Healthcare Quality Management
                    </div>
                  </div>
                </div>

                {/* API Status Badge */}
                <div>
                  {mediscanStatus?.isConnected ? (
                    <span
                      className="badge badge-success"
                      style={{ fontSize: '0.75rem', fontWeight: 600, padding: '3px 8px' }}
                    >
                      <span className="status-dot status-dot-green" />
                      Connected
                    </span>
                  ) : mediscanStatus?.isConfigured ? (
                    <span
                      className="badge badge-danger"
                      style={{ fontSize: '0.75rem', fontWeight: 600, padding: '3px 8px' }}
                    >
                      <span className="status-dot status-dot-rose" />
                      Disconnected
                    </span>
                  ) : (
                    <span
                      className="badge badge-warning"
                      style={{ fontSize: '0.75rem', fontWeight: 600, padding: '3px 8px' }}
                    >
                      <span className="status-dot status-dot-amber" />
                      Checking...
                    </span>
                  )}
                </div>
              </div>

              {/* Description */}
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', lineHeight: 1.5, marginBottom: '1.25rem' }}>
                Manage healthcare organizations, subscriptions, and tenant access.
              </p>

              {/* Registered Organizations Metric Display (No Latency) */}
              <div className="product-metric-box">
                <div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 500 }}>Registered Organizations</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>
                    {isLoading ? <Skeleton width="40px" height="1.5rem" /> : (metrics?.mediscanOrganizations?.value ?? 0)}
                  </div>
                </div>
                <span
                  style={{
                    fontSize: '0.75rem',
                    color: 'var(--status-success-text)',
                    fontWeight: 600,
                    backgroundColor: 'var(--status-success-bg)',
                    padding: '3px 8px',
                    borderRadius: '6px',
                    border: '1px solid var(--status-success-border)',
                  }}
                >
                  Healthcare
                </span>
              </div>
            </div>

            {/* Manage Button */}
            <button
              type="button"
              className="btn btn-mediscan"
              style={{
                width: '100%',
                padding: '0.75rem',
                fontSize: '0.875rem',
                fontWeight: 600,
                borderRadius: '8px',
              }}
              onClick={() => onNavigate('mediscan')}
              id="dashboard-manage-mediscan-btn"
            >
              <span>Manage Organizations</span>
              <ArrowRight size={16} />
            </button>
          </div>

          {/* Product Card 2: RedCarpet */}
          <div
            className="product-portal-card"
            style={{
              borderTop: '3px solid var(--status-danger-text)',
            }}
          >
            <div>
              {/* Card Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.875rem' }}>
                  <div
                    style={{
                      width: '46px',
                      height: '46px',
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
                    <Sparkles size={24} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '1.1875rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                      RedCarpet
                    </h3>
                    <div style={{ fontSize: '0.8125rem', color: 'var(--status-danger-text)', fontWeight: 600, marginTop: '2px' }}>
                      Enterprise Experience Platform
                    </div>
                  </div>
                </div>

                {/* API Status Badge */}
                <div>
                  {redcarpetStatus?.isConnected ? (
                    <span
                      className="badge badge-success"
                      style={{ fontSize: '0.75rem', fontWeight: 600, padding: '3px 8px' }}
                    >
                      <span className="status-dot status-dot-green" />
                      Connected
                    </span>
                  ) : redcarpetStatus?.isConfigured ? (
                    <span
                      className="badge badge-danger"
                      style={{ fontSize: '0.75rem', fontWeight: 600, padding: '3px 8px' }}
                    >
                      <span className="status-dot status-dot-rose" />
                      Disconnected
                    </span>
                  ) : (
                    <span
                      className="badge badge-warning"
                      style={{ fontSize: '0.75rem', fontWeight: 600, padding: '3px 8px' }}
                    >
                      <span className="status-dot status-dot-amber" />
                      Checking...
                    </span>
                  )}
                </div>
              </div>

              {/* Description */}
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', lineHeight: 1.5, marginBottom: '1.25rem' }}>
                Manage business organizations, subscriptions, and tenant access.
              </p>

              {/* Registered Businesses Metric Display (No Latency) */}
              <div className="product-metric-box">
                <div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 500 }}>Registered Businesses</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>
                    {isLoading ? <Skeleton width="40px" height="1.5rem" /> : (metrics?.redcarpetOrganizations?.value ?? 0)}
                  </div>
                </div>
                <span
                  style={{
                    fontSize: '0.75rem',
                    color: 'var(--status-danger-text)',
                    fontWeight: 600,
                    backgroundColor: 'var(--status-danger-bg)',
                    padding: '3px 8px',
                    borderRadius: '6px',
                    border: '1px solid var(--status-danger-border)',
                  }}
                >
                  Enterprise
                </span>
              </div>
            </div>

            {/* Manage Button */}
            <button
              type="button"
              className="btn btn-redcarpet"
              style={{
                width: '100%',
                padding: '0.75rem',
                fontSize: '0.875rem',
                fontWeight: 600,
                borderRadius: '8px',
              }}
              onClick={() => onNavigate('redcarpet')}
              id="dashboard-manage-redcarpet-btn"
            >
              <span>Manage Organizations</span>
              <ArrowRight size={16} />
            </button>
          </div>

          {/* Product Card 3: OrderEasy */}
          <div
            className="product-portal-card"
            style={{
              borderTop: '3px solid var(--teal-primary)',
            }}
          >
            <div>
              {/* Card Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.875rem' }}>
                  <div
                    style={{
                      width: '46px',
                      height: '46px',
                      borderRadius: '12px',
                      backgroundColor: 'rgba(23, 107, 112, 0.1)',
                      border: '1px solid rgba(23, 107, 112, 0.2)',
                      color: 'var(--teal-primary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <UtensilsCrossed size={24} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '1.1875rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                      OrderEasy
                    </h3>
                    <div style={{ fontSize: '0.8125rem', color: 'var(--teal-primary)', fontWeight: 600, marginTop: '2px' }}>
                      Restaurant & Franchise Ordering
                    </div>
                  </div>
                </div>

                {/* API Status Badge */}
                <div>
                  {ordereasyStatus?.isConnected ? (
                    <span
                      className="badge badge-success"
                      style={{ fontSize: '0.75rem', fontWeight: 600, padding: '3px 8px' }}
                    >
                      <span className="status-dot status-dot-green" />
                      Connected
                    </span>
                  ) : ordereasyStatus?.isConfigured ? (
                    <span
                      className="badge badge-danger"
                      style={{ fontSize: '0.75rem', fontWeight: 600, padding: '3px 8px' }}
                    >
                      <span className="status-dot status-dot-rose" />
                      Disconnected
                    </span>
                  ) : (
                    <span
                      className="badge badge-warning"
                      style={{ fontSize: '0.75rem', fontWeight: 600, padding: '3px 8px' }}
                    >
                      <span className="status-dot status-dot-amber" />
                      Checking...
                    </span>
                  )}
                </div>
              </div>

              {/* Description */}
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', lineHeight: 1.5, marginBottom: '1.25rem' }}>
                Manage restaurant franchises, multi-outlet food courts, and admin accounts.
              </p>

              {/* Registered Organizations Metric Display */}
              <div className="product-metric-box">
                <div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 500 }}>Registered Franchises</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>
                    {isLoading ? <Skeleton width="40px" height="1.5rem" /> : (metrics?.ordereasyOrganizations?.value ?? 0)}
                  </div>
                </div>
                <span
                  style={{
                    fontSize: '0.75rem',
                    color: 'var(--teal-primary)',
                    fontWeight: 600,
                    backgroundColor: 'rgba(23, 107, 112, 0.1)',
                    padding: '3px 8px',
                    borderRadius: '6px',
                    border: '1px solid rgba(23, 107, 112, 0.2)',
                  }}
                >
                  Food & Beverage
                </span>
              </div>
            </div>

            {/* Manage Button */}
            <button
              type="button"
              className="btn btn-primary"
              style={{
                width: '100%',
                padding: '0.75rem',
                fontSize: '0.875rem',
                fontWeight: 600,
                borderRadius: '8px',
              }}
              onClick={() => onNavigate('ordereasy')}
              id="dashboard-manage-ordereasy-btn"
            >
              <span>Manage Organizations</span>
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
