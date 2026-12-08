// ==============================================================================
// Super Admin Dashboard — QMS
// Modern Enterprise Executive Overview with Live PostgreSQL Metrics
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
  Activity,
} from 'lucide-react';
import { useDashboardSummary } from '../hooks/useDashboard';
import Skeleton from '../components/common/Skeleton';
import './Dashboard.css';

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

  const dbStatus = data?.database;
  const metrics = data?.metrics;
  const superAdmin = data?.superAdmin;

  const totalOrgs = metrics?.totalOrganizations?.value ?? 0;
  const mediscanCount = metrics?.mediscanOrganizations?.value ?? 0;
  const redcarpetCount = metrics?.redcarpetOrganizations?.value ?? 0;
  const ordereasyCount = metrics?.ordereasyOrganizations?.value ?? 0;

  const orgSum = mediscanCount + redcarpetCount + ordereasyCount || 1;
  const mediscanPct = Math.round((mediscanCount / orgSum) * 100);
  const redcarpetPct = Math.round((redcarpetCount / orgSum) * 100);
  const ordereasyPct = Math.max(0, 100 - mediscanPct - redcarpetPct);

  const expiringCount = metrics?.upcomingExpirations?.value ?? 0;

  return (
    <div className="qms-dash-root">
      {/* ==================================================================== */}
      {/* 1. Executive Header & Refresh Action                                 */}
      {/* ==================================================================== */}
      <div className="qms-dash-header">
        <div>
          <div className="qms-dash-title-row">
            <h2 className="qms-dash-title">Executive Overview</h2>
            <span className="qms-dash-badge">
              <Activity size={12} />
              Central Portal
            </span>
          </div>
          <p className="qms-dash-subtitle">
            Welcome back, <strong style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{superAdmin?.name || 'Super Administrator'}</strong> &bull; Unified administration across MediScan, RedCarpet, and OrderEasy.
          </p>
        </div>

        <div className="qms-dash-actions">
          {lastRefreshed && (
            <span className="qms-dash-timestamp">
              <Clock size={12} />
              Updated {lastRefreshed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
          )}

          <button
            type="button"
            onClick={handleRefresh}
            disabled={isLoading || isFetching}
            className="qms-refresh-btn"
            id="dashboard-refresh-btn"
            title="Refresh statistics and portal metrics"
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
          role="alert"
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
      {/* 2. Executive Overview – Four Modern Analytics Cards                  */}
      {/* ==================================================================== */}
      <div className="dashboard-stats-grid">
        {/* Card 1: Total Organizations */}
        <div className="qms-stat-card">
          <div className="qms-stat-top">
            <div>
              <span className="qms-stat-label">Total Organizations</span>
              <div className="qms-stat-value">
                {isLoading ? <Skeleton width="60px" height="2.25rem" /> : totalOrgs}
              </div>
            </div>
            <div className="qms-stat-icon is-teal">
              <Building2 size={20} />
            </div>
          </div>

          <div>
            {!isLoading && totalOrgs > 0 && (
              <div className="qms-org-progress" aria-hidden="true">
                {mediscanCount > 0 && <div className="qms-org-seg-mediscan" style={{ width: `${mediscanPct}%` }} />}
                {redcarpetCount > 0 && <div className="qms-org-seg-redcarpet" style={{ width: `${redcarpetPct}%` }} />}
                {ordereasyCount > 0 && <div className="qms-org-seg-ordereasy" style={{ width: `${ordereasyPct}%` }} />}
              </div>
            )}
            <div className="qms-stat-footer" style={{ paddingTop: isLoading || totalOrgs === 0 ? '0.75rem' : '0.5rem' }}>
              <div className="qms-org-pills">
                <span className="stat-pill stat-pill-mediscan" title="MediScan registered healthcare organizations">
                  MediScan <strong>{mediscanCount}</strong>
                </span>
                <span className="stat-pill stat-pill-redcarpet" title="RedCarpet registered business organizations">
                  RedCarpet <strong>{redcarpetCount}</strong>
                </span>
                <span
                  className="stat-pill"
                  style={{
                    backgroundColor: 'var(--status-info-bg)',
                    color: 'var(--status-info-text)',
                    border: '1px solid var(--status-info-border)',
                  }}
                  title="OrderEasy registered franchise organizations"
                >
                  OrderEasy <strong>{ordereasyCount}</strong>
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Active Subscriptions */}
        <div className="qms-stat-card">
          <div className="qms-stat-top">
            <div>
              <span className="qms-stat-label">Active Subscriptions</span>
              <div className="qms-stat-value is-success">
                {isLoading ? (
                  <Skeleton width="60px" height="2.25rem" />
                ) : (
                  metrics?.activeSubscriptions?.value ?? 0
                )}
              </div>
            </div>
            <div className="qms-stat-icon is-success">
              <ShieldCheck size={20} />
            </div>
          </div>

          <div className="qms-stat-footer">
            <span>Currently active tenant licenses</span>
          </div>
        </div>

        {/* Card 3: Expiring Soon */}
        <div className="qms-stat-card">
          <div className="qms-stat-top">
            <div>
              <span className="qms-stat-label">Expiring Soon</span>
              <div className="qms-stat-value is-warning">
                {isLoading ? (
                  <Skeleton width="60px" height="2.25rem" />
                ) : (
                  expiringCount
                )}
              </div>
            </div>
            <div className="qms-stat-icon is-warning">
              <Clock size={20} />
            </div>
          </div>

          <div className="qms-stat-footer">
            <span>Next 30 days</span>
            {expiringCount > 0 && (
              <span className="qms-needs-action-pill">Needs Action</span>
            )}
          </div>
        </div>

        {/* Card 4: Available Plans */}
        <div className="qms-stat-card">
          <div className="qms-stat-top">
            <div>
              <span className="qms-stat-label">Available Plans</span>
              <div className="qms-stat-value">
                {isLoading ? (
                  <Skeleton width="60px" height="2.25rem" />
                ) : (
                  metrics?.activePlansCount?.value ?? 0
                )}
              </div>
            </div>
            <div className="qms-stat-icon is-teal">
              <CreditCard size={20} />
            </div>
          </div>

          <div className="qms-stat-footer">
            <span>Active subscription tiers</span>
          </div>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* 3. Product Management Portals – Three Balanced Enterprise Cards      */}
      {/* ==================================================================== */}
      <div>
        <div className="qms-section-head">
          <h3 className="qms-section-title">Product Management Portals</h3>
          <p className="qms-section-desc">
            Direct administrative access to manage tenant organizations, user accounts, and billing subscriptions.
          </p>
        </div>

        <div className="dashboard-portal-grid">
          {/* Product Card 1: MediScan */}
          <div className="qms-portal-card is-mediscan">
            <div>
              <div className="qms-portal-top">
                <div className="qms-portal-identity">
                  <div className="qms-portal-icon is-mediscan">
                    <Stethoscope size={24} />
                  </div>
                  <div>
                    <h4 className="qms-portal-name">MediScan</h4>
                    <div className="qms-portal-tagline is-mediscan">
                      Healthcare Quality Management
                    </div>
                  </div>
                </div>
              </div>

              <p className="qms-portal-desc">
                Manage healthcare organizations, subscriptions, and tenant access.
              </p>
            </div>

            <div>
              <div className="qms-portal-metric" style={{ marginBottom: '1.125rem' }}>
                <div>
                  <div className="qms-portal-metric-label">Registered Organizations</div>
                  <div className="qms-portal-metric-count">
                    {isLoading ? <Skeleton width="40px" height="1.5rem" /> : mediscanCount}
                  </div>
                </div>
                <span className="qms-portal-category is-mediscan">Healthcare</span>
              </div>

              <button
                type="button"
                className="qms-portal-cta"
                onClick={() => onNavigate('mediscan')}
                id="dashboard-manage-mediscan-btn"
              >
                <span>Manage Organizations</span>
                <ArrowRight size={16} />
              </button>
            </div>
          </div>

          {/* Product Card 2: RedCarpet */}
          <div className="qms-portal-card is-redcarpet">
            <div>
              <div className="qms-portal-top">
                <div className="qms-portal-identity">
                  <div className="qms-portal-icon is-redcarpet">
                    <Sparkles size={24} />
                  </div>
                  <div>
                    <h4 className="qms-portal-name">RedCarpet</h4>
                    <div className="qms-portal-tagline is-redcarpet">
                      Enterprise Experience Platform
                    </div>
                  </div>
                </div>
              </div>

              <p className="qms-portal-desc">
                Manage business organizations, subscriptions, and tenant access.
              </p>
            </div>

            <div>
              <div className="qms-portal-metric" style={{ marginBottom: '1.125rem' }}>
                <div>
                  <div className="qms-portal-metric-label">Registered Businesses</div>
                  <div className="qms-portal-metric-count">
                    {isLoading ? <Skeleton width="40px" height="1.5rem" /> : redcarpetCount}
                  </div>
                </div>
                <span className="qms-portal-category is-redcarpet">Enterprise</span>
              </div>

              <button
                type="button"
                className="qms-portal-cta"
                onClick={() => onNavigate('redcarpet')}
                id="dashboard-manage-redcarpet-btn"
              >
                <span>Manage Organizations</span>
                <ArrowRight size={16} />
              </button>
            </div>
          </div>

          {/* Product Card 3: OrderEasy */}
          <div className="qms-portal-card is-ordereasy">
            <div>
              <div className="qms-portal-top">
                <div className="qms-portal-identity">
                  <div className="qms-portal-icon is-ordereasy">
                    <UtensilsCrossed size={24} />
                  </div>
                  <div>
                    <h4 className="qms-portal-name">OrderEasy</h4>
                    <div className="qms-portal-tagline is-ordereasy">
                      Restaurant &amp; Franchise Ordering
                    </div>
                  </div>
                </div>
              </div>

              <p className="qms-portal-desc">
                Manage restaurant franchises, multi-outlet food courts, and admin accounts.
              </p>
            </div>

            <div>
              <div className="qms-portal-metric" style={{ marginBottom: '1.125rem' }}>
                <div>
                  <div className="qms-portal-metric-label">Registered Franchises</div>
                  <div className="qms-portal-metric-count">
                    {isLoading ? <Skeleton width="40px" height="1.5rem" /> : ordereasyCount}
                  </div>
                </div>
                <span className="qms-portal-category is-ordereasy">Food &amp; Beverage</span>
              </div>

              <button
                type="button"
                className="qms-portal-cta"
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
    </div>
  );
}
