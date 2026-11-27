// ==============================================================================
// Dashboard Layout Wrapper — Final QMS
// Responsive Layout with Desktop Collapsible & Mobile Drawer Navigation
// ==============================================================================

import React, { useState, useEffect } from 'react';
import Sidebar from '../common/Sidebar';
import Navbar from '../common/Navbar';

export default function DashboardLayout({
  currentRoute,
  onNavigate,
  children,
}) {
  const [isCollapsed, setIsCollapsed] = useState(() => {
    return localStorage.getItem('final_qms_sidebar_collapsed') === 'true';
  });

  const [isMobileOpen, setIsMobileOpen] = useState(false);

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    if (isMobileOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isMobileOpen]);

  // Close mobile drawer and scroll main content to top on route navigation
  useEffect(() => {
    setIsMobileOpen(false);
    const mainEl = document.querySelector('.main-content');
    if (mainEl) {
      mainEl.scrollTop = 0;
    }
  }, [currentRoute]);

  const handleToggleCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem('final_qms_sidebar_collapsed', String(next));
      return next;
    });
  };

  const handleToggleMobileSidebar = () => {
    setIsMobileOpen((prev) => !prev);
  };

  const handleCloseMobile = () => {
    setIsMobileOpen(false);
  };

  return (
    <div className="app-container">
      {/* Mobile Drawer Backdrop */}
      {isMobileOpen && (
        <div
          className="sidebar-backdrop"
          onClick={handleCloseMobile}
          aria-hidden="true"
        />
      )}

      <Sidebar
        currentRoute={currentRoute}
        onNavigate={onNavigate}
        isCollapsed={isCollapsed}
        onToggleCollapse={handleToggleCollapse}
        isMobileOpen={isMobileOpen}
        onCloseMobile={handleCloseMobile}
      />

      <div className="main-content">
        <Navbar
          currentRoute={currentRoute}
          onNavigate={onNavigate}
          onToggleSidebar={handleToggleCollapse}
          onToggleMobileSidebar={handleToggleMobileSidebar}
        />

        <main className="page-container" id="main-content">
          {children}
        </main>
      </div>
    </div>
  );
}
