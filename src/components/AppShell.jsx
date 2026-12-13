import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { collection, query, where, limit, onSnapshot } from 'firebase/firestore';
import {
  CalendarRange,
  Users,
  CreditCard,
  Shield,
  ScanLine,
  LogOut,
  ExternalLink,
  Radio,
} from 'lucide-react';
import { db } from '../config/firebase';
import { useAuth } from '../context/AuthContext';

export default function AppShell({ children }) {
  const { profile, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [activeEventName, setActiveEventName] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);

  const isActiveMember = profile?.estado === 'activo';
  const role = isActiveMember ? profile?.rol : '';

  useEffect(() => {
    const q = query(
      collection(db, 'eventos'),
      where('estado', '==', 'activo'),
      limit(1)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        if (!snap.empty) {
          setActiveEventName(snap.docs[0].data()?.nombreEvento || '');
        } else {
          setActiveEventName('');
        }
      },
      (err) => {
        console.error('Error observando evento activo en AppShell:', err);
      }
    );
    return () => unsub();
  }, []);

  const navItems = [
    {
      path: '/admin',
      label: 'Eventos e Inscritos',
      icon: Users,
      roles: ['super_admin'],
    },
    {
      path: '/facturacion',
      label: 'Facturación y Caja',
      icon: CreditCard,
      roles: ['super_admin', 'facturacion'],
    },
    {
      path: '/equipo',
      label: 'Equipo',
      icon: Shield,
      roles: ['super_admin'],
    },
    {
      path: '/scanner',
      label: 'Escáner Puerta',
      icon: ScanLine,
      roles: ['super_admin', 'facturacion', 'staff'],
    },
  ].filter((item) => item.roles.includes(role));

  const homePath = navItems[0]?.path || '/login';

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch (err) {
      console.error('Error al cerrar sesión:', err);
      setLoggingOut(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F8] text-[#1D2935] pb-12">
      <header className="sticky top-0 z-40 bg-white border-b border-[#E5E9EE] shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          {/* Izquierda: Marca eventosAD + Rol */}
          <div className="flex items-center justify-between gap-3">
            <Link to={homePath} className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-[10px] bg-[#203B50] flex items-center justify-center text-white shadow-sm">
                <CalendarRange className="w-5 h-5" />
              </div>
              <div>
                <span className="font-manrope font-extrabold text-[18px] text-[#1D2935] block leading-tight tracking-tight">
                  eventos<span className="text-[#203B50]">AD</span>
                </span>
                <span className="text-[11px] font-semibold text-[#687786] uppercase tracking-wider">
                  {role ? role.replace(/_/g, ' ') : 'Acceso restringido'}
                </span>
              </div>
            </Link>

            {/* Controles móviles rápidos */}
            <div className="flex items-center gap-1.5 lg:hidden">
              <Link
                to="/"
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 rounded-lg border border-[#E5E9EE] text-[#1D2935] hover:bg-slate-50"
                title="Ver Sitio Público"
              >
                <ExternalLink className="w-4 h-4" />
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="p-2 rounded-lg text-rose-600 bg-rose-50 hover:bg-rose-100 disabled:opacity-50"
                title="Cerrar sesión"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Centro: Navegación de módulos autorizados */}
          <nav className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                    active
                      ? 'bg-[#203B50] text-white shadow-sm'
                      : 'bg-[#F4F6F8] text-[#687786] hover:text-[#1D2935] hover:bg-slate-200/70'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Derecha: Estado de Evento Activo + Sitio Público + Perfil */}
          <div className="hidden lg:flex items-center gap-3 pl-3 border-l border-[#E5E9EE]">
            {activeEventName ? (
              <span
                title={`Formulario público activo: ${activeEventName}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold max-w-[190px]"
              >
                <Radio className="w-3 h-3 text-emerald-600 shrink-0 animate-pulse" />
                <span className="truncate">{activeEventName}</span>
              </span>
            ) : (
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 text-[#687786] text-[11px] font-semibold">
                Sin evento público
              </span>
            )}

            <Link
              to="/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E9EE] text-xs font-semibold text-[#1D2935] hover:bg-slate-50 transition-colors"
              title="Abrir formulario público en nueva pestaña"
            >
              <span>Sitio Público</span>
              <ExternalLink className="w-3.5 h-3.5 text-[#687786]" />
            </Link>

            <div className="text-right">
              <p className="text-xs font-bold text-[#1D2935] leading-tight">
                {profile?.nombre}
              </p>
              <p className="text-[11px] text-[#687786]">{profile?.correo}</p>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              title="Cerrar sesión"
              className="p-2 rounded-lg text-[#687786] hover:text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-50"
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
