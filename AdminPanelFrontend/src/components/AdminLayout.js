import React, { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronRight,
  Clapperboard,
  DollarSign,
  Flame,
  Gift,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Puzzle,
  Target,
  Users,
  X,
} from 'lucide-react';
import { useAdminAuth } from '../context/AdminAuthContext';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { to: '/users', label: 'Users', icon: Users },
  { to: '/grants', label: 'Grants', icon: Gift },
  { to: '/pricing', label: 'Pricing', icon: DollarSign },
  { to: '/hot-deals', label: 'Hot Deals', icon: Flame },
  { to: '/prospect-websites', label: 'Prospect Sites', icon: Target },
  { to: '/ad-space-preview', label: 'Ad Space Preview', icon: Puzzle },
  { to: '/video-studio', label: 'Video Studio', icon: Clapperboard },
];

export default function AdminLayout() {
  const { adminUser, logout } = useAdminAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const currentPage = NAV.find(({ to, exact }) => (
    exact ? pathname === to : pathname === to || pathname.startsWith(`${to}/`)
  ))?.label || 'Dashboard';

  return (
    <div className={`admin-shell${sidebarOpen ? '' : ' admin-shell-collapsed'}`}>
      <button
        type="button"
        className={`admin-sidebar-backdrop${mobileMenuOpen ? ' is-visible' : ''}`}
        aria-label="Close navigation menu"
        tabIndex={mobileMenuOpen ? 0 : -1}
        onClick={() => setMobileMenuOpen(false)}
      />

      <aside className={`admin-sidebar${mobileMenuOpen ? ' is-mobile-open' : ''}`} aria-label="Admin navigation">
        <div className="admin-sidebar-brand">
          <div className="admin-brand-mark" aria-hidden="true">Y</div>
          <div className="admin-brand-copy">
            <span>Yepper</span>
            <small>Admin console</small>
          </div>
          <button
            type="button"
            className="admin-sidebar-toggle"
            aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen((open) => !open)}
          >
            {sidebarOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
          </button>
          <button
            type="button"
            className="admin-sidebar-close"
            aria-label="Close navigation menu"
            onClick={() => setMobileMenuOpen(false)}
          >
            <X size={20} />
          </button>
        </div>

        <nav className="admin-nav">
          <span className="admin-nav-heading">Workspace</span>
          {NAV.map(({ to, label, icon: Icon, exact }) => (
            <NavLink
              key={to}
              to={to}
              end={exact}
              title={!sidebarOpen ? label : undefined}
              className={({ isActive }) => `admin-nav-link${isActive ? ' is-active' : ''}`}
              onClick={() => setMobileMenuOpen(false)}
            >
              <Icon size={19} strokeWidth={1.9} aria-hidden="true" />
              <span className="admin-nav-label">{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="admin-sidebar-account">
          <div className="admin-account-avatar" aria-hidden="true">
            {(adminUser || 'A').slice(0, 1).toUpperCase()}
          </div>
          <div className="admin-account-copy">
            <span>Signed in as</span>
            <strong title={adminUser}>{adminUser}</strong>
          </div>
          <button type="button" className="admin-logout-button" onClick={handleLogout} title="Sign out">
            <LogOut size={17} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar">
          <button
            type="button"
            className="admin-mobile-menu"
            aria-label="Open navigation menu"
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen(true)}
          >
            <Menu size={21} />
          </button>
          <div className="admin-breadcrumb">
            <span>Yepper</span>
            <ChevronRight size={15} aria-hidden="true" />
            <strong>{currentPage}</strong>
          </div>
          <div className="admin-topbar-account">
            <span className="admin-account-avatar" aria-hidden="true">
              {(adminUser || 'A').slice(0, 1).toUpperCase()}
            </span>
            <span>{adminUser}</span>
          </div>
        </header>
        <div className="admin-content">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
