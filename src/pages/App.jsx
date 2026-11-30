import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import PublicRegistration from './pages/PublicRegistration';
import Login from './pages/Login';

function PlaceholderModule({ title }) {
  const { profile, logout } = useAuth();
  return (
    <div className="min-h-screen bg-[#F5F6FA] flex items-center justify-center p-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-8 max-w-md w-full text-center space-y-4">
        <h1 className="text-xl font-extrabold text-slate-900">{title}</h1>
        <p className="text-xs text-slate-500">
          Sesión activa: <strong>{profile?.nombre}</strong> ({profile?.rol})
        </p>
        <p className="text-xs text-slate-400">
          Módulo listo para conectar en la Fase 3.
        </p>
        <button
          onClick={logout}
          className="px-4 py-2 rounded-xl bg-rose-50 text-rose-700 font-bold text-xs hover:bg-rose-100"
        >
          Cerrar Sesión
        </button>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<PublicRegistration />} />
          <Route path="/login" element={<Login />} />

          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['super_admin']}>
                <PlaceholderModule title="Panel Admin (Inscritos)" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/facturacion"
            element={
              <ProtectedRoute allowedRoles={['super_admin', 'facturacion']}>
                <PlaceholderModule title="Facturación, Caja y Precios Multi-Moneda" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/equipo"
            element={
              <ProtectedRoute allowedRoles={['super_admin']}>
                <PlaceholderModule title="Gestión de Equipo" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/scanner"
            element={
              <ProtectedRoute allowedRoles={['super_admin', 'facturacion', 'staff']}>
                <PlaceholderModule title="Escáner QR en Puerta" />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
