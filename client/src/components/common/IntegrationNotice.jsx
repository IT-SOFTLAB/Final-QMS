import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  WifiOff,
  Clock,
  RefreshCw,
  Activity,
  Server,
} from 'lucide-react';

export default function IntegrationNotice({
  productName,
  status,
  message,
  requiredConfig = [],
  pendingDocumentationNotes = [],
  latencyMs,
  baseUrl,
  lastChecked,
  onRefresh,
}) {
  const [isRefreshing, setIsRefreshing] = useState(false);

  const isConnected = status === 'CONNECTED' || status === 'CONFIGURED';
  const isStarting = status === 'STARTING';
  const isTimeout = status === 'TIMEOUT';
  const isAuthRequired = status === 'AUTH_REQUIRED' || status === 'AUTH_FAILED';
  const isConnectionFailed =
    status === 'CONNECTION_FAILED' || status === 'DISCONNECTED';
  const isNotConfigured =
    status === 'NOT_CONFIGURED' || status === 'PENDING_DOCUMENTATION';

  const getContainerClass = () => {
    if (isConnected) return 'notice-box';
    if (isStarting) return 'notice-box notice-amber';
    if (isTimeout) return 'notice-box notice-rose';
    if (isAuthRequired) return 'notice-box notice-amber';
    if (isConnectionFailed) return 'notice-box notice-rose';
    return 'notice-box notice-amber';
  };

  const getIcon = () => {
    if (isConnected) return <CheckCircle2 size={22} color="#059669" />;
    if (isStarting) return <Activity size={22} color="#d97706" className="animate-spin" />;
    if (isTimeout) return <Clock size={22} color="#e11d48" />;
    if (isAuthRequired) return <ShieldAlert size={22} color="#d97706" />;
    if (isConnectionFailed) return <WifiOff size={22} color="#e11d48" />;
    return <AlertTriangle size={22} color="#d97706" />;
  };

  const getTitle = () => {
    if (isConnected) return `${productName} Backend Active & Connected`;
    if (isStarting) return `${productName} Backend Starting / Compiling`;
    if (isTimeout) return `${productName} Backend Health Check Timed Out`;
    if (isAuthRequired) return `${productName} M2M Authentication Required / Failed`;
    if (isConnectionFailed) return `${productName} Backend Disconnected / Unreachable`;
    return `${productName} API Configuration Required`;
  };

  const handleManualRefresh = async () => {
    if (!onRefresh || isRefreshing) return;
    setIsRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setIsRefreshing(false);
    }
  };

  const formatLastChecked = (isoString) => {
    if (!isoString) return null;
    try {
      const date = new Date(isoString);
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch {
      return null;
    }
  };

  return (
    <div className={getContainerClass()}>
      <div style={{ flexShrink: 0, marginTop: '2px' }}>{getIcon()}</div>
      <div style={{ flex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.25rem' }}>
          <div className="notice-title" style={{ margin: 0 }}>
            {getTitle()}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            {status && (
              <span
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  padding: '2px 8px',
                  borderRadius: '9999px',
                  backgroundColor: isConnected
                    ? '#dcfce7'
                    : isStarting
                    ? '#fef3c7'
                    : isTimeout || isConnectionFailed
                    ? '#ffe4e6'
                    : '#fef3c7',
                  color: isConnected
                    ? '#15803d'
                    : isStarting
                    ? '#b45309'
                    : isTimeout || isConnectionFailed
                    ? '#be123c'
                    : '#b45309',
                }}
              >
                {status}
              </span>
            )}
            {onRefresh && (
              <button
                type="button"
                onClick={handleManualRefresh}
                disabled={isRefreshing}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.25rem',
                  fontSize: '0.75rem',
                  padding: '3px 8px',
                  background: 'transparent',
                  border: '1px solid currentColor',
                  borderRadius: '4px',
                  color: 'inherit',
                  cursor: isRefreshing ? 'wait' : 'pointer',
                  opacity: 0.85,
                }}
                title="Refresh Live Health Status"
              >
                <RefreshCw size={12} className={isRefreshing ? 'animate-spin' : ''} />
                {isRefreshing ? 'Checking...' : 'Refresh'}
              </button>
            )}
          </div>
        </div>

        <p className="notice-desc" style={{ marginBottom: (baseUrl || latencyMs !== undefined || lastChecked) ? '0.5rem' : '0' }}>
          {message ||
            (isConnected
              ? `The server has established a verified connection to ${productName}. Endpoints are mapped and ready.`
              : isStarting
              ? `The ${productName} service is currently compiling routes or initializing. It should be ready in a moment.`
              : isTimeout
              ? `The ${productName} service did not respond within the timeout threshold. Retrying automatically on next request.`
              : isAuthRequired
              ? `The ${productName} host was successfully reached, but M2M service authentication (INTERNAL_SERVICE_SECRET) is required or invalid for protected operations.`
              : isConnectionFailed
              ? `Could not reach the ${productName} host. Ensure the ${productName} backend server is running and check the base URL.`
              : `Configure ${productName} API variables in server/.env to enable live operations.`)}
        </p>

        {/* Live Diagnostics Meta */}
        {(baseUrl || latencyMs !== undefined || lastChecked) && (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '1rem',
              fontSize: '0.75rem',
              opacity: 0.85,
              marginTop: '0.25rem',
              paddingTop: '0.25rem',
            }}
          >
            {baseUrl && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                <Server size={12} />
                <code>{baseUrl}</code>
              </span>
            )}
            {latencyMs !== undefined && latencyMs !== null && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                ⚡ {latencyMs}ms latency
              </span>
            )}
            {lastChecked && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                <Clock size={12} />
                Checked: {formatLastChecked(lastChecked)}
              </span>
            )}
          </div>
        )}

        {requiredConfig.length > 0 && !isConnected && (
          <div style={{ marginTop: '0.75rem', fontSize: '0.8125rem' }}>
            <strong style={{ display: 'block', marginBottom: '0.25rem' }}>
              Environment Variables Status (server/.env):
            </strong>
            <ul style={{ paddingLeft: '1.25rem', margin: 0, color: 'inherit' }}>
              {requiredConfig.map((item, idx) => (
                <li key={idx} style={{ marginBottom: '2px' }}>
                  <code>{item.key}</code> — {item.description} (
                  <span style={{ fontWeight: 600 }}>
                    {item.configured ? 'Configured ✅' : 'Missing ⚠️'}
                  </span>
                  )
                </li>
              ))}
            </ul>
          </div>
        )}

        {pendingDocumentationNotes.length > 0 && isNotConfigured && (
          <div style={{ marginTop: '0.75rem', fontSize: '0.8125rem' }}>
            <strong style={{ display: 'block', marginBottom: '0.25rem' }}>
              Integration Requirements:
            </strong>
            <ul style={{ paddingLeft: '1.25rem', margin: 0, color: 'inherit' }}>
              {pendingDocumentationNotes.map((note, idx) => (
                <li key={idx} style={{ marginBottom: '2px' }}>
                  {note}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
