// admin/components/AdminLayout.js
import React, { useState } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useAdminAuth } from '../context/AdminAuthContext';
import {
  BadgeDollarSign,
  ChevronLeft,
  Clapperboard,
  Flame,
  Gift,
  Globe2,
  LayoutDashboard,
  LogOut,
  Menu,
  Music2,
  PanelTop,
  Users,
  X,
  Youtube,
} from 'lucide-react';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { to: '/users', label: 'Users', icon: Users },
  { to: '/youtubers', label: 'Youtubers', icon: Youtube },
  { to: '/tiktoks', label: 'TikToks', icon: Music2 },
  { to: '/grants', label: 'Grants', icon: Gift },
  { to: '/pricing', label: 'Pricing', icon: BadgeDollarSign },
  { to: '/hot-deals', label: 'Hot Deals', icon: Flame },
  { to: '/prospect-websites', label: 'Prospect Sites', icon: Globe2 },
  { to: '/ad-space-preview', label: 'Ad Space Preview', icon: PanelTop },
  { to: '/video-studio', label: 'Video Studio', icon: Clapperboard },
];

export default function AdminLayout() {
  const { adminUser, logout } = useAdminAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => { logout(); navigate('/login'); };

  return (
    <div className={`admin-shell${sidebarOpen ? '' : ' admin-shell--collapsed'}`}>
      <header className="admin-mobile-header">
        <button type="button" className="admin-icon-button" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
          <Menu size={20} />
        </button>
        <span className="admin-mobile-title">Yepper Admin</span>
      </header>

      <button
        type="button"
        className={`admin-sidebar-backdrop${mobileOpen ? ' is-open' : ''}`}
        onClick={() => setMobileOpen(false)}
        aria-label="Close navigation"
        tabIndex={mobileOpen ? 0 : -1}
      />

      <aside className={`admin-sidebar${mobileOpen ? ' is-open' : ''}`} aria-label="Admin navigation">
        <div className="admin-sidebar-header">
          <span className="admin-brand">Yepper <span>Admin</span></span>
          <button type="button" className="admin-icon-button admin-sidebar-toggle" onClick={() => setSidebarOpen(o => !o)} aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}>
            <ChevronLeft size={18} className={sidebarOpen ? '' : 'is-flipped'} />
          </button>
          <button type="button" className="admin-icon-button admin-sidebar-close" onClick={() => setMobileOpen(false)} aria-label="Close navigation">
            <X size={20} />
          </button>
        </div>

        <nav className="admin-nav">
          {NAV.map(({ to, label, icon: Icon, exact }) => (
            <NavLink
              key={to}
              to={to}
              end={exact}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) => `admin-nav-link${isActive ? ' is-active' : ''}`}
              title={sidebarOpen ? undefined : label}
            >
              <Icon size={19} strokeWidth={2} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="admin-user">
          <div className="admin-user-name">Signed in as <strong>{adminUser}</strong></div>
          <button type="button" onClick={handleLogout} className="admin-logout">
            <LogOut size={16} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <div className="admin-page">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
