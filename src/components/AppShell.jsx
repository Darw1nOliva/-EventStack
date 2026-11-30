import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { QrCode, Users, CreditCard, Shield, ScanLine, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function AppShell({ children }) {
  const { profile, logout } = useAuth();
  const location = useLocation();
  const eventName = import.meta.env.VITE_EVENT_NAME || 'EventStack 2026';

  const navItems = [
    { path: '/admin', label: 'Inscritos', icon: Users, roles: ['super_admin'] },
    { path: '/facturacion', label: 'Facturación y Caja', icon: CreditCard, roles: ['super_admin', 'facturacion'] },
    { path: '/equipo', label: 'Equipo', icon: Shield, roles: ['super_admin'] },
    { path: '/scanner', label: 'Escáner Puerta', icon: ScanLine, roles: ['super_admin', 'facturacion', 'staff'] },
  ].filter((item) => item.roles.includes(profile?.rol));

  return (
    <div className="min-h-screen bg-[#F5F6FA] text-slate-800 pb-12">
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200/80 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center justify-between">
            <Link to={navItems[0]?.path || '/scanner'} className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#4880FF] flex items-center justify-center text-white shadow-sm">
                <QrCode className="w-5 h-5" />
              </div>
              <div>
                <span className="font-extrabold text-base text-slate-900 block leading-tight">
                  {eventName}
                </span>
                <span className="text-[11px] font-semibold text-[#4880FF] uppercase tracking-wider">
                  {profile?.rol?.replace('_', ' ')}
                </span>
              </div>
            </Link>

            <button
              onClick={logout}
              className="lg:hidden p-2 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50"
              title="Cerrar sesión"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          <nav className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                    active
                      ? 'bg-[#4880FF] text-white shadow-sm'
                      : 'bg-slate-100/80 text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="hidden lg:flex items-center gap-3 pl-3 border-l border-slate-200">
            <div className="text-right">
              <p className="text-xs font-bold text-slate-800">{profile?.nombre}</p>
              <p className="text-[11px] text-slate-400">{profile?.correo}</p>
            </div>
            <button
              onClick={logout}
              title="Cerrar sesión"
              className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6">{children}</main>
    </div>
  );
}
