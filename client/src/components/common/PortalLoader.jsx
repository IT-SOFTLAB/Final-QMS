// ==============================================================================
// PortalLoader — Enterprise QMS Branded Loading Screen
// Supports Dark & Light Modes, Rotating Orbital Rings & Reduced Motion
// ==============================================================================

import React from 'react';
import { useTheme } from '../../context/ThemeContext';
import './PortalLoader.css';

export default function PortalLoader({
  message = 'Initializing QMS Central Portal',
  caption = 'Verifying session & enterprise workspace',
}) {
  const { theme } = useTheme();

  return (
    <div
      className="qms-loader-screen"
      data-loader-theme={theme}
      role="status"
      aria-live="polite"
      aria-label={`${message}...`}
    >
      {/* Ambient Animated Background */}
      <div className="qms-loader-ambient" aria-hidden="true">
        <div className="qms-loader-grid" />
        <div className="qms-loader-orb qms-loader-orb-1" />
        <div className="qms-loader-orb qms-loader-orb-2" />
      </div>

      {/* Central Branded Loader */}
      <div className="qms-loader-center">
        <div className="qms-loader-orbital" aria-hidden="true">
          <div className="qms-loader-halo" />
          <div className="qms-loader-ring qms-loader-ring-outer" />
          <div className="qms-loader-ring qms-loader-ring-mid" />
          <div className="qms-loader-ring qms-loader-ring-inner" />

          <div className="qms-loader-emblem">
            <span className="qms-loader-wordmark">QMS</span>
          </div>
        </div>

        <div className="qms-loader-message">
          <span>{message}</span>
          <span className="qms-loader-dots" aria-hidden="true">
            <span>.</span>
            <span>.</span>
            <span>.</span>
          </span>
        </div>

        {caption && <div className="qms-loader-caption">{caption}</div>}

        <div className="qms-loader-progress-track" aria-hidden="true">
          <div className="qms-loader-progress-bar" />
        </div>
      </div>
    </div>
  );
}

