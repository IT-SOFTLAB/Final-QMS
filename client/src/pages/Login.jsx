// ==============================================================================
// Super Admin Login Page — QMS
// Enterprise SaaS Midnight Teal Theme (Dark + Light Mode)
// ==============================================================================

import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Sun,
  Moon,
  ArrowRight,
  Activity,
  Layers,
  LockKeyhole,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useTheme } from '../context/ThemeContext';
import './Login.css';

export default function Login() {
  const { login } = useAuth();
  const { showSuccess, showError } = useToast();
  const { theme, isDark, toggleTheme } = useTheme();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [fieldError, setFieldError] = useState({ email: false, password: false });
  const [loginSuccess, setLoginSuccess] = useState('');

  const handleEmailChange = (e) => {
    setEmail(e.target.value);
    if (fieldError.email) {
      setFieldError((prev) => ({ ...prev, email: false }));
    }
  };

  const handlePasswordChange = (e) => {
    setPassword(e.target.value);
    if (fieldError.password) {
      setFieldError((prev) => ({ ...prev, password: false }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setValidationError('');
    setLoginSuccess('');
    setFieldError({ email: false, password: false });

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setFieldError({ email: true, password: false });
      setValidationError('Please enter your Super Admin email address.');
      return;
    }

    if (!/\S+@\S+\.\S+/.test(trimmedEmail)) {
      setFieldError({ email: true, password: false });
      setValidationError('Please enter a valid email format.');
      return;
    }

    if (!password) {
      setFieldError({ email: false, password: true });
      setValidationError('Please enter your Super Admin password.');
      return;
    }

    try {
      setIsSubmitting(true);
      await login(trimmedEmail, password);
      const successMsg = 'Welcome back, Super Admin! Authentication successful.';
      setLoginSuccess(successMsg);
      showSuccess(successMsg);
    } catch (err) {
      const msg = err.message || 'Login failed. Please verify credentials.';
      setValidationError(msg);
      showError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="login-shell" data-login-theme={theme}>
      {/* Ambient Animated Background */}
      <div className="login-ambient-bg" aria-hidden="true">
        <div className="login-grid-pattern" />
        <div className="login-orb login-orb-1" />
        <div className="login-orb login-orb-2" />
      </div>

      {/* Main Split-Screen Container */}
      <main className="login-container">
        {/* Left Brand & Operations Showcase Panel (Desktop) */}
        <section className="login-showcase" aria-label="QMS Platform Overview">
          <div className="login-particle login-particle-1" aria-hidden="true" />
          <div className="login-particle login-particle-2" aria-hidden="true" />
          <div className="login-particle login-particle-3" aria-hidden="true" />

          <div className="login-showcase-content">
            {/* Brand Header */}
            <div className="login-brand-row">
              <div className="login-brand-mark">
                <ShieldCheck size={24} />
              </div>
              <div>
                <div className="login-brand-title">QMS</div>
                <div className="login-brand-sub">Enterprise Control Plane</div>
              </div>
            </div>

            {/* Hero Value Proposition */}
            <div className="login-hero-copy">
              <h2>Unified Quality &amp; Operations Command</h2>
              <p>
                Centralized governance, subscription oversight, and real-time platform telemetry
                across your connected enterprise ecosystems.
              </p>
            </div>

            {/* Animated Operations & Quality Visual */}
            <div className="login-ops-visual" aria-hidden="true">
              <div className="login-ops-header">
                <span>System Quality &amp; Workflow Index</span>
                <span className="login-live-pill">
                  <span className="login-live-dot" />
                  Operational
                </span>
              </div>

              <svg
                className="login-ops-chart"
                viewBox="0 0 320 82"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <defs>
                  <linearGradient id="qmsChartArea" x1="0" y1="0" x2="0" y2="82" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#79B8B3" stopOpacity="0.38" />
                    <stop offset="100%" stopColor="#79B8B3" stopOpacity="0" />
                  </linearGradient>
                  <linearGradient id="qmsChartStroke" x1="0" y1="0" x2="320" y2="0" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#79B8B3" />
                    <stop offset="60%" stopColor="#5EEAD4" />
                    <stop offset="100%" stopColor="#D9ECE9" />
                  </linearGradient>
                </defs>

                <line x1="0" y1="22" x2="320" y2="22" stroke="rgba(217,236,233,0.12)" strokeDasharray="4 4" />
                <line x1="0" y1="52" x2="320" y2="52" stroke="rgba(217,236,233,0.12)" strokeDasharray="4 4" />

                <path
                  d="M0 64 C36 60, 52 44, 86 46 C120 48, 136 28, 172 30 C208 32, 224 18, 258 20 C284 22, 302 12, 320 10 L320 82 L0 82 Z"
                  fill="url(#qmsChartArea)"
                />
                <path
                  className="login-chart-line"
                  d="M0 64 C36 60, 52 44, 86 46 C120 48, 136 28, 172 30 C208 32, 224 18, 258 20 C284 22, 302 12, 320 10"
                  stroke="url(#qmsChartStroke)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <circle cx="172" cy="30" r="3.5" fill="#5EEAD4" />
                <circle cx="258" cy="20" r="3.5" fill="#5EEAD4" />
                <circle cx="316" cy="10.5" r="4" fill="#FFFFFF" />
              </svg>

              <div className="login-ops-metrics">
                <div className="login-ops-metric">
                  <div className="login-ops-metric-label">SLA Uptime</div>
                  <div className="login-ops-metric-val">99.98%</div>
                </div>
                <div className="login-ops-metric">
                  <div className="login-ops-metric-label">Audit Trail</div>
                  <div className="login-ops-metric-val">Active</div>
                </div>
                <div className="login-ops-metric">
                  <div className="login-ops-metric-label">Role Scope</div>
                  <div className="login-ops-metric-val">Super Admin</div>
                </div>
              </div>
            </div>

            {/* Footer Highlights */}
            <div className="login-showcase-footer">
              <span className="login-showcase-tag">
                <Activity size={14} /> Real-Time Telemetry
              </span>
              <span className="login-showcase-tag">
                <Layers size={14} /> Multi-Platform Sync
              </span>
            </div>
          </div>
        </section>

        {/* Right Sign-In Form Panel */}
        <section className="login-form-panel" aria-label="Sign In Form">
          {/* Top Bar: Mobile Brand + Theme Toggle */}
          <div className="login-topbar">
            <div className="login-mobile-brand">
              <div className="login-mobile-brand-icon">
                <ShieldCheck size={18} />
              </div>
              <span className="login-mobile-brand-name">QMS</span>
            </div>

            <button
              type="button"
              className="login-theme-toggle"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {isDark ? <Sun size={15} /> : <Moon size={15} />}
              <span>{isDark ? 'Light' : 'Dark'}</span>
            </button>
          </div>

          {/* Form Heading */}
          <div className="login-form-header">
            <h1>Sign in to QMS</h1>
            <p>Unified Super Admin Portal &bull; Single Role Access</p>
          </div>

          {/* Error Banner */}
          {validationError && (
            <div
              id="login-error-banner"
              className="login-banner login-banner-error"
              role="alert"
            >
              <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '1px' }} />
              <div>{validationError}</div>
            </div>
          )}

          {/* Success Banner */}
          {loginSuccess && !validationError && (
            <div
              className="login-banner login-banner-success"
              role="status"
            >
              <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: '1px' }} />
              <div>{loginSuccess}</div>
            </div>
          )}

          {/* Login Form */}
          <form onSubmit={handleSubmit} noValidate>
            {/* Email Field */}
            <div className="login-field">
              <label htmlFor="login-email" className="login-field-label">
                Super Admin Email
              </label>
              <div className="login-input-wrap">
                <span className="login-input-icon" aria-hidden="true">
                  <Mail size={17} />
                </span>
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  value={email}
                  onChange={handleEmailChange}
                  placeholder="superadmin@qms.local"
                  className={`login-input${fieldError.email ? ' is-error' : ''}`}
                  autoComplete="username"
                  spellCheck={false}
                  enterKeyHint="next"
                  autoFocus
                  disabled={isSubmitting}
                  aria-invalid={fieldError.email}
                  aria-describedby={validationError ? 'login-error-banner' : undefined}
                  required
                />
              </div>
            </div>

            {/* Password Field */}
            <div className="login-field" style={{ marginBottom: '1.5rem' }}>
              <label htmlFor="login-password" className="login-field-label">
                Password
              </label>
              <div className="login-input-wrap">
                <span className="login-input-icon" aria-hidden="true">
                  <Lock size={17} />
                </span>
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={handlePasswordChange}
                  placeholder="Enter Super Admin password"
                  className={`login-input login-input-password${fieldError.password ? ' is-error' : ''}`}
                  autoComplete="current-password"
                  enterKeyHint="done"
                  disabled={isSubmitting}
                  aria-invalid={fieldError.password}
                  aria-describedby={validationError ? 'login-error-banner' : undefined}
                  required
                />
                <button
                  type="button"
                  className="login-eye-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              className="login-submit-btn"
              disabled={isSubmitting}
              id="super-admin-login-button"
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={18} className="spinner" />
                  Authenticating...
                </>
              ) : (
                <>
                  Sign In as Super Admin
                  <ArrowRight size={17} />
                </>
              )}
            </button>
          </form>

          {/* Security Notice */}
          <div className="login-security-footer">
            <LockKeyhole size={16} style={{ flexShrink: 0, opacity: 0.8 }} />
            <span>
              Protected internal administration system. Unauthorized access attempts are monitored and logged.
            </span>
          </div>
        </section>
      </main>
    </div>
  );
}
